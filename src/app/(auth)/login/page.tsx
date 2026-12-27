import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { googleSignInConfigured } from "@/server/env";
import { getPlatformSettings } from "@/server/settings";

export const metadata = { title: "Sign in" };

export default async function Page() {
  const { registrationOpen } = await getPlatformSettings();
  return (
    <Suspense>
      <AuthForm mode="login" google={googleSignInConfigured()} registrationOpen={registrationOpen} />
    </Suspense>
  );
}
