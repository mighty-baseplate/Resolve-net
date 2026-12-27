import express, { type Express, type RequestHandler } from "express";
import { z } from "zod";
import { insertIssueSchema, updateStatusSchema, voteSchema } from "@shared/schema";
import { requireLogin, setupAuth } from "./auth";
import { storage } from "./storage";
import { UPLOAD_DIR, imageExtension, readUpload, saveImage } from "./uploads";

const idSchema = z.coerce.number().int().positive().max(2147483647);

const requireAuthority: RequestHandler = (req, res, next) => {
  if (req.user?.role !== "authority") {
    res.status(403).json({ message: "Only authority accounts can do this" });
    return;
  }
  next();
};

export function registerRoutes(app: Express) {
  setupAuth(app);

  app.use("/uploads", express.static(UPLOAD_DIR, { index: false }));

  app.post("/api/upload", requireLogin, readUpload, async (req, res) => {
    const extension = req.file && imageExtension(req.file.buffer);
    if (!req.file || !extension) {
      res.status(400).json({ message: "Choose a JPEG, PNG, GIF or WebP image" });
      return;
    }
    res.json({ url: await saveImage(req.file.buffer, extension) });
  });

  app.get("/api/issues", requireLogin, async (req, res) => {
    res.json(await storage.getIssues(req.user!.id));
  });

  app.post("/api/issues", requireLogin, async (req, res) => {
    const issue = insertIssueSchema.parse(req.body);
    res.status(201).json(await storage.createIssue(issue, req.user!.id));
  });

  app.patch("/api/issues/:id/status", requireLogin, requireAuthority, async (req, res) => {
    const { status } = updateStatusSchema.parse(req.body);
    const issue = await storage.updateIssueStatus(idSchema.parse(req.params.id), status, req.user!.id);
    if (!issue) {
      res.status(404).json({ message: "Issue not found" });
      return;
    }
    res.json(issue);
  });

  app.post("/api/issues/:id/vote", requireLogin, async (req, res) => {
    const { increment } = voteSchema.parse(req.body);
    const issue = await storage.setVote(idSchema.parse(req.params.id), req.user!.id, increment);
    if (!issue) {
      res.status(404).json({ message: "Issue not found" });
      return;
    }
    res.json(issue);
  });

  app.use("/api", (_req, res) => {
    res.status(404).json({ message: "Not found" });
  });
}
