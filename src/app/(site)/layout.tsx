import { Logo } from "@/components/flags";
import { SiteLink } from "@/components/site/site-link";
import { SiteNav } from "@/components/site/site-nav";
import { Button } from "@/components/ui/button";
import { currentUser } from "@/server/session";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const signedIn = Boolean(await currentUser());
  return (
    <div className="flex min-h-dvh flex-col text-frame-ink">
      <a
        href="#content"
        className="sr-only z-50 rounded-lg bg-panel px-4 py-2 font-semibold text-ink focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <header className="on-frame mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3 sm:px-8">
        <SiteLink href="/" className="flex items-center gap-2.5 rounded-lg py-1.5 pr-2 text-lg font-bold">
          <Logo className="size-8 ring-1 ring-white/25" />
          Parley
        </SiteLink>
        <SiteNav />
        <div className="ml-auto flex items-center gap-1 sm:order-3">
          {signedIn ? (
            <Button asChild className="border-0 bg-signal text-[#12151c] hover:bg-[#ffd560]">
              <SiteLink href="/chat">Open Parley</SiteLink>
            </Button>
          ) : (
            <>
              <Button asChild variant="frame">
                <SiteLink href="/login">Sign in</SiteLink>
              </Button>
              <Button asChild className="border-0 bg-signal text-[#12151c] hover:bg-[#ffd560] max-sm:hidden">
                <SiteLink href="/register">Create account</SiteLink>
              </Button>
            </>
          )}
        </div>
      </header>
      <main id="content" className="flex-1">
        {children}
      </main>
      <footer className="on-frame mx-auto flex w-full max-w-6xl flex-wrap justify-between gap-x-10 gap-y-3 px-5 py-8 text-sm text-frame-muted sm:px-8">
        <p>The businesses in the examples are made up.</p>
        <p>
          Voice agents run on{" "}
          <a href="https://elevenlabs.io" rel="noopener" className="font-semibold text-frame-ink hover:underline">
            ElevenLabs
          </a>
          .
        </p>
      </footer>
    </div>
  );
}
