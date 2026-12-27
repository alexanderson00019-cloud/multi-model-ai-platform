import { Figures, Meter, RangeLinks } from "@/components/usage/figures";
import { ModelTable } from "@/components/usage/model-table";
import { UsageChart } from "@/components/usage/usage-chart";
import { formatCompact, formatCost, formatNumber } from "@/lib/format";
import { parseRange, usageReport } from "@/server/admin";
import { limitsFor, messagesToday, tokensThisMonth } from "@/server/limits";
import { requirePageUser } from "@/server/session";
import { getPlatformSettings } from "@/server/settings";

export const metadata = { title: "Usage" };

export default async function UsagePage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const days = parseRange((await searchParams).days);
  const user = await requirePageUser();
  const [settings, report, today, month] = await Promise.all([
    getPlatformSettings(),
    usageReport(days, user.id),
    messagesToday(user.id),
    tokensThisMonth(user.id),
  ]);
  const limits = limitsFor(user, settings);

  return (
    <div className="space-y-10">
      <section aria-label="Limits" className="grid gap-8 sm:grid-cols-2">
        <Meter
          label="Messages today"
          used={today}
          limit={limits.daily}
          format={formatNumber}
          note="Resets at midnight UTC."
        />
        <Meter
          label="Tokens this month"
          used={month}
          limit={limits.monthlyTokens}
          format={formatCompact}
          note="Resets on the 1st, UTC."
        />
        {settings.allowOwnKeys && (
          <p className="text-[13px] text-muted sm:col-span-2 sm:-mt-3">
            Replies made with your own API key do not count towards these limits.
          </p>
        )}
      </section>
      <section aria-label="Activity" className="space-y-7">
        <RangeLinks current={days} path="/settings/usage" />
        <Figures
          items={[
            {
              label: "Requests",
              value: formatNumber(report.requests),
              note: report.failed ? `${formatNumber(report.failed)} failed` : undefined,
            },
            { label: "Tokens in", value: formatCompact(report.inputTokens) },
            { label: "Tokens out", value: formatCompact(report.outputTokens) },
            { label: "Estimated cost", value: formatCost(report.costUsd) },
          ]}
        />
        <UsageChart daily={report.daily} />
        <ModelTable models={report.models} />
        <p className="text-[13px] text-muted">
          Includes the short requests that write chat titles and summaries. Costs are estimates from each
          provider&rsquo;s list prices.
        </p>
      </section>
    </div>
  );
}
