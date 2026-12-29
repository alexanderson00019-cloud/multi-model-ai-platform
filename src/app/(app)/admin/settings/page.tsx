import { PlatformForm } from "@/components/admin/platform-form";
import { requirePageAdmin } from "@/server/session";
import { getPlatformSettings } from "@/server/settings";

export const metadata = { title: "Site settings" };

export default async function AdminSettingsPage() {
  await requirePageAdmin();
  const settings = await getPlatformSettings();
  return (
    <PlatformForm
      initial={{
        registrationOpen: settings.registrationOpen,
        allowOwnKeys: settings.allowOwnKeys,
        announcement: settings.announcement,
        messagesPerMinute: settings.messagesPerMinute,
        dailyMessageLimit: settings.dailyMessageLimit,
        monthlyTokenLimit: settings.monthlyTokenLimit,
        maxUploadMb: settings.maxUploadMb,
        maxFilesPerMessage: settings.maxFilesPerMessage,
        contextTokenBudget: settings.contextTokenBudget,
        publicDemos: settings.publicDemos,
        demoDailyLimit: settings.demoDailyLimit,
      }}
    />
  );
}
