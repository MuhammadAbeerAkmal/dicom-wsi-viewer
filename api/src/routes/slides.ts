import { Router, type Response } from "express";
import { frameAt, getFrameIndex, type Frame } from "../dicom/frames.js";
import { getSlide, type FileInfo } from "../services/slides.js";
import { listSlideIds, readRange } from "../storage/s3.js";
import { canShow, toJpeg } from "../images/jpeg.js";

// All /api/slides/... addresses. server.ts mounts this under /api/slides
export const slidesRouter = Router();

// List all slides in storage
slidesRouter.get("/", async (_req, res) => {
  const ids = await listSlideIds();
  res.json(ids.map((id) => ({ id })));
});

// One slide: its zoom levels (the pyramid) and extra pictures
slidesRouter.get("/:id", async (req, res) => {
  const slide = await getSlide(req.params.id);
  if (!slide) {
    res.status(404).json({ error: `slide "${req.params.id}" not found` });
    return;
  }
  res.json(slide);
});

// One tile by its number in the file, counted from 0
slidesRouter.get("/:id/levels/:level/frames/:frame", async (req, res) => {
  const level = await findLevel(res, req.params.id, req.params.level);
  if (!level) {
    return;
  }
  const { frames } = await getFrameIndex(level.key);
  await sendFrame(res, level, frames[Number(req.params.frame)] ?? null);
});

// One tile by its place in the grid: column and row, from 0 at the top left
// This is what the viewer asks for
slidesRouter.get("/:id/levels/:level/tiles/:column/:row", async (req, res) => {
  const level = await findLevel(res, req.params.id, req.params.level);
  if (!level) {
    return;
  }
  const index = await getFrameIndex(level.key);
  const frame = frameAt(
    index,
    Number(req.params.column),
    Number(req.params.row),
  );
  await sendFrame(res, level, frame);
});

// One zoom level of a slide (level 0 is the most detailed), if its tiles can be shown.
// Checked before any tile work, so unsupported files are never scanned.
// When it returns null, it has already sent the error answer
async function findLevel(
  res: Response,
  id: string,
  levelNumber: string,
): Promise<FileInfo | null> {
  const slide = await getSlide(id);
  const level = slide?.levels[Number(levelNumber)];
  if (!level) {
    res.status(404).json({ error: "slide or level not found" });
    return null;
  }
  if (!canShow(level)) {
    res.status(501).json({
      error: `${level.compression} ${level.photometric ?? ""} tiles are not supported`,
    });
    return null;
  }
  return level;
}

// Send one frame as a JPEG picture
// Send one frame as a JPEG picture
async function sendFrame(res: Response, level: FileInfo, frame: Frame | null) {
  // An empty frame would ask S3 for an invalid range, which can return the whole file
  if (!frame || frame.length === 0) {
    res.status(404).json({ error: "tile not found" });
    return;
  }
  if (!canShow(level)) {
    res.status(501).json({
      error: `${level.compression} ${level.photometric ?? ""} tiles are not supported`,
    });
    return;
  }
  const { bytes } = await readRange(
    level.key,
    frame.start,
    frame.start + frame.length - 1,
  );
  const jpeg = await toJpeg(bytes, level);
  // Tiles never change, so browsers may keep them for a day
  res.set("Cache-Control", "public, max-age=86400");
  res.type("image/jpeg").send(Buffer.from(jpeg));
}
