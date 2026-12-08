# DICOM WSI Viewer

Pathologists diagnose disease by looking at tissue under a microscope. Today those glass slides are scanned into whole-slide images (WSIs): pictures so large that one slide can be tens of thousands of pixels wide. This web viewer opens them in the browser straight from S3-compatible storage (SeaweedFS), where they are kept as DICOM files. You can zoom from the whole slide down to single cells, and mark regions with annotations that are saved automatically.

![The viewer with an annotated slide](docs/Dicom-WSI-Viewer.png)

## Features

- Opens DICOM whole-slide images from S3 storage, reading only the visible tiles
- Smooth zoom and pan, with an overview map and a scale bar
- Supports JPEG and JPEG 2000 slides
- Draw polygons, rectangles, freehand shapes and points
- Label, colour, reshape and delete annotations
- Annotations are saved automatically as GeoJSON to S3 storage
- Lists a slide's annotations with their area in square millimeters. Click one to zoom to it

## Quick start

**Prerequisite:** Docker Desktop installed and running. Nothing else needs to be installed on the host. Node.js, nginx and the S3 storage all run inside the containers.

```sh
git clone https://github.com/MuhammadAbeerAkmal/dicom-wsi-viewer.git
cd dicom-wsi-viewer
docker compose up -d --build
docker compose logs -f seed
```

That's it. This starts the S3 storage, the api and the viewer, and downloads test slides into the storage. The second command shows the download and returns when all slides are ready.

Open http://localhost:8080. Slides appear in the list as soon as they are downloaded. To see the stored files, open the storage's file browser at http://localhost:8888.

Stop with `docker compose down`; add `-v` to also delete the stored slides and annotations.

## Development

**Prerequisite:** Node.js 24 and pnpm (run `corepack enable` once to get the right pnpm version). The storage and the test slides still run in Docker.

If the full stack from "Quick start" is running, stop its api first with `docker compose stop api`, because both use port 3000.


```sh
docker compose up -d storage seed
pnpm install
pnpm dev
```

This starts only the storage and the slide download in Docker, and runs the api (http://localhost:3000) and the viewer (http://localhost:5173) on your computer. Open http://localhost:5173.

If the full stack from "Quick start" is running, stop its api first with `docker compose stop api`, because both use port 3000.

| Command                  | What it does                   |
| ------------------------ | ------------------------------ |
| `pnpm test`              | Run the tests                  |
| `pnpm build`             | Type check and build both apps |
| `pnpm --filter web lint` | Lint the viewer                |

GitHub Actions runs these checks, and builds the Docker images, on every push.

## Architecture and tech stack

![Architecture](docs/architecture.svg)

```
api/          Node.js, Express, TypeScript: reads slides from S3, serves tiles and annotations
web/          React, OpenLayers, TypeScript (Vite), served by nginx
scripts/      seed job: downloads the test slides into S3
compose.yaml  the whole stack: storage (SeaweedFS), seed, api, web
```

Tests with Vitest, CI with GitHub Actions, packages managed with pnpm workspaces.

How it works, the design decisions and the known limitations: **[DESIGN.md](DESIGN.md)**.

## Test data

From the [OpenSlide test data](https://openslide.cs.cmu.edu/download/openslide-testdata/DICOM/), licensed CC0-1.0, except JP2K-33003-1-v2 ("distributable"). Every download is checked against the publisher's SHA-256 checksums.
