import { ProviderFlag } from "@/components/flags";
import { RelativeTime } from "@/components/ui/relative-time";
import type { ProviderId } from "@/lib/providers";

interface ErrorRow {
  id: string;
  createdAt: Date;
  source: string;
  provider: ProviderId | null;
  modelName: string | null;
  code: string;
  status: number | null;
  message: string;
  user?: { email: string } | null;
}

const SOURCE_NAMES: Record<string, string> = {
  provider: "Provider",
  upload: "Upload",
  auth: "Sign-in",
  server: "Server",
};

export function ErrorTable({ errors }: { errors: ErrorRow[] }) {
  if (!errors.length)
    return <p className="rounded-xl bg-sunken px-5 py-8 text-center text-sm text-muted">No errors recorded.</p>;
  return (
    <ul className="divide-y divide-line text-sm">
      {errors.map((error) => (
        <li key={error.id} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[8.5rem_1fr]">
          <div className="text-muted">
            <RelativeTime iso={error.createdAt.toISOString()} />
          </div>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 font-semibold">
              {error.provider && <ProviderFlag provider={error.provider} />}
              {error.modelName ?? SOURCE_NAMES[error.source] ?? error.source}
              <code className="font-mono text-[13px] font-normal text-muted">
                {error.code}
                {error.status ? ` · ${error.status}` : ""}
              </code>
            </p>
            <p className="mt-0.5 [overflow-wrap:anywhere]">{error.message}</p>
            {error.user && <p className="mt-0.5 text-[13px] text-muted">{error.user.email}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
