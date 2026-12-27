import { UserTable } from "@/components/admin/user-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/fields";
import { Pagination, parsePage } from "@/components/ui/pagination";
import { formatNumber } from "@/lib/format";
import { listUsers } from "@/server/admin";
import { requirePageAdmin } from "@/server/session";
import { getPlatformSettings } from "@/server/settings";

export const metadata = { title: "Users" };

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>;
}) {
  const admin = await requirePageAdmin();
  const params = await searchParams;
  const search = (typeof params.search === "string" ? params.search : "").trim().slice(0, 200);
  const page = parsePage(params.page);
  const [{ total, pages, users }, settings] = await Promise.all([listUsers({ search, page }), getPlatformSettings()]);

  return (
    <>
      <form role="search" className="mb-4 flex max-w-md gap-2">
        <Input
          type="search"
          name="search"
          defaultValue={search}
          placeholder="Name or email"
          aria-label="Search users"
        />
        <Button type="submit">Search</Button>
      </form>
      <p className="mb-1 text-[13px] text-muted">
        {formatNumber(total)} {total === 1 ? "user" : "users"}
        {search && ` matching “${search}”`}
      </p>
      <UserTable
        users={users}
        ownId={admin.id}
        defaults={{ daily: settings.dailyMessageLimit, monthly: settings.monthlyTokenLimit }}
      />
      <Pagination page={page} pages={pages} path="/admin/users" query={search ? { search } : {}} />
    </>
  );
}
