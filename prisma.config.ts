import "dotenv/config";
import { defineConfig } from "prisma/config";
import { directDatabaseUrl } from "./prisma/connection";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: {
    // Migrations need a direct connection. Set DIRECT_DATABASE_URL when
    // DATABASE_URL points at a connection pooler (Neon, Supabase, PgBouncer).
    url: directDatabaseUrl(),
  },
});
