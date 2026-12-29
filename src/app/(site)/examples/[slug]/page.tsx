import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DemoChat } from "@/components/site/demo-chat";
import { PageIntro, Panel, textLink } from "@/components/site/section";
import { SiteLink } from "@/components/site/site-link";
import { Transcript } from "@/components/site/transcript";
import { Button } from "@/components/ui/button";
import { EXAMPLES, findExample } from "@/lib/examples";
import { listDemoModels } from "@/server/demo";
import { currentUser } from "@/server/session";

type Props = PageProps<"/examples/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const example = findExample((await params).slug);
  return example ? { title: `${example.name}: ${example.job}`, description: example.summary } : {};
}

export default async function ExamplePage({ params }: Props) {
  const example = findExample((await params).slug);
  if (!example) notFound();
  const [models, user] = await Promise.all([listDemoModels(), currentUser()]);
  const next = EXAMPLES[(EXAMPLES.indexOf(example) + 1) % EXAMPLES.length];
  const live = models.length > 0;

  return (
    <>
      <PageIntro title={example.name}>
        <p>{example.summary}</p>
      </PageIntro>
      <Panel>
        <div className="grid gap-x-12 gap-y-10 px-2 py-8 sm:py-12 lg:grid-cols-[1.3fr_1fr]">
          <div className="min-w-0">
            {live ? (
              <DemoChat
                key={example.slug}
                slug={example.slug}
                name={example.name}
                greeting={example.greeting}
                starters={example.starters}
                models={models}
              />
            ) : (
              <section aria-labelledby="sample" className="rounded-2xl border border-line p-5 sm:p-7">
                <h2 id="sample" className="text-xl font-bold">
                  Sample conversation
                </h2>
                <p className="mb-6 mt-1 text-sm text-muted">
                  Written by us to show how this chatbot should answer. Use it in Parley to try it with a real model.
                </p>
                <Transcript
                  turns={[{ role: "assistant", text: example.greeting }, ...example.sample]}
                  speaker={example.name}
                  label={`Sample conversation with ${example.name}`}
                />
              </section>
            )}
          </div>
          <div className="min-w-0 space-y-8">
            <div>
              <h2 className="text-xl font-bold">Make it yours</h2>
              <p className="mt-2 text-muted">
                Start a chat with these instructions, then swap in your own facts and rules.
              </p>
              <Button asChild variant="primary" className="mt-4">
                <SiteLink href={user ? `/chat?example=${example.slug}` : `/register?example=${example.slug}`}>
                  Use it in Parley
                </SiteLink>
              </Button>
            </div>
            <Rules title="What it knows" items={example.facts} />
            <Rules title="How it behaves" items={example.rules} />
          </div>
        </div>
        <p className="border-t border-line px-2 py-7">
          Next example:{" "}
          <SiteLink href={`/examples/${next.slug}`} className={textLink}>
            {next.name}, {next.job.toLowerCase()}
          </SiteLink>
        </p>
      </Panel>
    </>
  );
}

function Rules({ title, items }: { title: string; items: string[] }) {
  return (
    <section>
      <h2 className="text-xl font-bold">{title}</h2>
      <ul className="mt-2 divide-y divide-line">
        {items.map((item) => (
          <li key={item} className="py-2.5 text-[15px]">
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}
