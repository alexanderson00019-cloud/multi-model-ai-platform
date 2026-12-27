"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/app/app-context";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog, type Confirmation } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/fields";
import { RelativeTime } from "@/components/ui/relative-time";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";

const FAILED = "Something went wrong. Try again.";

export function PasswordForm({ email }: { email: string }) {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: failure } = await authClient.changePassword({
      currentPassword: current,
      newPassword: next,
      revokeOtherSessions: true,
    });
    setBusy(false);
    if (failure)
      return setError(
        failure.code === "INVALID_PASSWORD" ? "The current password is not correct." : (failure.message ?? FAILED),
      );
    setCurrent("");
    setNext("");
    toast.success("Password changed");
    router.refresh();
  };

  return (
    <form onSubmit={save} className="max-w-sm space-y-4">
      {/* Lets password managers update the right entry. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <Field label="Current password">
        {(props) => (
          <Input
            {...props}
            type="password"
            required
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
          />
        )}
      </Field>
      <Field label="New password" hint="At least 10 characters." error={error}>
        {(props) => (
          <Input
            {...props}
            type="password"
            required
            minLength={10}
            maxLength={128}
            autoComplete="new-password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
          />
        )}
      </Field>
      <Button type="submit" loading={busy} disabled={!current || next.length < 10}>
        Change password
      </Button>
    </form>
  );
}

export function GoogleAccount({ connected }: { connected: boolean }) {
  if (connected)
    return <p className="text-sm text-muted">Your Google account is connected. You can sign in with it.</p>;
  return (
    <Button
      onClick={async () => {
        const { error } = await authClient.linkSocial({ provider: "google", callbackURL: "/settings/security" });
        if (error) toast.error(error.message ?? FAILED);
      }}
    >
      Connect Google account
    </Button>
  );
}

interface SessionRow {
  id: string;
  device: string;
  since: string;
  current: boolean;
}

export function Sessions({ sessions }: { sessions: SessionRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <>
      <ul className="divide-y divide-line text-sm">
        {sessions.map((session) => (
          <li key={session.id} className="flex items-center justify-between gap-4 py-2.5 first:pt-0">
            <span className="font-medium">{session.device}</span>
            <span className="text-muted">
              {session.current ? (
                "This device"
              ) : (
                <>
                  Signed in <RelativeTime iso={session.since} />
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
      {sessions.length > 1 && (
        <Button
          className="mt-3"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            const { error } = await authClient.revokeOtherSessions();
            setBusy(false);
            if (error) return void toast.error(error.message ?? FAILED);
            toast.success("Signed out everywhere else");
            router.refresh();
          }}
        >
          Sign out other devices
        </Button>
      )}
    </>
  );
}

export function DangerZone({ hasPassword }: { hasPassword: boolean }) {
  const { refreshConversations } = useApp();
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [deleting, setDeleting] = useState(false);

  return (
    <div className="divide-y divide-line">
      <DangerRow title="All chats" text="Deletes every chat and the files in them. Comparisons and settings stay.">
        <Button
          variant="danger"
          onClick={() =>
            setConfirmation({
              title: "Delete all your chats?",
              description: "Every chat and the files in them will be deleted. This cannot be undone.",
              action: "Delete all chats",
              run: async () => {
                await api("DELETE", "/api/conversations");
                refreshConversations();
                toast.success("All chats deleted");
              },
            })
          }
        >
          Delete all chats
        </Button>
      </DangerRow>
      <DangerRow title="Your account" text="Deletes your profile, chats, files, saved keys and settings.">
        <Button variant="danger" onClick={() => setDeleting(true)}>
          Delete account
        </Button>
      </DangerRow>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
      {deleting && <DeleteAccountDialog hasPassword={hasPassword} onClose={() => setDeleting(false)} />}
    </div>
  );
}

function DangerRow({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 first:pt-0">
      <div className="max-w-sm">
        <h3 className="text-sm font-semibold tracking-normal">{title}</h3>
        <p className="text-sm text-muted">{text}</p>
      </div>
      {children}
    </div>
  );
}

function DeleteAccountDialog({ hasPassword, onClose }: { hasPassword: boolean; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: failure } = await authClient.deleteUser(hasPassword ? { password } : {});
    if (!failure) {
      // A full load clears this account's data from memory.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      return window.location.assign("/register");
    }
    setBusy(false);
    setError(
      failure.code === "INVALID_PASSWORD"
        ? "That password is not correct."
        : failure.code === "SESSION_EXPIRED"
          ? "For your safety, sign out, sign in again, and then delete the account."
          : (failure.message ?? FAILED),
    );
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Delete your account?"
      description="Your profile, chats, files, saved keys and settings will be deleted. This cannot be undone."
      className="max-w-md"
    >
      <form onSubmit={remove} className="space-y-5">
        {hasPassword ? (
          <Field label="Enter your password to confirm" error={error}>
            {(props) => (
              <Input
                {...props}
                type="password"
                required
                autoFocus
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            )}
          </Field>
        ) : (
          error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="danger" loading={busy} disabled={hasPassword && !password}>
            Delete account
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
