import type { ErrorRequestHandler, RequestHandler } from "express";

// An /api address that no route handles
export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "not found" });
};

// Every error thrown in a route ends up here (Express 5 also catches them in async routes).
// A problem with the request, like broken JSON or a too big upload, comes with a 4xx
// status: the browser gets that status and the message. Anything else is our fault:
// the full error goes to the log, the browser only gets "internal error",
// without file paths or other details of the server
export const handleErrors: ErrorRequestHandler = (error, req, res, next) => {
  // Part of the answer was sent already: let Express close the connection
  if (res.headersSent) {
    next(error);
    return;
  }
  const status = Number(error?.status);
  if (status >= 400 && status < 500) {
    res.status(status).json({ error: error.message });
    return;
  }
  console.error(`${req.method} ${req.originalUrl} failed:`, error);
  res.status(500).json({ error: "internal error" });
};
