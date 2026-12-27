import { headers } from "next/headers";
import { DangerZone, GoogleAccount, PasswordForm, Sessions } from "@/components/settings/security";
import { PageSection } from "@/components/ui/page";
import { describeDevice } from "@/lib/device";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { googleSignInConfigured } from "@/server/env";
import { requirePageUser } from "@/server/session";

export const metadata = { title: "Security" };

export default async function SecurityPage() {
  const user = await requirePageUser();
  const [current, accounts, sessions] = await Promise.all([
    auth().api.getSession({ headers: await headers() }),
    db.account.findMany({ where: { userId: user.id }, select: { providerId: true } }),
    db.session.findMany({
      where: { userId: user.id, expiresAt: { gt: new Date() } },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: { id: true, userAgent: true, createdAt: true },
    }),
  ]);
  const hasPassword = accounts.some((account) => account.providerId === "credential");
  const hasGoogle = accounts.some((account) => account.providerId === "google");

  return (
    <>
      {hasPassword && (
        <PageSection title="Password" hint="Changing it signs you out on every other device.">
          <PasswordForm email={user.email} />
        </PageSection>
      )}
      {(googleSignInConfigured() || hasGoogle) && (
        <PageSection title="Google">
          <GoogleAccount connected={hasGoogle} />
        </PageSection>
      )}
      <PageSection title="Where you are signed in">
        <Sessions
          sessions={sessions.map((session) => ({
            id: session.id,
            device: describeDevice(session.userAgent),
            since: session.createdAt.toISOString(),
            current: session.id === current?.session.id,
          }))}
        />
      </PageSection>
      <PageSection title="Delete data">
        <DangerZone hasPassword={hasPassword} />
      </PageSection>
    </>
  );
}
