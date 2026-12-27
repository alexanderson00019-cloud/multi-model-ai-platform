import Link from "next/link";
import { cn } from "@/lib/utils";

export function Figures({ items }: { items: { label: string; value: string; note?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:flex sm:flex-wrap sm:gap-x-12">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-[13px] text-muted">{item.label}</dt>
          <dd className="mt-0.5 text-[26px] font-bold leading-tight tracking-[-0.02em]">{item.value}</dd>
          {item.note && <dd className="text-[13px] text-muted">{item.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

interface MeterProps {
  label: string;
  used: number;
  /** 0 means there is no limit. */
  limit: number;
  format: (value: number) => string;
  note: string;
}

export function Meter({ label, used, limit, format, note }: MeterProps) {
  const share = limit > 0 ? Math.min(1, used / limit) : 0;
  const tone = share >= 1 ? "bg-danger" : share >= 0.8 ? "bg-warning" : "bg-accent";
  const track = share >= 1 ? "bg-danger-tint" : share >= 0.8 ? "bg-warning-tint" : "bg-accent-tint";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="text-muted">
          {format(used)}
          {limit > 0 ? ` of ${format(limit)}` : " · no limit"}
        </span>
      </div>
      {limit > 0 && (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuenow={Math.round(share * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          className={cn("mt-2 h-2 overflow-hidden rounded-full", track)}
        >
          <div className={cn("h-full rounded-full", tone)} style={{ width: `${share * 100}%` }} />
        </div>
      )}
      <p className="mt-1.5 text-[13px] text-muted">{share >= 1 ? `Limit reached. ${note}` : note}</p>
    </div>
  );
}

export const RANGE_OPTIONS = [7, 30, 90];

export function RangeLinks({ current, path }: { current: number; path: string }) {
  return (
    <nav aria-label="Period" className="flex w-fit rounded-lg bg-sunken p-0.5 text-sm font-semibold">
      {RANGE_OPTIONS.map((days) => (
        <Link
          key={days}
          href={`${path}?days=${days}`}
          scroll={false}
          aria-current={days === current ? "true" : undefined}
          className={cn(
            "rounded-md px-3 py-1.5 text-muted hover:text-ink",
            days === current && "bg-raised text-ink shadow-sm",
          )}
        >
          {days} days
        </Link>
      ))}
    </nav>
  );
}
