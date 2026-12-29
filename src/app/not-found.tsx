import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="grid h-dvh place-items-center p-4">
      <div className="max-w-sm rounded-2xl bg-panel p-8">
        <h1 className="text-xl font-bold">This page does not exist</h1>
        <p className="mt-2 text-muted">The link may be old, or what it led to was deleted.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button asChild variant="primary">
            <Link href="/chat">Go to your chats</Link>
          </Button>
          <Button asChild>
            <Link href="/">Home page</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
