#!/bin/sh
# Seed job: makes sure the test slides are in S3 storage
#   1. Wait until the storage is reachable, and create the bucket if needed
#   2. For every slide in slides.txt, all at the same time:
#      download it (unless it is on disk already), verify its checksum,
#      unpack it and upload it. Each slide shows up in the viewer when it is done
#
# The download server limits the speed of each connection, so downloading
# all slides at once takes about as long as the biggest one alone
#
# Settings come from environment variables (see compose.yaml)
# Safe to run again: slides already on disk are not downloaded twice

set -eu

BASE_URL="https://openslide.cs.cmu.edu/download/openslide-testdata/DICOM"
MANIFEST="/seed/slides.txt"
SLIDES_DIR="/data/slides"
BUCKET="${S3_BUCKET:-slides}"

log() { echo "[seed] $*"; }

# Download a file and print progress every 10 seconds
download() {
  url="$1"
  out="$2"
  label="$3"

  # Ask the server for the file size first (HEAD request)
  size=$(curl -sIL "$url" | grep -i '^content-length' | tail -n 1 | tr -d '\r' | awk '{print $2}')
  size=${size:-0}
  log "$label: downloading $((size / 1048576)) MB"

  start=$(date +%s)
  curl -fsSL --retry 3 -o "$out" "$url" &
  pid=$!

  while kill -0 "$pid" 2> /dev/null; do
    sleep 10
    done_bytes=$(stat -c %s "$out" 2> /dev/null || echo 0)
    if [ "$size" -gt 0 ]; then
      log "$label: $((done_bytes * 100 / size))% ($((done_bytes / 1048576)) of $((size / 1048576)) MB)"
    fi
  done

  wait "$pid"
  log "$label: downloaded in $(( $(date +%s) - start )) s"
}

# Get one slide into storage: download, verify and unpack it if it is
# not on disk yet, then upload it
seed_slide() {
  name="$1"
  sha256="$2"
  target="$SLIDES_DIR/$name"

  if [ -d "$target" ]; then
    log "$name: already on disk, skipping download"
  else
    zip="/tmp/$name.zip"
    partial="$SLIDES_DIR/.$name.partial"

    download "$BASE_URL/$name.zip" "$zip" "$name"

    log "$name: verifying checksum"
    if ! echo "$sha256  $zip" | sha256sum -c - > /dev/null 2>&1; then
      log "ERROR: $name: checksum mismatch, the download is damaged"
      rm -f "$zip"
      return 1
    fi

    log "$name: unpacking"
    rm -rf "$partial"
    unzip -q "$zip" -d "$partial"
    mv "$partial" "$target"
    rm -f "$zip"
  fi

  aws s3 sync "$target" "s3://$BUCKET/$name" --no-progress > /dev/null
  # Uploaded last: the api only shows a slide once this marker is there,
  # so nobody opens a slide that is still being uploaded
  echo ready | aws s3 cp - "s3://$BUCKET/$name/.ready" > /dev/null
  log "$name: ready in the viewer"
}

# --- 1. Wait for storage, create the bucket ------------------------
log "waiting for storage at $AWS_ENDPOINT_URL"
tries=0
until aws s3api list-buckets > /dev/null 2>&1; do
  tries=$((tries + 1))
  if [ "$tries" -ge 30 ]; then
    log "ERROR: storage not reachable after 60 seconds"
    exit 1
  fi
  sleep 2
done
log "storage is ready"

if ! aws s3api head-bucket --bucket "$BUCKET" > /dev/null 2>&1; then
  log "creating bucket $BUCKET"
  aws s3 mb "s3://$BUCKET"
fi

# --- 2. All slides at the same time --------------------------------
mkdir -p "$SLIDES_DIR"

# The slides as "name checksum name checksum ...": comment lines skipped,
# Windows line endings tolerated
set -- $(grep -v '^#' "$MANIFEST" | tr -d '\r')

pids=""
while [ $# -ge 2 ]; do
  seed_slide "$1" "$2" &
  pids="$pids $!"
  shift 2
done

# Wait for every slide; fail at the end if any of them failed
failed=0
for pid in $pids; do
  wait "$pid" || failed=1
done
if [ "$failed" -ne 0 ]; then
  log "ERROR: some slides could not be added, see the messages above"
  exit 1
fi

count=$(aws s3 ls "s3://$BUCKET" --recursive | wc -l)
log "done: $count files in s3://$BUCKET"
