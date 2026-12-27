import { GeneralForm } from "@/components/settings/general-form";
import { db } from "@/server/db";
import { requirePageUser } from "@/server/session";

export const metadata = { title: "Settings" };

export default async function GeneralSettingsPage() {
  const user = await requirePageUser();
  const settings = await db.userSettings.findUnique({ where: { userId: user.id } });
  return (
    <GeneralForm
      email={user.email}
      initial={{
        name: user.name,
        defaultModelId: settings?.defaultModelId ?? null,
        customInstructions: settings?.customInstructions ?? "",
        enterToSend: settings?.enterToSend ?? true,
        summarizeOverflow: settings?.summarizeOverflow ?? true,
      }}
    />
  );
}
