import { cn } from "@/lib/utils";
import { SignalFlag, type Signal } from "./signal-flag";

/** The top of a public page, on the blue field. */
export function PageIntro({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="on-frame mx-auto max-w-6xl px-5 pb-10 pt-8 sm:px-8 sm:pb-14 sm:pt-14">
      <h1 className="max-w-3xl text-[clamp(2.25rem,6vw,3.75rem)] font-bold leading-[1.04] tracking-[-0.035em]">
        {title}
      </h1>
      <div className="mt-4 max-w-xl text-lg text-frame-muted">{children}</div>
    </div>
  );
}

/** The white panel that holds everything below the intro. */
export function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mx-2 rounded-2xl bg-panel text-ink sm:mx-2.5", className)}>
      <div className="mx-auto max-w-6xl px-3 sm:px-6">{children}</div>
    </div>
  );
}

interface SectionProps {
  id?: string;
  flag: Signal;
  title: string;
  lead: React.ReactNode;
  children: React.ReactNode;
}

export function Section({ id, flag, title, lead, children }: SectionProps) {
  return (
    <section id={id} className="scroll-mt-4 border-t border-line px-2 py-12 first:border-t-0 sm:py-16">
      <div className="flex items-start gap-x-4 gap-y-3 max-sm:flex-col">
        <SignalFlag letter={flag} className="mt-1 size-8 rounded-md" />
        <div>
          <h2 className="text-[clamp(1.6rem,3.5vw,2.25rem)] font-bold leading-tight tracking-[-0.025em]">{title}</h2>
          <p className="mt-2 max-w-prose text-[17px] text-muted">{lead}</p>
        </div>
      </div>
      <div className="mt-8">{children}</div>
    </section>
  );
}

export const textLink = "font-semibold text-accent underline-offset-4 hover:underline";
