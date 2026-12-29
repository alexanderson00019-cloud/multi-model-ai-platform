import { cn } from "@/lib/utils";

const BLUE = "#0f4bb3";
const YELLOW = "#ffc72c";
const RED = "#d93025";
const WHITE = "#ffffff";
const BLACK = "#14161b";

/** International code flags, drawn on a 24 × 24 grid. */
const SIGNALS = {
  A: (
    <>
      <path fill={WHITE} d="M0 0h12v24H0z" />
      <path fill={BLUE} d="M12 0h12l-6 12 6 12H12z" />
    </>
  ),
  C: (
    <>
      <path fill={BLUE} d="M0 0h24v24H0z" />
      <path fill={WHITE} d="M0 4.8h24v14.4H0z" />
      <path fill={RED} d="M0 9.6h24v4.8H0z" />
    </>
  ),
  E: (
    <>
      <path fill={BLUE} d="M0 0h24v12H0z" />
      <path fill={RED} d="M0 12h24v12H0z" />
    </>
  ),
  // "I wish to communicate with you."
  K: (
    <>
      <path fill={YELLOW} d="M0 0h12v24H0z" />
      <path fill={BLUE} d="M12 0h12v24H12z" />
    </>
  ),
  L: (
    <>
      <path fill={YELLOW} d="M0 0h24v24H0z" />
      <path fill={BLACK} d="M12 0h12v12H12zM0 12h12v12H0z" />
    </>
  ),
  M: (
    <>
      <path fill={BLUE} d="M0 0h24v24H0z" />
      <path stroke={WHITE} strokeWidth="4.5" d="m0 0 24 24M24 0 0 24" />
    </>
  ),
  P: (
    <>
      <path fill={BLUE} d="M0 0h24v24H0z" />
      <path fill={WHITE} d="M8 8h8v8H8z" />
    </>
  ),
  R: (
    <>
      <path fill={RED} d="M0 0h24v24H0z" />
      <path fill={YELLOW} d="M9.6 0h4.8v24H9.6zM0 9.6h24v4.8H0z" />
    </>
  ),
  T: (
    <>
      <path fill={RED} d="M0 0h8v24H0z" />
      <path fill={WHITE} d="M8 0h8v24H8z" />
      <path fill={BLUE} d="M16 0h8v24h-8z" />
    </>
  ),
  Y: (
    <>
      <path fill={YELLOW} d="M0 0h24v24H0z" />
      <path
        stroke={RED}
        strokeWidth="3.4"
        d="M-2 7.6 7.6-2M-2 17.2 17.2-2M-2 26.8 26.8-2M7.4 26.8 26.8 7.4M17 26.8 26.8 17"
      />
    </>
  ),
};

export type Signal = keyof typeof SIGNALS;

/** Decoration only: the text next to it always says the same thing. */
export function SignalFlag({
  letter,
  className,
  style,
}: {
  letter: Signal;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      style={style}
      // Alfa is a swallowtail, so a square outline would not fit it.
      className={cn("shrink-0 overflow-hidden", letter !== "A" && "ring-1 ring-black/10 dark:ring-white/15", className)}
    >
      {SIGNALS[letter]}
    </svg>
  );
}
