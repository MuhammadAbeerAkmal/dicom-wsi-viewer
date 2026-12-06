import express from "express";
import { handleErrors, notFound } from "./middleware/errors.js";
import { logProblems } from "./middleware/logging.js";
import { annotationsRouter } from "./routes/annotations.js";
import { slidesRouter } from "./routes/slides.js";

// The api with all its routes, not yet listening on a port.
// server.ts starts it; the tests start their own copy
export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(logProblems);

  // Health check: lets people and tools see that the api is running
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Slides and their tiles, and the annotations drawn on them
  app.use("/api/slides", slidesRouter);
  app.use("/api/slides/:id/annotations", annotationsRouter);

  // Any other /api address, and errors from all routes above. These two must come last
  app.use("/api", notFound);
  app.use(handleErrors);

  return app;
}
