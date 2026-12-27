import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="grid h-dvh place-items-center p-4">
      <div className="max-w-sm rounded-2xl bg-panel p-8">
        <h1 className="text-xl font-bold">This page does not exist</h1>
        <p className="mt-2 text-muted">The link may be old, or the conversation was deleted.</p>
        <Button asChild variant="primary" className="mt-5">
          <Link href="/chat">Go to your chats</Link>
        </Button>
      </div>
    </main>
  );
}
