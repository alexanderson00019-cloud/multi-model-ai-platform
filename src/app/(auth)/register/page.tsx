import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { googleSignInConfigured } from "@/server/env";
import { getPlatformSettings } from "@/server/settings";

export const metadata = { title: "Create account" };

export default async function Page() {
  const { registrationOpen } = await getPlatformSettings();
  return (
    <Suspense>
      <AuthForm mode="register" google={googleSignInConfigured()} registrationOpen={registrationOpen} />
    </Suspense>
  );
}
