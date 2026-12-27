"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="grid h-full min-h-80 place-items-center p-4">
      <div className="max-w-sm rounded-2xl bg-panel p-8 text-ink">
        <h1 className="text-xl font-bold">This page could not load</h1>
        <p className="mt-2 text-muted">Something went wrong on our side. Your conversations are safe.</p>
        <Button variant="primary" className="mt-5" onClick={reset}>
          Try again
        </Button>
      </div>
    </main>
  );
}
