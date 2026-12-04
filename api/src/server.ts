import express from "express";
import { config } from "./config.js";
import { listSlideIds } from "./s3.js";
import { getSlide } from "./slides.js";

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

app.listen(config.port, () => {
  console.log(`api listening on http://localhost:${config.port}`);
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
