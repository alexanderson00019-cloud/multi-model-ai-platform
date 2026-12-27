import { KeyForm } from "@/components/settings/key-form";
import { PROVIDER_IDS } from "@/lib/providers";
import { db } from "@/server/db";
import { platformKey } from "@/server/keys";
import { requirePageUser } from "@/server/session";
import { getPlatformSettings } from "@/server/settings";

export const metadata = { title: "API keys" };

export default async function KeysPage() {
  const user = await requirePageUser();
  const [platform, saved, providers] = await Promise.all([
    getPlatformSettings(),
    // The encrypted key itself is not even loaded.
    db.apiCredential.findMany({ where: { userId: user.id }, select: { provider: true, hint: true } }),
    db.provider.findMany(),
  ]);

  if (!platform.allowOwnKeys) {
    return (
      <p className="rounded-xl bg-sunken p-5 text-sm">
        Personal API keys are turned off on this site. You use the keys its administrator has set up.
      </p>
    );
  }
  return (
    <>
      <p className="max-w-prose text-sm text-muted">
        With your own key, the provider bills you directly and this site&rsquo;s daily and monthly limits no longer
        apply. Keys are encrypted before they are stored and are never shown again, not even to administrators.
      </p>
      <ul className="mt-4 divide-y divide-line">
        {PROVIDER_IDS.map((id) => (
          <li key={id} className="py-6">
            <KeyForm
              provider={id}
              hint={saved.find((key) => key.provider === id)?.hint ?? null}
              shared={Boolean(platformKey(id))}
              enabled={providers.find((provider) => provider.id === id)?.enabled ?? false}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
