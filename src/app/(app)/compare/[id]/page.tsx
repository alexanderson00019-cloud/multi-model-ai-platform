import { notFound } from "next/navigation";
import { ComparisonView } from "@/components/compare/comparison-view";
import { AppError } from "@/lib/errors";
import { getComparison } from "@/server/compare";
import { requirePageUser } from "@/server/session";

export const metadata = { title: "Comparison" };

export default async function ComparisonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageUser();
  const comparison = await getComparison(user.id, id).catch((error: unknown) => {
    if (error instanceof AppError && error.status === 404) notFound();
    throw error;
  });
  return <ComparisonView key={id} comparison={comparison} />;
}
