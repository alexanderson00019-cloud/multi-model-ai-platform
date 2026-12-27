import { AppProvider } from "@/components/app/app-context";
import { AppShell } from "@/components/app/app-shell";
import { db } from "@/server/db";
import { listModelsFor } from "@/server/models";
import { requirePageUser } from "@/server/session";
import { getPlatformSettings } from "@/server/settings";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const [models, preferences, platform] = await Promise.all([
    listModelsFor(user.id),
    db.userSettings.findUnique({ where: { userId: user.id } }),
    getPlatformSettings(),
  ]);
  return (
    <AppProvider
      user={{ id: user.id, name: user.name, email: user.email, image: user.image, isAdmin: user.role === "admin" }}
      models={models}
      settings={{
        defaultModelId: preferences?.defaultModelId ?? null,
        enterToSend: preferences?.enterToSend ?? true,
        maxUploadMb: platform.maxUploadMb,
        maxFilesPerMessage: platform.maxFilesPerMessage,
        announcement: platform.announcement,
      }}
    >
      <AppShell>{children}</AppShell>
    </AppProvider>
  );
}
