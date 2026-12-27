import type { ProviderId } from "@/lib/providers";
import { PROVIDERS } from "@/lib/providers";
import { cn } from "@/lib/utils";

const BLUE = "#0f4bb3";
const YELLOW = "#ffc72c";
const RED = "#d93025";

/** International code flags for the first letter of each provider: Oscar, Golf and Delta. */
const FLAGS: Record<ProviderId, React.ReactNode> = {
  openai: (
    <>
      <path fill={YELLOW} d="M0 0v24h24z" />
      <path fill={RED} d="M0 0h24v24z" />
    </>
  ),
  gemini: (
    <>
      <path fill={YELLOW} d="M0 0h24v24H0z" />
      <path fill={BLUE} d="M4 0h4v24H4zM12 0h4v24h-4zM20 0h4v24h-4z" />
    </>
  ),
  deepseek: (
    <>
      <path fill={YELLOW} d="M0 0h24v24H0z" />
      <path fill={BLUE} d="M0 6h24v12H0z" />
    </>
  ),
};

export function ProviderFlag({ provider, className }: { provider: ProviderId; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      role="img"
      aria-label={PROVIDERS[provider].name}
      className={cn("size-4 shrink-0 rounded-[4px] ring-1 ring-black/10 dark:ring-white/15", className)}
    >
      {FLAGS[provider]}
    </svg>
  );
}

/** Flag "P" (Papa) with its white square turned into a speech bubble. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-8 shrink-0 rounded-[22%]", className)}>
      <rect width="32" height="32" rx="7" fill="#1857c9" />
      <path fill="#fff" d="M9 9h14v12h-7.5L11 25v-4H9z" />
    </svg>
  );
}
