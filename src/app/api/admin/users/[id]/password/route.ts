import { randomInt } from "node:crypto";
import { AppError } from "@/lib/errors";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { route } from "@/server/http";

type Params = { id: string };

// No look-alike characters, because someone will read this out or retype it.
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Sets a temporary password and signs the user out everywhere. Shown once, stored only as a hash. */
export const POST = route<Params>({ access: "admin", perMinute: 20 }, async ({ params }) => {
  const account = await db.account.findFirst({ where: { userId: params.id, providerId: "credential" } });
  if (!account) throw new AppError("no_password", 409, "This user signs in with Google and has no password.");
  const password = Array.from({ length: 16 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  const context = await auth().$context;
  await db.$transaction([
    db.account.update({ where: { id: account.id }, data: { password: await context.password.hash(password) } }),
    db.session.deleteMany({ where: { userId: params.id } }),
  ]);
  return { password };
});
