import "./env";
import { createServer } from "http";
import { createApp, log } from "./app";
import { serveStatic, setupVite } from "./vite";

const app = createApp();
const server = createServer(app);

// The page routes come last so they don't catch the API.
if (process.env.NODE_ENV === "production") {
  serveStatic(app);
} else {
  await setupVite(app, server);
}

const port = Number(process.env.PORT ?? 3000);
server.listen(port, () => log(`serving on http://localhost:${port}`));
