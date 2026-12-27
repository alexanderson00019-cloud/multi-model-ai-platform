"use client";

import {
  ChevronsUpDown,
  Columns3,
  Ellipsis,
  Gauge,
  LogOut,
  Monitor,
  Moon,
  PenLine,
  Pin,
  PinOff,
  Search,
  Settings,
  ShieldCheck,
  SquarePen,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/flags";
import { Button, IconButton } from "@/components/ui/button";
import { ConfirmDialog, type Confirmation } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { api, errorText } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { readTheme, setTheme, subscribeTheme, type ThemeChoice } from "@/lib/theme";
import type { ConversationSummary } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "./app-context";

function groupByAge(items: ConversationSummary[]) {
  const midnight = new Date().setHours(0, 0, 0, 0);
  const day = 86_400_000;
  const groups: [string, ConversationSummary[]][] = [
    ["Pinned", []],
    ["Today", []],
    ["Yesterday", []],
    ["Last 7 days", []],
    ["Older", []],
  ];
  for (const item of items) {
    const time = new Date(item.updatedAt).getTime();
    const index = item.pinned
      ? 0
      : time >= midnight
        ? 1
        : time >= midnight - day
          ? 2
          : time >= midnight - 7 * day
            ? 3
            : 4;
    groups[index][1].push(item);
  }
  return groups.filter(([, list]) => list.length);
}

export function Sidebar({ onNavigate }: { onNavigate: () => void }) {
  const { newChat, conversations } = useApp();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const { setSearch } = conversations;

  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query, setSearch]);

  return (
    <div className="flex h-full flex-col text-frame-ink">
      <div className="flex h-14 items-center gap-2.5 px-4">
        <Logo className="size-7 ring-1 ring-white/25" />
        <span className="font-bold tracking-tight">Parley</span>
      </div>

      <nav aria-label="Main" className="space-y-0.5 px-2">
        <SidebarButton
          icon={SquarePen}
          active={pathname === "/chat"}
          onClick={() => {
            newChat();
            onNavigate();
          }}
        >
          New chat
        </SidebarButton>
        <SidebarButton icon={Columns3} href="/compare" active={pathname.startsWith("/compare")} onClick={onNavigate}>
          Compare models
        </SidebarButton>
      </nav>

      <div className="relative mx-3 mt-4">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-frame-muted"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search chats"
          aria-label="Search chats"
          className="h-9 w-full rounded-lg bg-frame-hover pl-8.5 pr-8 text-sm placeholder:text-frame-muted [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setQuery("")}
            className="absolute right-1.5 top-1.5 rounded-md p-1 hover:bg-frame-hover"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      <div className="mt-2 flex-1 overflow-y-auto px-2 pb-4">
        <History onNavigate={onNavigate} searching={Boolean(query)} />
      </div>
      <UserMenu onNavigate={onNavigate} />
    </div>
  );
}

interface SidebarButtonProps {
  icon: React.ComponentType<{ className?: string }>;
  active?: boolean;
  href?: string;
  onClick?: () => void;
  children: React.ReactNode;
}

function SidebarButton({ icon: Icon, active, href, onClick, children }: SidebarButtonProps) {
  const className = cn(
    "flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors hover:bg-frame-hover",
    active && "bg-frame-active hover:bg-frame-active",
  );
  const content = (
    <>
      <Icon className="size-[18px]" aria-hidden />
      {children}
    </>
  );
  return href ? (
    <Link href={href} className={className} aria-current={active ? "page" : undefined} onClick={onClick}>
      {content}
    </Link>
  ) : (
    <button type="button" className={className} aria-current={active ? "page" : undefined} onClick={onClick}>
      {content}
    </button>
  );
}

function History({ onNavigate, searching }: { onNavigate: () => void; searching: boolean }) {
  const { conversations, refreshConversations } = useApp();
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  if (conversations.failed && !conversations.items.length) {
    return (
      <div className="px-2.5 py-4 text-sm text-frame-muted">
        <p>Your chats could not be loaded.</p>
        <button type="button" onClick={refreshConversations} className="mt-1 font-semibold text-frame-ink underline">
          Try again
        </button>
      </div>
    );
  }
  if (conversations.loading && !conversations.items.length) {
    return (
      <div className="space-y-2 px-2.5 pt-4" aria-label="Loading chats">
        {[70, 90, 55, 80].map((width) => (
          <div key={width} className="h-4 animate-pulse rounded bg-frame-hover" style={{ width: `${width}%` }} />
        ))}
      </div>
    );
  }
  if (!conversations.items.length) {
    return (
      <p className="px-2.5 py-4 text-sm text-frame-muted">
        {searching ? "No chats match your search." : "Your chats will appear here."}
      </p>
    );
  }
  return (
    <>
      {groupByAge(conversations.items).map(([label, items]) => (
        <section key={label} aria-label={label}>
          <h2 className="px-2.5 pb-1 pt-4 text-xs font-medium tracking-normal text-frame-muted">{label}</h2>
          <ul className="space-y-px">
            {items.map((item) => (
              <HistoryItem key={item.id} item={item} onNavigate={onNavigate} onConfirm={setConfirmation} />
            ))}
          </ul>
        </section>
      ))}
      {conversations.hasMore && (
        <Button variant="frame" size="sm" className="mt-3 w-full text-frame-muted" onClick={conversations.loadMore}>
          Show older chats
        </Button>
      )}
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </>
  );
}

