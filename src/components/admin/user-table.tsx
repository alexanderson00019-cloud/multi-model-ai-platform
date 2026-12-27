"use client";

import { Ban, Copy, Ellipsis, Gauge, KeyRound, RotateCcw, ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useCopy } from "@/components/chat/markdown";
import { Button, IconButton } from "@/components/ui/button";
import { ConfirmDialog, Dialog, type Confirmation } from "@/components/ui/dialog";
import { Field } from "@/components/ui/fields";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { NumberInput } from "@/components/ui/number-input";
import { RelativeTime } from "@/components/ui/relative-time";
import { api, errorText } from "@/lib/api";
import { formatCompact, formatCost, formatNumber } from "@/lib/format";
import type { AdminUser } from "@/server/admin";

interface UserTableProps {
  users: AdminUser[];
  ownId: string;
  defaults: { daily: number; monthly: number };
}

export function UserTable({ users, ownId, defaults }: UserTableProps) {
  const router = useRouter();
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [limits, setLimits] = useState<AdminUser | null>(null);
  const [password, setPassword] = useState<{ name: string; value: string } | null>(null);

  const update = async (user: AdminUser, change: Partial<Pick<AdminUser, "role" | "suspended">>) => {
    await api("PATCH", `/api/admin/users/${user.id}`, change);
    router.refresh();
  };
  const updateNow = (user: AdminUser, change: Parameters<typeof update>[1]) =>
    update(user, change).catch((error: unknown) => toast.error(errorText(error)));

  if (!users.length)
    return <p className="rounded-xl bg-sunken px-5 py-8 text-center text-sm text-muted">Nobody matches that search.</p>;

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-3xl text-sm">
          <thead className="text-left text-[13px] text-muted">
            <tr>
              <th className="py-2 pr-4 font-medium">User</th>
              <th className="px-4 py-2 font-medium">Joined</th>
              <th className="px-4 py-2 font-medium">Last active</th>
              <th className="px-4 py-2 text-right font-medium">Chats</th>
              <th className="px-4 py-2 text-right font-medium">Tokens this month</th>
              <th className="px-4 py-2 text-right font-medium">Est. cost</th>
              <th className="py-2 pl-4">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-t border-line">
                <td className="max-w-72 py-2.5 pr-4">
                  <span className="flex items-center gap-2 font-semibold">
                    <span className="truncate">{user.name}</span>
                    {user.role === "admin" && <Tag className="bg-accent-tint text-accent">Admin</Tag>}
                    {user.suspended && <Tag className="bg-danger-tint text-danger">Suspended</Tag>}
                    {(user.dailyMessageLimit !== null || user.monthlyTokenLimit !== null) && (
                      <Tag className="bg-sunken text-muted">Own limits</Tag>
                    )}
                  </span>
                  <span className="block truncate text-[13px] text-muted">{user.email}</span>
                </td>
                <td className="whitespace-nowrap px-4">
                  <RelativeTime iso={user.createdAt} />
                </td>
                <td className="whitespace-nowrap px-4">
                  {user.lastActiveAt ? <RelativeTime iso={user.lastActiveAt} /> : "Never"}
                </td>
                <td className="px-4 text-right tabular-nums">{formatNumber(user.conversations)}</td>
                <td className="px-4 text-right tabular-nums">{formatCompact(user.monthTokens)}</td>
                <td className="px-4 text-right tabular-nums">{formatCost(user.monthCost)}</td>
                <td className="pl-4 text-right">
                  <Menu>
                    <MenuTrigger asChild>
                      <IconButton label={`Actions for ${user.name}`} size="icon-sm">
                        <Ellipsis />
                      </IconButton>
                    </MenuTrigger>
                    <MenuContent align="end">
                      <MenuItem onSelect={() => setLimits(user)}>
                        <Gauge /> Usage limits
                      </MenuItem>
                      {user.hasPassword && (
                        <MenuItem
                          onSelect={() =>
                            setConfirmation({
                              title: `Reset ${user.name}’s password?`,
                              description:
                                "They are signed out everywhere and get a temporary password that you pass on to them.",
                              action: "Reset password",
                              run: async () => {
                                const result = await api<{ password: string }>(
                                  "POST",
                                  `/api/admin/users/${user.id}/password`,
                                );
                                setPassword({ name: user.name, value: result.password });
                              },
                            })
                          }
                        >
                          <KeyRound /> Reset password
                        </MenuItem>
                      )}
                      {user.id !== ownId && (
                        <>
                          <MenuItem
                            onSelect={() =>
                              user.role === "admin"
                                ? void updateNow(user, { role: "user" })
                                : setConfirmation({
                                    title: `Make ${user.name} an administrator?`,
                                    description:
                                      "They will be able to manage users, models and every setting on this site.",
                                    action: "Make administrator",
                                    run: () => update(user, { role: "admin" }),
                                  })
                            }
                          >
                            {user.role === "admin" ? <ShieldOff /> : <ShieldCheck />}
                            {user.role === "admin" ? "Remove admin role" : "Make administrator"}
                          </MenuItem>
                          <MenuSeparator />
                          {user.suspended ? (
                            <MenuItem onSelect={() => void updateNow(user, { suspended: false })}>
                              <RotateCcw /> Lift suspension
                            </MenuItem>
                          ) : (
                            <MenuItem
                              danger
                              onSelect={() =>
                                setConfirmation({
                                  title: `Suspend ${user.name}?`,
                                  description:
                                    "They are signed out at once and cannot sign in until you lift the suspension. Their data stays.",
                                  action: "Suspend",
                                  run: () => update(user, { suspended: true }),
                                })
                              }
                            >
                              <Ban /> Suspend
                            </MenuItem>
                          )}
                          <MenuItem
                            danger
                            onSelect={() =>
                              setConfirmation({
                                title: `Delete ${user.name}’s account?`,
                                description: `Everything stored for ${user.email} will be deleted. This cannot be undone.`,
                                action: "Delete account",
                                run: async () => {
                                  await api("DELETE", `/api/admin/users/${user.id}`);
                                  router.refresh();
                                },
                              })
                            }
                          >
                            <Trash2 /> Delete account
                          </MenuItem>
                        </>
                      )}
                    </MenuContent>
                  </Menu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
      {limits && <LimitsDialog key={limits.id} user={limits} defaults={defaults} onClose={() => setLimits(null)} />}
      {password && <PasswordDialog {...password} onClose={() => setPassword(null)} />}
    </>
  );
}

