import { CompareForm, type ComparisonDraft } from "@/components/compare/compare-form";
import { ComparisonHistory } from "@/components/compare/comparison-history";
import { Page, PageSection } from "@/components/ui/page";
import { AppError } from "@/lib/errors";
import { getComparison, listComparisons } from "@/server/compare";
import { requirePageUser } from "@/server/session";

export const metadata = { title: "Compare models" };

async function loadDraft(userId: string, id: string | undefined): Promise<ComparisonDraft | null> {
  if (!id) return null;
  try {
    const { prompt, systemPrompt, attachments, entries } = await getComparison(userId, id);
    return { prompt, systemPrompt, attachments, modelIds: entries.flatMap((entry) => entry.modelId ?? []) };
  } catch (error) {
    // The comparison was deleted since; an empty form is still useful.
    if (error instanceof AppError) return null;
    throw error;
  }
}

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  const user = await requirePageUser();
  const [draft, comparisons] = await Promise.all([loadDraft(user.id, from), listComparisons(user.id)]);
  return (
    <Page title="Compare models">
      <PageSection
        title="Ask several models at once"
        hint="Their answers appear side by side, with the time, tokens and cost of each."
      >
        <CompareForm key={from} draft={draft} />
      </PageSection>
      <PageSection title="Earlier comparisons">
        <ComparisonHistory comparisons={comparisons} />
      </PageSection>
    </Page>
  );
}
