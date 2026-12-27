import { AppError } from "@/lib/errors";
import { db } from "@/server/db";
import { route } from "@/server/http";
import { newModel } from "@/server/model-schema";

export const POST = route({ access: "admin", body: newModel }, async ({ body }) => {
  const exists = await db.aiModel.count({ where: { providerId: body.providerId, apiName: body.apiName } });
  if (exists) throw new AppError("duplicate", 409, "That model has already been added.");
  const { id } = await db.aiModel.create({ data: body });
  return { id };
});
