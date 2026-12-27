import "./env";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@shared/schema";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL must be set. Copy .env.example to .env and fill it in.");
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Without a listener, a dropped idle connection would stop the whole server.
pool.on("error", (err) => console.error("Database connection lost:", err.message));

export const db = drizzle({ client: pool, schema });