function Tag({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-xs font-semibold ${className}`}>{children}</span>;
}

function LimitsDialog({
  user,
  defaults,
  onClose,
}: {
  user: AdminUser;
  defaults: UserTableProps["defaults"];
  onClose: () => void;
}) {
  const router = useRouter();
  const [daily, setDaily] = useState(user.dailyMessageLimit);
  const [monthly, setMonthly] = useState(user.monthlyTokenLimit);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const site = (value: number) =>
    value ? `Empty uses the site limit of ${formatNumber(value)}.` : "Empty uses the site setting, which has no limit.";

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("PATCH", `/api/admin/users/${user.id}`, { dailyMessageLimit: daily, monthlyTokenLimit: monthly });
      router.refresh();
      onClose();
    } catch (caught) {
      setError(errorText(caught));
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Limits for ${user.name}`}
      description="0 means no limit."
      className="max-w-md"
    >
      <form onSubmit={save} className="space-y-5">
        <Field label="Messages per day" hint={site(defaults.daily)}>
          {(props) => <NumberInput {...props} min={0} value={daily} onChange={setDaily} />}
        </Field>
        <Field label="Tokens per month" hint={site(defaults.monthly)} error={error}>
          {(props) => <NumberInput {...props} min={0} value={monthly} onChange={setMonthly} />}
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>
            Save limits
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function PasswordDialog({ name, value, onClose }: { name: string; value: string; onClose: () => void }) {
  const { copied, copy } = useCopy();
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Temporary password"
      description={`Give this to ${name} and ask them to change it under Settings, Security. It is shown only now.`}
      className="max-w-md"
    >
      <div className="flex items-center gap-2 rounded-xl bg-sunken py-2 pl-4 pr-2">
        <code className="flex-1 font-mono text-base [overflow-wrap:anywhere]">{value}</code>
        <Button size="sm" onClick={() => void copy(value)}>
          <Copy /> {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </Dialog>
  );
}
