import express, { Router } from "express";
import {
  findProblem,
  getAnnotations,
  saveAnnotations,
} from "../services/annotations.js";
import { getSlide } from "../services/slides.js";

// Largest annotation upload we accept. nginx.conf allows the same size
const MAX_UPLOAD = "5mb";

// /api/slides/:id/annotations. server.ts mounts it there; mergeParams makes :id visible here
export const annotationsRouter = Router({ mergeParams: true });

// The slide's annotations as GeoJSON
annotationsRouter.get(
  "/",
  async (req: express.Request<{ id: string }>, res) => {
    if (!(await getSlide(req.params.id))) {
      res.status(404).json({ error: `slide "${req.params.id}" not found` });
      return;
    }
    // Annotations change, so browsers must always ask again
    res.set("Cache-Control", "no-store");
    res.json(await getAnnotations(req.params.id));
  },
);

// Replace the slide's annotations. The viewer always sends the whole collection
annotationsRouter.put(
  "/",
  express.json({
    limit: MAX_UPLOAD,
    type: ["application/json", "application/geo+json"],
  }),
  async (req: express.Request<{ id: string }>, res) => {
    if (!(await getSlide(req.params.id))) {
      res.status(404).json({ error: `slide "${req.params.id}" not found` });
      return;
    }
    const problem = findProblem(req.body);
    if (problem) {
      res.status(400).json({ error: problem });
      return;
    }
    await saveAnnotations(req.params.id, req.body);
    res.status(204).end();
  },
);
