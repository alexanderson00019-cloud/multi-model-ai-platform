import { PageHeader } from "@/components/app/app-shell";
import { cn } from "@/lib/utils";

interface PageProps {
  title: string;
  /** Controls at the right end of the bar. */
  actions?: React.ReactNode;
  /** Sits between the bar and the content, for example tabs. */
  nav?: React.ReactNode;
  width?: "narrow" | "wide" | "full";
  children: React.ReactNode;
}

const WIDTHS = { narrow: "max-w-2xl", wide: "max-w-6xl", full: "" };

/** The frame of every page except the chat itself. */
export function Page({ title, actions, nav, width = "narrow", children }: PageProps) {
  return (
    <>
      <PageHeader>
        <h1 className="truncate px-2 text-[15px] font-semibold tracking-normal">{title}</h1>
        {actions && <div className="ml-auto flex items-center gap-1">{actions}</div>}
      </PageHeader>
      {nav}
      {/* Focusable, so the arrow keys scroll it even when it holds no controls. */}
      <div tabIndex={0} role="region" aria-label={title} className="min-h-0 flex-1 overflow-y-auto -outline-offset-2">
        <div className={cn("mx-auto w-full px-4 pb-16 pt-4 sm:px-6", WIDTHS[width])}>{children}</div>
      </div>
    </>
  );
}

export function PageSection({
  title,
  hint,
  children,
  className,
}: {
  title: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border-t border-line py-7 first:border-t-0 first:pt-2", className)}>
      <h2 className="text-lg font-bold">{title}</h2>
      {hint && <p className="mt-1 max-w-prose text-sm text-muted">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}
