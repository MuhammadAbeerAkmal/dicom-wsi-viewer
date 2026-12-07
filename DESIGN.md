# Design notes

## How it fits together

See the [architecture diagram](README.md#architecture-and-tech-stack) in the README.

A slide is a pyramid: one DICOM file per zoom level, each cut into tiles (frames) of a few hundred pixels. To serve a tile, the api finds the file of that level, looks up where the tile's bytes are, reads only those bytes from S3 with a range request, and sends them as JPEG. Files are never copied to the api's disk, so it stays stateless and slides of several GB cost nothing extra.

Where a tile's bytes are (the _frame index_) is worked out once per file and kept in memory, in one of three ways: calculated for uncompressed files (all tiles have the same size), read from the Extended Offset Table when the file
has one, or else found by scanning the item labels in the pixel data once. TILED_SPARSE slides, where the header says which tile sits where, use the positions from the header.

In the viewer, OpenLayers treats the slide like a map: its units are pixels of the most detailed level, and each DICOM level becomes one zoom level of the tile grid. The pixel spacing from the header (mm per pixel) gives the scale bar its real size and the annotation list its areas: pixels² × (mm per pixel)².

## API

| Method and address                                     | Answer                                                  |
| ------------------------------------------------------ | ------------------------------------------------------- |
| `GET /api/slides`                                      | All slide ids                                           |
| `GET /api/slides/:id`                                  | The slide's zoom levels: size, tile size, pixel spacing |
| `GET /api/slides/:id/levels/:level/tiles/:column/:row` | One tile as JPEG                                        |
| `GET /api/slides/:id/levels/:level/frames/:frame`      | One tile by its frame number                            |
| `GET` / `PUT /api/slides/:id/annotations`              | The slide's annotations as GeoJSON                      |
| `GET /api/health`                                      | `{"status":"ok"}`                                       |

## Tradeoffs made

- **Own tile reader instead of OpenSlide or wsidicom.** The slides are in S3, and both libraries need local files, so every slide would first be copied to disk. Instead, the api reads only the bytes of the tile it needs, with a range request. It also keeps the api in one language, as wsidicom is Python. The cost: the frame-index code is ours to maintain, so it has tests.
- **JPEG 2000 is converted to JPEG on the server.** Browsers can't show JPEG 2000, and sending a decoder to every browser would be slow. JPEG tiles are sent as they are; a converted tile is cached, so it is converted only once. The cost: converting blocks Node's main thread for a moment, so other requests wait.
- **Tiles are cached, annotations are not.** A tile never changes, so keeping a copy in nginx and the browser is safe and makes the viewer fast. Annotations change with every edit, so they are always loaded fresh. The cost: if a slide is replaced under the same name, old tiles can show for up to a day.
- **Annotations are one GeoJSON file per slide.** It's a standard format that other tools can read, and no database is needed. The cost: if two people edit the same slide, the last save wins.
- **Saving is automatic, half a second after the last change.** Dragging a shape changes it many times a second, and one save at the end is enough. If loading fails, saving is switched off, so stored shapes are never overwritten by an empty map. The cost: closing the tab within that half second loses the last change.
- **Works with the hospital's own storage.** SeaweedFS is only for running it locally. The api talks the standard S3 language, which AWS, MinIO and most hospital storage systems understand too, so switching is one setting: the
  storage address (`S3_ENDPOINT`). The cost: slides must be in S3 storage; a plain folder of files won't work.

## Deliberately beyond the requirements

**Annotations are saved.** The requirements ask only to annotate, not to save. Annotations that are gone after a reload aren't useful, so they are stored in S3 next to the slides, in a standard format.

**The annotation list shows areas in mm².** Measuring a region, e.g. a tumour, is a common reason to draw one in pathology, and the DICOM header already contains everything needed to calculate it.

## What was cut, and what's next

- **The first view of a zoom level can take seconds to minutes** on a large file without an offset table, while its frame index is built: the scan reads the whole file once. Next: read the Basic Offset Table first, or build the index when a slide is uploaded, and store it.
- **JPEG 2000 is decoded on the api's main thread**, so one large decode delays other requests. Next: worker threads.
- **One annotation file per slide, the last save wins.** Fine for one user. Next: PostgreSQL with PostGIS, one row per annotation, with history.
- **No login or access control.** Next: authentication, and permissions per slide.
- **ICC colour profiles are not applied**, so colours can differ slightly from the scanner's. Next: apply the profile from the DICOM header.
- **Only the first focal plane is shown.** Next: a focus control for slides with several planes.
- **Uncompressed tiles are supported in code but untested on a real slide**: none of the test slides uses them.
- **The slide list polls.** Next: tell the viewer when a slide is added (e.g. server-sent events).
- **Tests cover the tile lookup and the api with fake storage.** Next: tests with small DICOM sample files, and one end-to-end test of drawing and saving (Playwright).
