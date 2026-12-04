#!/bin/sh
# Seed job: makes sure the test slides are in S3 storage
#   1. Wait until the storage is reachable
#   2. Download every slide in slides.txt that is not on disk yet,
#      verify its checksum and unpack it
#   3. Create the bucket if needed and upload new or changed files
#
# Settings come from environment variables (see compose.yaml)
# Safe to run again: slides already on disk are not downloaded twice

set -eu

BASE_URL="https://openslide.cs.cmu.edu/download/openslide-testdata/DICOM"
MANIFEST="/seed/slides.txt"
SLIDES_DIR="/data/slides"
BUCKET="${S3_BUCKET:-slides}"

log() { echo "[seed] $*"; }

# Download a file and print progress every 5 seconds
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
    sleep 5
    done_bytes=$(stat -c %s "$out" 2> /dev/null || echo 0)
    if [ "$size" -gt 0 ]; then
      log "$label: $((done_bytes * 100 / size))% ($((done_bytes / 1048576)) of $((size / 1048576)) MB)"
    fi
  done

  wait "$pid"
  log "$label: downloaded in $(( $(date +%s) - start )) s"
}

# --- 1. Wait for storage ------------------------------------------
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

# --- 2. Download, verify and unpack missing slides -----------------
mkdir -p "$SLIDES_DIR"

# Skip comment lines; tolerate Windows line endings
grep -v '^#' "$MANIFEST" | tr -d '\r' | while read -r name sha256; do
  [ -z "$name" ] && continue

  target="$SLIDES_DIR/$name"
  if [ -d "$target" ]; then
    log "$name: already on disk, skipping download"
    continue
  fi

  zip="/tmp/$name.zip"
  partial="$SLIDES_DIR/.$name.partial"

  download "$BASE_URL/$name.zip" "$zip" "$name"

  log "$name: verifying checksum"
  if ! echo "$sha256  $zip" | sha256sum -c - > /dev/null 2>&1; then
    log "ERROR: $name: checksum mismatch, the download is damaged"
    rm -f "$zip"
    exit 1
  fi

  log "$name: unpacking"
  rm -rf "$partial"
  unzip -q "$zip" -d "$partial"
  mv "$partial" "$target"
  rm -f "$zip"
done

# --- 3. Create bucket and upload -----------------------------------
if ! aws s3api head-bucket --bucket "$BUCKET" > /dev/null 2>&1; then
  log "creating bucket $BUCKET"
  aws s3 mb "s3://$BUCKET"
fi

log "uploading new or changed files to s3://$BUCKET"
aws s3 sync "$SLIDES_DIR" "s3://$BUCKET" --exclude ".*" --no-progress

count=$(aws s3 ls "s3://$BUCKET" --recursive | wc -l)
log "done: $count files in s3://$BUCKET"
