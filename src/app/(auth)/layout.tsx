import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo, ProviderFlag } from "@/components/flags";
import { PROVIDER_IDS, PROVIDERS } from "@/lib/providers";
import { currentUser } from "@/server/session";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await currentUser()) redirect("/chat");
  return (
    <main className="on-frame grid min-h-dvh text-frame-ink lg:grid-cols-[1.1fr_1fr]">
      <section className="flex flex-col justify-between gap-8 px-6 pb-2 pt-8 sm:px-10 lg:p-14">
        <Link href="/" className="flex items-center gap-3 self-start rounded-lg pr-2 text-lg font-bold">
          <Logo className="size-9 ring-1 ring-white/25" />
          Parley
        </Link>
        <div className="max-w-xl">
          <h1 className="text-[clamp(2rem,5vw,3.5rem)] font-bold leading-[1.05] tracking-[-0.03em]">
            Three AI makers, one conversation
          </h1>
          <p className="mt-4 max-w-md text-frame-muted max-lg:text-sm">
            Ask, write, code, translate and question your documents. Switch models mid-chat, or put them side by side.
          </p>
        </div>
        <ul className="hidden gap-8 lg:flex">
          {PROVIDER_IDS.map((id) => (
            <li key={id} className="flex items-center gap-2.5 text-sm font-medium">
              <ProviderFlag provider={id} className="size-7 rounded-md" />
              {PROVIDERS[id].name}
            </li>
          ))}
        </ul>
      </section>
      <section className="flex p-3 sm:p-6 lg:py-3 lg:pl-0 lg:pr-3">
        <div className="flex w-full flex-col justify-center rounded-2xl bg-panel p-6 text-ink sm:p-10 lg:px-16">
          <div className="mx-auto w-full max-w-sm">{children}</div>
        </div>
      </section>
    </main>
  );
}
