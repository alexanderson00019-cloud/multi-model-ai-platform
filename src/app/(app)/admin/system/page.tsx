import { ProviderFlag } from "@/components/flags";
import { PageSection } from "@/components/ui/page";
import { Status } from "@/components/ui/status";
import { formatNumber } from "@/lib/format";
import { systemHealth, type HealthStatus } from "@/server/admin";
import { requirePageAdmin } from "@/server/session";

export const metadata = { title: "System" };

export default async function SystemPage() {
  await requirePageAdmin();
  const { database, providers, configuration, interruptedReplies } = await systemHealth();

  return (
    <>
      <PageSection title="Database">
        {database.ok ? (
          <Status level={database.latencyMs > 500 ? "warning" : "good"}>
            Connected in {database.latencyMs} ms. PostgreSQL {database.version},{" "}
            {formatNumber(Math.round(database.sizeMb))} MB used.
          </Status>
        ) : (
          <Status level="critical">Not reachable</Status>
        )}
      </PageSection>
      <PageSection
        title="Providers"
        hint="Based on real requests in the last hour. Use “Test connection” under Providers and models to check a key."
      >
        <ul className="divide-y divide-line text-sm">
          {providers.map((provider) => (
            <li key={provider.id} className="grid gap-x-6 gap-y-1 py-3 first:pt-0 sm:grid-cols-[12rem_1fr]">
              <span className="flex items-center gap-2 font-semibold">
                <ProviderFlag provider={provider.id} /> {provider.name}
              </span>
              <Status level={provider.status}>{describe(provider)}</Status>
            </li>
          ))}
        </ul>
      </PageSection>
      <PageSection title="Replies">
        <Status level={interruptedReplies ? "warning" : "good"}>
          {interruptedReplies
            ? `${formatNumber(interruptedReplies)} replies were cut off by the server in the last 24 hours.`
            : "No replies were cut off by the server in the last 24 hours."}
        </Status>
      </PageSection>
      <PageSection title="Configuration">
        <dl className="grid max-w-xl gap-x-6 gap-y-2.5 text-sm sm:grid-cols-[12rem_1fr]">
          <Row label="Address">{configuration.url}</Row>
          <Row label="Environment">{configuration.environment}</Row>
          {configuration.release && <Row label="Release">{configuration.release}</Row>}
          <Row label="Node.js">{configuration.node}</Row>
          <Row label="This server has run for">{formatNumber(configuration.uptimeMinutes)} min</Row>
          <Row label="Google sign-in">
            {configuration.googleSignIn ? "On" : "Off. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to use it."}
          </Row>
        </dl>
      </PageSection>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="[overflow-wrap:anywhere] max-sm:mb-2">{children}</dd>
    </>
  );
}

function describe(provider: {
  enabled: boolean;
  hasKey: boolean;
  total: number;
  failed: number;
  averageSeconds: number;
  status: HealthStatus;
}) {
  if (!provider.enabled) return "Turned off";
  const activity = provider.total
    ? `${formatNumber(provider.total)} requests, ${formatNumber(provider.failed)} failed, ${provider.averageSeconds.toFixed(1)} s on average.`
    : "No requests in the last hour.";
  return provider.hasKey ? activity : `No site key. ${activity}`;
}
