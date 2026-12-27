/** Empties the test database, applies migrations and seeds it. */
import { execSync } from "node:child_process";
import { Client } from "pg";
import { DATABASE_URL } from "./test-env";

async function main() {
  const name = new URL(DATABASE_URL).pathname.slice(1);
  if (!name.endsWith("_test"))
    throw new Error(`Refusing to empty "${name}": the name of a test database must end in _test.`);

  execSync("npx prisma migrate deploy", { stdio: "inherit" });
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  const { rows } = await client.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
  );
  await client.query(`TRUNCATE ${rows.map((row) => `"${row.tablename}"`).join(", ")} CASCADE`);
  await client.end();
  execSync("npx tsx prisma/seed.ts", { stdio: "inherit" });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
