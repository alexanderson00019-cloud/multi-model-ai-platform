import Link from "next/link";
import { ErrorTable } from "@/components/admin/error-table";
import { Figures } from "@/components/usage/figures";
import { UsageChart } from "@/components/usage/usage-chart";
import { Status } from "@/components/ui/status";
import { formatCompact, formatCost, formatNumber } from "@/lib/format";
import { PROVIDERS } from "@/lib/providers";
import { overview, systemHealth, usageReport } from "@/server/admin";
import { requirePageAdmin } from "@/server/session";

export const metadata = { title: "Admin" };

export default async function AdminOverviewPage() {
  await requirePageAdmin();
  const [summary, usage, health] = await Promise.all([overview(), usageReport(30), systemHealth()]);

  const notices = [
    ...health.providers
      .filter((provider) => provider.enabled && !provider.hasKey)
      .map((provider) => ({
        level: "warning" as const,
        text: `${provider.name} has no site key (${PROVIDERS[provider.id].envVar}). Only people with their own key can use it.`,
      })),
    ...health.providers
      .filter((provider) => provider.status === "critical")
      .map((provider) => ({
        level: "critical" as const,
        text: `${provider.name} failed ${provider.failed} of ${provider.total} requests in the last hour.`,
      })),
    ...(health.configuration.initialPasswordSet
      ? [
          {
            level: "warning" as const,
            text: "ADMIN_PASSWORD is still set on the server. Change your password, then remove the variable.",
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-10">
      {notices.length > 0 && (
        <ul className="space-y-2 rounded-xl bg-sunken px-5 py-4 text-sm" aria-label="Needs attention">
          {notices.map((notice) => (
            <li key={notice.text}>
              <Status level={notice.level}>{notice.text}</Status>
            </li>
          ))}
        </ul>
      )}
      <Figures
        items={[
          {
            label: "Users",
            value: formatNumber(summary.users),
            note: `${formatNumber(summary.newUsers)} new in 7 days`,
          },
          { label: "Active today", value: formatNumber(summary.activeUsers), note: "Last 24 hours" },
          { label: "Chats", value: formatCompact(summary.conversations) },
          { label: "Requests", value: formatCompact(usage.requests), note: "Last 30 days" },
          { label: "Tokens", value: formatCompact(usage.inputTokens + usage.outputTokens), note: "Last 30 days" },
          { label: "Estimated cost", value: formatCost(usage.costUsd), note: "Last 30 days" },
        ]}
      />
      <UsageChart daily={usage.daily} />
      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-lg font-bold">Latest errors</h2>
          <Link href="/admin/errors" className="text-sm font-semibold text-accent hover:underline">
            {summary.errors ? `${formatNumber(summary.errors)} in 24 hours` : "All errors"}
          </Link>
        </div>
        <ErrorTable errors={summary.recentErrors} />
      </section>
    </div>
  );
}
