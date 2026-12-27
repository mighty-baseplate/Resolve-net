import express, { type ErrorRequestHandler } from "express";
import multer from "multer";
import { ZodError } from "zod";
import { registerRoutes } from "./routes";

export function log(message: string) {
  console.log(`${new Date().toLocaleTimeString("en-US")} [express] ${message}`);
}

const handleError: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof ZodError) {
    res.status(400).json({ message: err.issues[0].message });
    return;
  }
  if (err instanceof multer.MulterError) {
    const message = err.code === "LIMIT_FILE_SIZE" ? "The image is larger than 5 MB" : err.message;
    res.status(400).json({ message });
    return;
  }

  const status = err.status ?? err.statusCode ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ message: status >= 500 ? "Something went wrong on the server" : err.message });
};

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (req.path.startsWith("/api")) {
      const start = Date.now();
      const { method, path } = req;
      res.on("finish", () => log(`${method} ${path} ${res.statusCode} in ${Date.now() - start}ms`));
    }
    next();
  });
  app.use(express.json());

  registerRoutes(app);
  app.use(handleError);
  return app;
}
