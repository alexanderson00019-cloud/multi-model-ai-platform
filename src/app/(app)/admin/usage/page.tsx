import { Figures, RangeLinks } from "@/components/usage/figures";
import { ModelTable } from "@/components/usage/model-table";
import { UsageChart } from "@/components/usage/usage-chart";
import { formatCompact, formatCost, formatNumber } from "@/lib/format";
import { parseRange, usageReport } from "@/server/admin";
import { requirePageAdmin } from "@/server/session";

export const metadata = { title: "Site usage" };

export default async function AdminUsagePage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requirePageAdmin();
  const days = parseRange((await searchParams).days);
  const report = await usageReport(days);
  const failedShare = report.requests ? (report.failed / report.requests) * 100 : 0;

  return (
    <div className="space-y-9">
      <RangeLinks current={days} path="/admin/usage" />
      <Figures
        items={[
          { label: "Requests", value: formatNumber(report.requests) },
          {
            label: "Failed",
            value: formatNumber(report.failed),
            note: report.requests ? `${failedShare.toFixed(1)}% of requests` : undefined,
          },
          { label: "Tokens in", value: formatCompact(report.inputTokens) },
          { label: "Tokens out", value: formatCompact(report.outputTokens) },
          { label: "Estimated cost", value: formatCost(report.costUsd), note: "Includes people’s own keys" },
        ]}
      />
      <UsageChart daily={report.daily} />
      {report.models.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-bold">By model</h2>
          <ModelTable models={report.models} />
        </section>
      )}
      {report.users.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-bold">Highest cost by user</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-lg text-sm">
              <thead className="text-left text-[13px] text-muted">
                <tr>
                  <th className="py-2 pr-4 font-medium">User</th>
                  <th className="px-4 py-2 text-right font-medium">Requests</th>
                  <th className="px-4 py-2 text-right font-medium">Tokens</th>
                  <th className="py-2 pl-4 text-right font-medium">Est. cost</th>
                </tr>
              </thead>
              <tbody>
                {report.users.map((user) => (
                  <tr key={user.id} className="border-t border-line tabular-nums">
                    <td className="py-2.5 pr-4 normal-nums">
                      <span className="block font-semibold">{user.name}</span>
                      <span className="text-[13px] text-muted">{user.email}</span>
                    </td>
                    <td className="px-4 text-right">{formatNumber(user.requests)}</td>
                    <td className="px-4 text-right">{formatNumber(user.tokens)}</td>
                    <td className="pl-4 text-right font-semibold">{formatCost(user.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
