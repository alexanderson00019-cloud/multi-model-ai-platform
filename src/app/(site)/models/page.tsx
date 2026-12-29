import type { Metadata } from "next";
import { ProviderFlag } from "@/components/flags";
import { PageIntro, Panel, textLink } from "@/components/site/section";
import { SiteLink } from "@/components/site/site-link";
import { formatCompact, formatPrice } from "@/lib/format";
import { PROVIDERS } from "@/lib/providers";
import { publicModels } from "@/server/showcase";

export const metadata: Metadata = {
  title: "Models",
  description: "The OpenAI, Google Gemini and DeepSeek models in Parley, with their strengths and prices.",
};

export default async function ModelsPage() {
  const groups = await publicModels();
  return (
    <>
      <PageIntro title="Pick a model for the task">
        <p>Small ones are quick and cheap. Large ones think longer. In Parley you can change your mind mid-chat.</p>
      </PageIntro>
      <Panel>
        <div className="px-2 py-8 sm:py-12">
          {groups.length === 0 && <p className="text-muted">No models are switched on yet.</p>}
          {groups.map(({ provider, models }) => (
            <section key={provider} aria-labelledby={provider} className="mb-12">
              <h2 id={provider} className="flex items-center gap-3 text-2xl font-bold">
                <ProviderFlag provider={provider} className="size-7 rounded-md" />
                {PROVIDERS[provider].name}
              </h2>
              <div
                role="region"
                tabIndex={0}
                aria-label={`${PROVIDERS[provider].name} models`}
                className="mt-4 overflow-x-auto"
              >
                <table className="w-full min-w-[44rem] table-fixed text-left">
                  <thead className="text-sm text-muted">
                    <tr className="border-b border-line">
                      <th className="w-[22%] py-2 pr-4 font-medium">Model</th>
                      <th className="w-[34%] py-2 pr-4 font-medium">Good for</th>
                      <th className="w-[10%] py-2 pr-4 font-medium">Images</th>
                      <th className="py-2 pr-4 text-right font-medium">Memory</th>
                      <th className="py-2 pr-4 text-right font-medium">Input price</th>
                      <th className="py-2 text-right font-medium">Output price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {models.map((model) => (
                      <tr key={model.id} className="border-b border-line align-top">
                        <th className="py-3 pr-4 font-semibold">{model.name}</th>
                        <td className="py-3 pr-4 text-muted">{model.description}</td>
                        <td className="py-3 pr-4 text-muted">{model.supportsVision ? "Yes" : "No"}</td>
                        <td className="py-3 pr-4 text-right text-muted">{formatCompact(model.contextWindow)}</td>
                        <td className="py-3 pr-4 text-right">{formatPrice(model.inputPrice)}</td>
                        <td className="py-3 text-right">{formatPrice(model.outputPrice)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
          <p className="max-w-prose text-muted">
            Memory is how many tokens a model can read at once; a token is about three quarters of an English word.
            Prices are estimates in US dollars per million tokens. The providers can change them at any time.
          </p>
          <p className="mt-4">
            <SiteLink href="/compare" className={textLink}>
              Compare their answers side by side
            </SiteLink>
          </p>
        </div>
      </Panel>
    </>
  );
}
