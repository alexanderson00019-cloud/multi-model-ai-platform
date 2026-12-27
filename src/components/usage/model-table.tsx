import { ProviderFlag } from "@/components/flags";
import { formatCost, formatNumber } from "@/lib/format";
import type { ProviderId } from "@/lib/providers";

interface ModelRow {
  provider: ProviderId;
  modelName: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  averageSeconds: number;
}

export function ModelTable({ models }: { models: ModelRow[] }) {
  if (!models.length) return null;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-xl text-sm">
        <thead className="text-left text-[13px] text-muted">
          <tr>
            <th className="py-2 pr-4 font-medium">Model</th>
            <th className="px-4 py-2 text-right font-medium">Requests</th>
            <th className="px-4 py-2 text-right font-medium">Tokens in</th>
            <th className="px-4 py-2 text-right font-medium">Tokens out</th>
            <th className="px-4 py-2 text-right font-medium">Avg. time</th>
            <th className="py-2 pl-4 text-right font-medium">Est. cost</th>
          </tr>
        </thead>
        <tbody>
          {models.map((model) => (
            <tr key={`${model.provider}:${model.modelName}`} className="border-t border-line tabular-nums">
              <td className="py-2.5 pr-4 normal-nums">
                <span className="flex items-center gap-2 font-semibold">
                  <ProviderFlag provider={model.provider} />
                  {model.modelName}
                </span>
              </td>
              <td className="px-4 text-right">{formatNumber(model.requests)}</td>
              <td className="px-4 text-right">{formatNumber(model.inputTokens)}</td>
              <td className="px-4 text-right">{formatNumber(model.outputTokens)}</td>
              <td className="px-4 text-right">{model.averageSeconds.toFixed(1)} s</td>
              <td className="pl-4 text-right font-semibold">{formatCost(model.costUsd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
