import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

const STYLES = {
  good: { icon: CircleCheck, color: "text-good" },
  warning: { icon: TriangleAlert, color: "text-warning" },
  critical: { icon: CircleAlert, color: "text-danger" },
};

/** Always an icon and words, never colour alone. */
export function Status({
  level,
  children,
  className,
}: {
  level: keyof typeof STYLES;
  children: React.ReactNode;
  className?: string;
}) {
  const { icon: Icon, color } = STYLES[level];
  return (
    <span className={cn("inline-flex items-start gap-1.5", className)}>
      <Icon className={cn("mt-0.5 size-4 shrink-0", color)} aria-hidden />
      <span>{children}</span>
    </span>
  );
}
