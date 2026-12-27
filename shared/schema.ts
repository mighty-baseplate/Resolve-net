import { pgTable, text, serial, integer, jsonb, timestamp, primaryKey } from "drizzle-orm/pg-core";
import { z } from "zod";

const coordinate = (limit: number) =>
  z.number({ message: "Choose a location" }).min(-limit, "Choose a location").max(limit, "Choose a location");

export const locationSchema = z.object(
  { lat: coordinate(90), lng: coordinate(180) },
  { message: "Choose a location" },
);

export type Location = z.infer<typeof locationSchema>;

export const roles = ["resident", "authority"] as const;
export const issueStatuses = ["reported", "in_progress", "resolved"] as const;
export type IssueStatus = (typeof issueStatuses)[number];

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  role: text("role", { enum: roles }).notNull().default("resident"),
});

export const issues = pgTable("issues", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  location: jsonb("location").$type<Location>().notNull(),
  address: text("address"),
  imageUrl: text("image_url"),
  status: text("status", { enum: issueStatuses }).notNull().default("reported"),
  votes: integer("votes").notNull().default(0),
  userId: integer("user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// One row per person and issue, so nobody can vote twice.
export const votes = pgTable(
  "votes",
  {
    issueId: integer("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.issueId, table.userId] })],
);

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

export const registerSchema = z.object({
  username: z.string().trim().min(3, "Use at least 3 characters").max(30, "Use at most 30 characters"),
  password: z.string().min(8, "Use at least 8 characters").max(200, "Use at most 200 characters"),
  role: z.enum(roles).default("resident"),
  inviteCode: z.string().optional(),
});

export const insertIssueSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120, "Use at most 120 characters"),
  description: z.string().trim().min(1, "Description is required").max(5000, "Use at most 5000 characters"),
  address: z.string().trim().min(1, "Choose a location").max(300),
  location: locationSchema,
  // Only files this server stored itself
  imageUrl: z.string().min(1, "Image is required").regex(/^\/uploads\/[\w-]+\.(jpg|png|gif|webp)$/, "Upload an image first"),
});

export const updateStatusSchema = z.object({ status: z.enum(issueStatuses) });
export const voteSchema = z.object({ increment: z.boolean() });

export type User = typeof users.$inferSelect;
export type PublicUser = Pick<User, "id" | "username" | "role">;
export type LoginData = z.infer<typeof loginSchema>;
export type RegisterData = z.input<typeof registerSchema>;
export type InsertIssue = z.infer<typeof insertIssueSchema>;
export type Issue = typeof issues.$inferSelect & { hasVoted: boolean };
