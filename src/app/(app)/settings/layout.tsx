import { Page } from "@/components/ui/page";
import { TabLinks } from "@/components/ui/tab-links";

const TABS = [
  { href: "/settings", label: "General" },
  { href: "/settings/keys", label: "API keys" },
  { href: "/settings/prompts", label: "Prompts" },
  { href: "/settings/usage", label: "Usage" },
  { href: "/settings/security", label: "Security" },
];

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <Page title="Settings" nav={<TabLinks label="Settings" tabs={TABS} />}>
      <div className="pt-4">{children}</div>
    </Page>
  );
}
