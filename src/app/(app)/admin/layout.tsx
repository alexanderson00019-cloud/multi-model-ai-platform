import { Page } from "@/components/ui/page";
import { TabLinks } from "@/components/ui/tab-links";
import { requirePageAdmin } from "@/server/session";

const TABS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/models", label: "Providers and models" },
  { href: "/admin/usage", label: "Usage" },
  { href: "/admin/errors", label: "Errors" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/system", label: "System" },
];

/** Layouts are not rendered again on navigation, so every admin page repeats this check. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requirePageAdmin();
  return (
    <Page title="Admin" width="wide" nav={<TabLinks label="Admin" tabs={TABS} />}>
      <div className="pt-4">{children}</div>
    </Page>
  );
}