interface HistoryItemProps {
  item: ConversationSummary;
  onNavigate: () => void;
  onConfirm: (confirmation: Confirmation) => void;
}

function HistoryItem({ item, onNavigate, onConfirm }: HistoryItemProps) {
  const { patchConversation, refreshConversations, newChat } = useApp();
  const pathname = usePathname();
  const active = pathname === `/chat/${item.id}`;
  const [renaming, setRenaming] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);

  const patch = async (change: { title?: string; pinned?: boolean }) => {
    patchConversation(item.id, change);
    try {
      await api("PATCH", `/api/conversations/${item.id}`, change);
    } catch (error) {
      toast.error(errorText(error));
    }
    refreshConversations();
  };

  const finishRename = () => {
    const title = input.current?.value.trim();
    setRenaming(false);
    if (!cancelled.current && title && title !== item.title) void patch({ title });
  };

  if (renaming) {
    return (
      <li>
        <input
          ref={input}
          defaultValue={item.title}
          autoFocus
          maxLength={120}
          aria-label="Chat title"
          onFocus={(event) => event.target.select()}
          onBlur={finishRename}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) event.currentTarget.blur();
            if (event.key === "Escape") {
              cancelled.current = true;
              event.currentTarget.blur();
            }
          }}
          className="h-9 w-full rounded-lg bg-white px-2.5 text-sm text-[#12151c]"
        />
      </li>
    );
  }

  return (
    <li
      className={cn(
        "group relative flex items-center rounded-lg transition-colors hover:bg-frame-hover",
        active && "bg-frame-active hover:bg-frame-active",
      )}
    >
      <Link
        href={`/chat/${item.id}`}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        title={item.title}
        className="flex h-9 min-w-0 flex-1 items-center rounded-lg pl-2.5 pr-9 text-sm"
      >
        <span className="truncate">{item.title}</span>
      </Link>
      <Menu>
        <MenuTrigger asChild>
          <button
            type="button"
            aria-label={`Options for ${item.title}`}
            className="absolute right-1 rounded-md p-1.5 text-frame-muted opacity-0 hover:text-frame-ink focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100"
          >
            <Ellipsis className="size-4" />
          </button>
        </MenuTrigger>
        {/* Focus must stay with the rename field instead of returning to the menu button. */}
        <MenuContent align="start" onCloseAutoFocus={(event) => event.preventDefault()}>
          <MenuItem
            onSelect={() => {
              cancelled.current = false;
              setRenaming(true);
            }}
          >
            <PenLine /> Rename
          </MenuItem>
          <MenuItem onSelect={() => void patch({ pinned: !item.pinned })}>
            {item.pinned ? <PinOff /> : <Pin />} {item.pinned ? "Unpin" : "Pin"}
          </MenuItem>
          <MenuSeparator />
          <MenuItem
            danger
            onSelect={() =>
              onConfirm({
                title: "Delete this chat?",
                description: `“${item.title}” and its files will be deleted. This cannot be undone.`,
                action: "Delete chat",
                run: async () => {
                  await api("DELETE", `/api/conversations/${item.id}`);
                  patchConversation(item.id, null);
                  refreshConversations();
                  if (active) newChat();
                },
              })
            }
          >
            <Trash2 /> Delete
          </MenuItem>
        </MenuContent>
      </Menu>
    </li>
  );
}

const THEMES: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "Match device", icon: Monitor },
];

function UserMenu({ onNavigate }: { onNavigate: () => void }) {
  const { user } = useApp();
  const router = useRouter();
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "system" as const);
  const go = (href: string) => () => {
    router.push(href);
    onNavigate();
  };

  return (
    <div className="border-t border-frame-line p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <Menu>
        <MenuTrigger asChild>
          <button
            type="button"
            className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left hover:bg-frame-hover data-[state=open]:bg-frame-active"
          >
            <span
              aria-hidden
              className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-sm font-bold text-[#0f3f94]"
            >
              {(user.name.trim()[0] ?? "?").toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold leading-tight">{user.name}</span>
              <span className="block truncate text-xs text-frame-muted">{user.email}</span>
            </span>
            <ChevronsUpDown className="size-4 text-frame-muted" aria-hidden />
          </button>
        </MenuTrigger>
        <MenuContent side="top" align="start" className="w-(--radix-dropdown-menu-trigger-width)">
          <MenuItem onSelect={go("/settings")}>
            <Settings /> Settings
          </MenuItem>
          <MenuItem onSelect={go("/settings/usage")}>
            <Gauge /> Your usage
          </MenuItem>
          {user.isAdmin && (
            <MenuItem onSelect={go("/admin")}>
              <ShieldCheck /> Admin dashboard
            </MenuItem>
          )}
          <MenuSeparator />
          <div role="group" aria-label="Theme" className="flex gap-1 px-1 py-1">
            {THEMES.map(({ value, label, icon: Icon }) => (
              <IconButton
                key={value}
                label={label}
                side="top"
                aria-pressed={theme === value}
                className={cn("h-8 flex-1", theme === value && "bg-accent-tint text-accent")}
                onClick={() => setTheme(value)}
              >
                <Icon />
              </IconButton>
            ))}
          </div>
          <MenuSeparator />
          <MenuItem
            onSelect={async () => {
              const { error } = await authClient.signOut();
              if (error) return void toast.error("Could not sign out. Try again.");
              // A full load clears this account's data from memory.
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination
              window.location.assign("/login");
            }}
          >
            <LogOut /> Sign out
          </MenuItem>
        </MenuContent>
      </Menu>
    </div>
  );
}
