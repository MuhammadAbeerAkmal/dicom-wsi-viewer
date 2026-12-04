import express, { type Response } from "express";
import { config } from "./config.js";
import { frameAt, getFrameIndex, type Frame } from "./frames.js";
import { listSlideIds, readRange } from "./s3.js";
import { getSlide, type FileInfo } from "./slides.js";

const app = express();
app.disable("x-powered-by");

// Health check: lets people and tools see that the api is running
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

// List all slides in storage
app.get("/api/slides", async (_req, res) => {
  const ids = await listSlideIds();
  res.json(ids.map((id) => ({ id })));
});

// One slide: its zoom levels (the pyramid) and extra pictures
app.get("/api/slides/:id", async (req, res) => {
  const slide = await getSlide(req.params.id);
  if (!slide) {
    res.status(404).json({ error: `slide "${req.params.id}" not found` });
    return;
  }
  res.json(slide);
});

// One zoom level of a slide; level 0 is the most detailed
async function getLevel(
  id: string,
  level: string,
): Promise<FileInfo | undefined> {
  const slide = await getSlide(id);
  return slide?.levels[Number(level)];
}

// Send one frame exactly as the scanner stored it
async function sendFrame(res: Response, level: FileInfo, frame: Frame | null) {
  if (!frame) {
    res.status(404).json({ error: "tile not found" });
    return;
  }
  // Browsers can show JPEG directly; other formats need converting (step 4.4)
  if (level.compression !== "jpeg") {
    res
      .status(501)
      .json({ error: `${level.compression} tiles are not supported yet` });
    return;
  }
  const { bytes } = await readRange(
    level.key,
    frame.start,
    frame.start + frame.length - 1,
  );
  // Tiles never change, so browsers may keep them for a day
  res.set("Cache-Control", "public, max-age=86400");
  res.type("image/jpeg").send(Buffer.from(bytes));
}

// One tile by its number in the file, counted from 0
app.get("/api/slides/:id/levels/:level/frames/:frame", async (req, res) => {
  const level = await getLevel(req.params.id, req.params.level);
  if (!level) {
    res.status(404).json({ error: "slide or level not found" });
    return;
  }
  const { frames } = await getFrameIndex(level.key);
  await sendFrame(res, level, frames[Number(req.params.frame)] ?? null);
});

// One tile by its place in the grid: column and row, from 0 at the top left
// This is what the viewer asks for
app.get(
  "/api/slides/:id/levels/:level/tiles/:column/:row",
  async (req, res) => {
    const level = await getLevel(req.params.id, req.params.level);
    if (!level) {
      res.status(404).json({ error: "slide or level not found" });
      return;
    }
    const index = await getFrameIndex(level.key);
    const frame = frameAt(
      index,
      Number(req.params.column),
      Number(req.params.row),
    );
    await sendFrame(res, level, frame);
  },
);

app.listen(config.port, () => {
  console.log(`api listening on http://localhost:${config.port}`);
});
