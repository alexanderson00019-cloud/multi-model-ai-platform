import { ProviderSection } from "@/components/admin/provider-section";
import { listProviders } from "@/server/admin";
import { requirePageAdmin } from "@/server/session";

export const metadata = { title: "Providers and models" };

export default async function AdminModelsPage() {
  await requirePageAdmin();
  const providers = await listProviders();
  return (
    <div className="divide-y divide-line">
      {providers.map((provider) => (
        <ProviderSection key={provider.id} provider={provider} />
      ))}
    </div>
  );
}
