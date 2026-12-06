import type { RequestHandler } from "express";

// Requests slower than this are logged too, in milliseconds
const SLOW_REQUEST = 1000;

// Log requests that failed or were slow, one line each, e.g.
//   2026-12-06T09:12:03.120Z GET /api/slides/x 404 12ms
// Successful requests are not logged: the viewer asks for hundreds of tiles a second
export const logProblems: RequestHandler = (req, res, next) => {
  const start = performance.now();
  res.on("finish", () => {
    const ms = Math.round(performance.now() - start);
    if (res.statusCode >= 400 || ms >= SLOW_REQUEST) {
      const time = new Date().toISOString();
      console.log(
        `${time} ${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`,
      );
    }
  });
  next();
};
