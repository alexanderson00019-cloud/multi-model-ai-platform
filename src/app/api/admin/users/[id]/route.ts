import { z } from "zod";
import { AppError, notFound } from "@/lib/errors";
import { db } from "@/server/db";
import { route } from "@/server/http";

type Params = { id: string };

const limit = z.number().int().min(0).max(2_000_000_000).nullable();
const patch = z
  .object({
    role: z.enum(["user", "admin"]),
    suspended: z.boolean(),
    dailyMessageLimit: limit,
    monthlyTokenLimit: limit,
  })
  .partial();

export const PATCH = route<Params, typeof patch>({ access: "admin", body: patch }, async ({ user, params, body }) => {
  // Admins cannot lock themselves out, so there is always at least one left.
  if (params.id === user.id && (body.role === "user" || body.suspended)) {
    throw new AppError("own_account", 409, "You cannot suspend yourself or remove your own admin role.");
  }
  const { count } = await db.user.updateMany({ where: { id: params.id }, data: body });
  if (!count) throw notFound("That user");
  if (body.suspended) await db.session.deleteMany({ where: { userId: params.id } });
});

export const DELETE = route<Params>({ access: "admin" }, async ({ user, params }) => {
  if (params.id === user.id) throw new AppError("own_account", 409, "Delete your own account from Settings instead.");
  const { count } = await db.user.deleteMany({ where: { id: params.id } });
  if (!count) throw notFound("That user");
});
