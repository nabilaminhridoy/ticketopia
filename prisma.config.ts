import { defineConfig } from "prisma/config";

// Prisma 7 no longer reads .env by itself
try { process.loadEnvFile(); } catch { /* variables come from the environment */ }

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx --env-file-if-exists=.env prisma/seed.ts" },
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
