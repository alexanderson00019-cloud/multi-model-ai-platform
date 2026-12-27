import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: {
    // Migrations need a direct connection. Set DIRECT_DATABASE_URL when
    // DATABASE_URL points at a connection pooler (Neon, Supabase, PgBouncer).
    url: process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL || "",
  },
});
