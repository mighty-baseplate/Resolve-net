import type { Server } from "http";
import { existsSync } from "fs";
import { readFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import express, { type Express } from "express";

const here = path.dirname(fileURLToPath(import.meta.url));

export async function setupVite(app: Express, server: Server) {
  // Vite is a development dependency, so production must not load it.
  const { createServer } = await import("vite");
  const vite = await createServer({
    configFile: path.resolve(here, "..", "vite.config.ts"),
    server: { middlewareMode: true, hmr: { server } },
    appType: "custom",
  });

  app.use(vite.middlewares);
  app.use(async (req, res, next) => {
    try {
      const template = await readFile(path.resolve(here, "..", "client", "index.html"), "utf-8");
      res.type("html").send(await vite.transformIndexHtml(req.originalUrl, template));
    } catch (err) {
      vite.ssrFixStacktrace(err as Error);
      next(err);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath = path.resolve(here, "public");
  if (!existsSync(distPath)) {
    throw new Error(`Could not find ${distPath}. Run "npm run build" first.`);
  }

  app.use(express.static(distPath));
  app.use((_req, res) => {
    res.sendFile(path.join(distPath, "index.html"));
  });
}
