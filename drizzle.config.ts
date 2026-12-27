import "./server/env";
import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL must be set. Copy .env.example to .env and fill it in.");
}

export default defineConfig({
  out: "./migrations",
  schema: "./shared/schema.ts",
  dialect: "postgresql",
  tablesFilter: ["users", "issues", "votes"], // leave the session table alone
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
});
