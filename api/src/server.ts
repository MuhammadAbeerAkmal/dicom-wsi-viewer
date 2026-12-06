import express from "express";
import { config } from "./config.js";
import { annotationsRouter } from "./routes/annotations.js";
import { slidesRouter } from "./routes/slides.js";

const app = express();
app.disable("x-powered-by");

// Health check: lets people and tools see that the api is running
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Slides and their tiles, and the annotations drawn on them
app.use("/api/slides", slidesRouter);
app.use("/api/slides/:id/annotations", annotationsRouter);

app.listen(config.port, () => {
  console.log(`api listening on http://localhost:${config.port}`);
});
