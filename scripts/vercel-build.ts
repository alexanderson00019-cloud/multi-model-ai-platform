/**
 * Build command on Vercel. The site is built first, so a broken build never
 * touches the database. Migrations and first-run data are applied for
 * production only: preview deployments must not change the live database.
 */
import { execSync } from "node:child_process";

const run = (command: string) => execSync(command, { stdio: "inherit" });
const production = process.env.VERCEL_ENV === "production";

if (production) {
  const missing = ["DATABASE_URL", "BETTER_AUTH_SECRET", "ENCRYPTION_KEY"].filter((name) => !process.env[name]?.trim());
  if (missing.length) {
    console.error(`Set these environment variables in the Vercel project, then deploy again: ${missing.join(", ")}`);
    process.exit(1);
  }
}

run("npm run build");
if (production) {
  run("npm run db:deploy");
  run("npm run db:seed");
}
