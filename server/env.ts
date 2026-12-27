import { existsSync } from "fs";

// Variables that are already set win over the ones in .env.
if (existsSync(".env")) process.loadEnvFile(".env");
