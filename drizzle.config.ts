import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// Si DATABASE_URL ya viene definida (por ejemplo, para migrar Neon), se respeta.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/esquema.ts",
  out: "./src/db/migraciones",
  casing: "snake_case",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
