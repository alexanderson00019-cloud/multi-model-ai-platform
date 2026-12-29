"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/fields";
import { authClient } from "@/lib/auth-client";
import { findExample } from "@/lib/examples";

interface AuthFormProps {
  mode: "login" | "register";
  google: boolean;
  registrationOpen: boolean;
}

const OAUTH_ERRORS: Record<string, string> = {
  account_not_linked:
    "An account with this email already exists. Sign in with your password, then connect Google in Settings → Security.",
};

/** Better Auth's wording is written for developers, so common cases get plainer text. */
function explain(error: { code?: string; message?: string; status?: number }): string {
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password do not match an account.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "An account with this email already exists. Sign in instead.";
    case "PASSWORD_TOO_SHORT":
      return "Use at least 10 characters for your password.";
  }
  if (error.status === 429)
    return error.message?.includes("sign-in") ? error.message : "Too many attempts. Wait a minute and try again.";
  return error.message || "Could not reach the server. Try again.";
}

export function AuthForm({ mode, google, registrationOpen }: AuthFormProps) {
  const params = useSearchParams();
  const oauthError = params.get("error");
  const [error, setError] = useState<string | null>(
    oauthError ? (OAUTH_ERRORS[oauthError] ?? "Google sign-in did not finish. Try again.") : null,
  );
  const [busy, setBusy] = useState<"form" | "google" | null>(null);
  const registering = mode === "register";
  // Set by "Use it in Parley" on the public site. Only a known example is passed on.
  const example = findExample(params.get("example"));
  const query = example ? `?example=${example.slug}` : "";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    setBusy("form");
    setError(null);
    const result = registering
      ? await authClient.signUp.email({ email, password, name: String(form.get("name")).trim() })
      : await authClient.signIn.email({ email, password });
    if (result.error) {
      setError(explain(result.error));
      setBusy(null);
      return;
    }
    // A full load, so nothing from a previous account stays in memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/chat${query}`);
  }

  async function withGoogle() {
    setBusy("google");
    setError(null);
    const result = await authClient.signIn.social({
      provider: "google",
      callbackURL: `/chat${query}`,
      errorCallbackURL: "/login",
    });
    if (result.error) {
      setError(explain(result.error));
      setBusy(null);
    }
  }

  if (registering && !registrationOpen) {
    return (
      <>
        <h2 className="text-2xl font-bold">Registration is closed</h2>
        <p className="mt-2 text-muted">New accounts are not being accepted right now.</p>
        <Button asChild variant="primary" className="mt-6">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </>
    );
  }

  return (
    <>
      <h2 className="text-2xl font-bold">{registering ? "Create your account" : "Sign in"}</h2>
      {example && <p className="mt-2 text-muted">Then you can start with the {example.name} example.</p>}
      <form onSubmit={submit} className="mt-6 space-y-4">
        {error && (
          <p role="alert" className="rounded-lg bg-danger-tint px-3 py-2.5 text-sm text-danger">
            {error}
          </p>
        )}
        {registering && (
          <Field label="Name">
            {(props) => <Input {...props} name="name" autoComplete="name" required maxLength={80} />}
          </Field>
        )}
        <Field label="Email">
          {(props) => <Input {...props} name="email" type="email" autoComplete="email" required />}
        </Field>
        <Field label="Password" hint={registering ? "At least 10 characters" : undefined}>
          {(props) => (
            <Input
              {...props}
              name="password"
              type="password"
              autoComplete={registering ? "new-password" : "current-password"}
              minLength={registering ? 10 : undefined}
              maxLength={128}
              required
            />
          )}
        </Field>
        <Button type="submit" variant="primary" className="w-full" loading={busy === "form"} disabled={busy !== null}>
          {registering ? "Create account" : "Sign in"}
        </Button>
      </form>
      {google && (
        <Button className="mt-3 w-full" onClick={withGoogle} loading={busy === "google"} disabled={busy !== null}>
          Continue with Google
        </Button>
      )}
      {(registering || registrationOpen) && (
        <p className="mt-6 text-sm text-muted">
          {registering ? "Already have an account? " : "New here? "}
          <Link
            href={`${registering ? "/login" : "/register"}${query}`}
            className="font-semibold text-accent underline-offset-2 hover:underline"
          >
            {registering ? "Sign in" : "Create an account"}
          </Link>
        </p>
      )}
    </>
  );
}
