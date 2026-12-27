import Link from "next/link";
import { Button } from "./button";

interface PaginationProps {
  page: number;
  pages: number;
  path: string;
  query?: Record<string, string>;
}

export function Pagination({ page, pages, path, query = {} }: PaginationProps) {
  if (pages < 2) return null;
  const href = (target: number) => `${path}?${new URLSearchParams({ ...query, page: String(target) })}`;
  return (
    <nav aria-label="Pages" className="mt-5 flex items-center gap-3 text-sm">
      {page > 1 && (
        <Button asChild size="sm">
          <Link href={href(page - 1)}>Previous</Link>
        </Button>
      )}
      <span className="text-muted">
        Page {page} of {pages}
      </span>
      {page < pages && (
        <Button asChild size="sm">
          <Link href={href(page + 1)}>Next</Link>
        </Button>
      )}
    </nav>
  );
}

export const parsePage = (value: string | undefined) =>
  Math.max(1, Math.min(10_000, Number.parseInt(value ?? "1", 10) || 1));
