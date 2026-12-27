/** Clean, evenly spaced axis values from 0 to at least `max`. */
export function axisTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0];
  const rough = max / count;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= rough)!;
  const top = Math.ceil(max / step);
  return Array.from({ length: top + 1 }, (_, index) => index * step);
}

/** Dates are days in UTC, the same days the limits use. */
export const formatDay = (day: string, long = false) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    ...(long && { weekday: "short" }),
  });
