import express from "express";
import { config } from "./config.js";
import { slidesRouter } from "./routes/slides.js";

const app = express();
app.disable("x-powered-by");

// Health check: lets people and tools see that the api is running
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Slides and their tiles
app.use("/api/slides", slidesRouter);

app.listen(config.port, () => {
  console.log(`api listening on http://localhost:${config.port}`);
});
