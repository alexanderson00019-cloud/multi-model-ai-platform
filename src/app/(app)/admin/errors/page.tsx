import Link from "next/link";
import { ClearErrors } from "@/components/admin/clear-errors";
import { ErrorTable } from "@/components/admin/error-table";
import { Pagination, parsePage } from "@/components/ui/pagination";
import { cn } from "@/lib/utils";
import { listErrors } from "@/server/admin";
import { requirePageAdmin } from "@/server/session";

export const metadata = { title: "Errors" };

const SOURCES = [
  { value: "", label: "All" },
  { value: "provider", label: "Providers" },
  { value: "upload", label: "Uploads" },
  { value: "server", label: "Server" },
];

export default async function ErrorsPage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string; page?: string }>;
}) {
  await requirePageAdmin();
  const params = await searchParams;
  const source = SOURCES.some((option) => option.value === params.source) ? params.source! : "";
  const page = parsePage(params.page);
  const { total, pages, errors } = await listErrors({ source, page });

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Source" className="flex w-fit rounded-lg bg-sunken p-0.5 text-sm font-semibold">
          {SOURCES.map((option) => (
            <Link
              key={option.value}
              href={option.value ? `/admin/errors?source=${option.value}` : "/admin/errors"}
              aria-current={option.value === source ? "true" : undefined}
              className={cn(
                "rounded-md px-3 py-1.5 text-muted hover:text-ink",
                option.value === source && "bg-raised text-ink shadow-sm",
              )}
            >
              {option.label}
            </Link>
          ))}
        </nav>
        {total > 0 && <ClearErrors />}
      </div>
      <ErrorTable errors={errors} />
      <Pagination page={page} pages={pages} path="/admin/errors" query={source ? { source } : {}} />
    </>
  );
}
