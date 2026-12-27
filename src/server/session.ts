import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { User } from "@/generated/prisma/client";
import { auth } from "./auth";
import { db } from "./db";

/** The signed-in user, read from the database so role and suspension are current. */
export async function userFromHeaders(requestHeaders: Headers): Promise<User | null> {
  const session = await auth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const user = await db.user.findUnique({ where: { id: session.user.id } });
  if (!user || user.suspended) return null;

  if (!user.lastActiveAt || Date.now() - user.lastActiveAt.getTime() > 5 * 60_000) {
    await db.user.updateMany({ where: { id: user.id }, data: { lastActiveAt: new Date() } });
  }
  return user;
}

export const currentUser = cache(async () => userFromHeaders(await headers()));

/** For pages: sends visitors to the sign-in page. */
export async function requirePageUser(): Promise<User> {
  return (await currentUser()) ?? redirect("/login");
}

export async function requirePageAdmin(): Promise<User> {
  const user = await requirePageUser();
  if (user.role !== "admin") redirect("/chat");
  return user;
}
