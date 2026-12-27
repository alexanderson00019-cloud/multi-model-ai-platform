import { notFound } from "@/lib/errors";
import { db } from "@/server/db";
import { route } from "@/server/http";
import { modelPatch } from "@/server/model-schema";

type Params = { id: string };

export const PATCH = route<Params, typeof modelPatch>(
  { access: "admin", body: modelPatch },
  async ({ params, body }) => {
    const { count } = await db.aiModel.updateMany({ where: { id: params.id }, data: body });
    if (!count) throw notFound("That model");
  },
);

export const DELETE = route<Params>({ access: "admin" }, async ({ params }) => {
  const { count } = await db.aiModel.deleteMany({ where: { id: params.id } });
  if (!count) throw notFound("That model");
});
