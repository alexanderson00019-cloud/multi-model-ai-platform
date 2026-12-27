"use client";

import { Menu as MenuIcon, PanelLeft, SquarePen } from "lucide-react";
import { Dialog } from "radix-ui";
import { createContext, useContext, useState } from "react";
import { IconButton } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useApp } from "./app-context";
import { Sidebar } from "./sidebar";

const ShellContext = createContext<{ openMenu: () => void; toggleSidebar: () => void }>({
  openMenu: () => undefined,
  toggleSidebar: () => undefined,
});

/** A white panel on the blue field. The field holds the navigation. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { settings } = useApp();
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  return (
    <ShellContext.Provider
      value={{ openMenu: () => setDrawer(true), toggleSidebar: () => setCollapsed((value) => !value) }}
    >
      <div className="flex h-dvh">
        <aside
          className={cn(
            "on-frame hidden w-68 shrink-0 transition-[margin] duration-200 lg:block",
            collapsed && "invisible -ml-65",
          )}
          aria-label="Sidebar"
        >
          <Sidebar onNavigate={() => undefined} />
        </aside>

        <Dialog.Root open={drawer} onOpenChange={setDrawer}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 animate-fade bg-[#0a1430]/50 lg:hidden" />
            <Dialog.Content
              aria-describedby={undefined}
              className="on-frame fixed inset-y-0 left-0 z-50 w-[min(20rem,86vw)] animate-slide bg-frame shadow-pop outline-none lg:hidden"
            >
              <Dialog.Title className="sr-only">Menu</Dialog.Title>
              <Sidebar onNavigate={() => setDrawer(false)} />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        <div className="flex min-w-0 flex-1 flex-col lg:py-2.5 lg:pr-2.5">
          {settings.announcement && (
            <p
              role="status"
              className="bg-signal px-4 py-2 text-center text-sm font-medium text-[#12151c] lg:mb-2 lg:rounded-xl"
            >
              {settings.announcement}
            </p>
          )}
          <main className="flex min-h-0 flex-1 flex-col overflow-hidden bg-panel lg:rounded-2xl">{children}</main>
        </div>
      </div>
    </ShellContext.Provider>
  );
}

/** The bar at the top of every page. */
export function PageHeader({ children, className }: { children?: React.ReactNode; className?: string }) {
  const { openMenu, toggleSidebar } = useContext(ShellContext);
  const { newChat } = useApp();
  return (
    <header className={cn("flex h-14 shrink-0 items-center gap-1 px-2 sm:px-3", className)}>
      <IconButton label="Open menu" className="lg:hidden" onClick={openMenu}>
        <MenuIcon />
      </IconButton>
      <IconButton label="Show or hide sidebar" className="max-lg:hidden" onClick={toggleSidebar}>
        <PanelLeft />
      </IconButton>
      <div className="flex min-w-0 flex-1 items-center gap-1">{children}</div>
      <IconButton label="New chat" className="lg:hidden" onClick={() => newChat()}>
        <SquarePen />
      </IconButton>
    </header>
  );
}
