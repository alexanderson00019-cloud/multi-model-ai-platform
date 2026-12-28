/** Safe to run on every deployment: it only adds what is missing. */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../src/generated/prisma/client";
import { CATALOG, DEFAULT_MAX_OUTPUT } from "./catalog";
import { directDatabaseUrl } from "./connection";

const connectionString = directDatabaseUrl();
if (!connectionString) throw new Error("DATABASE_URL is not set");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function seedProviders() {
  for (const id of ["openai", "gemini", "deepseek"] as const) {
    await db.provider.upsert({ where: { id }, create: { id }, update: {} });
  }
  await db.platformSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });

  // Models an administrator deleted must not come back on the next deployment.
  if (await db.aiModel.count()) return console.log("Models: already set up");
  await db.aiModel.createMany({
    data: CATALOG.map(({ prices: [inputPrice, cachedInputPrice, outputPrice], ...model }, index) => ({
      ...model,
      sortOrder: (index + 1) * 10,
      maxOutputTokens: DEFAULT_MAX_OUTPUT,
      inputPrice,
      cachedInputPrice,
      outputPrice,
    })),
  });
  console.log(`Models: added ${CATALOG.length}`);
}

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return console.log("Administrator: ADMIN_EMAIL and ADMIN_PASSWORD not set, skipped");
  if (password.length < 10) throw new Error("ADMIN_PASSWORD must have at least 10 characters");

  // An existing account is never promoted: whoever registered it may not be you.
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    return console.log(
      existing.role === "admin"
        ? "Administrator: already set up"
        : "Administrator: that address already has a normal account, skipped",
    );
  }
  const id = randomUUID();
  await db.user.create({
    data: {
      id,
      email,
      name: "Administrator",
      role: "admin",
      emailVerified: true,
      accounts: {
        create: { id: randomUUID(), accountId: id, providerId: "credential", password: await hashPassword(password) },
      },
    },
  });
  console.log("Administrator: created");
}

async function main() {
  await seedProviders();
  await seedAdmin();
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
