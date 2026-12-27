"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import useSWRInfinite from "swr/infinite";
import { getJson } from "@/lib/api";
import type { ConversationSummary, ModelInfo } from "@/lib/types";

export interface AppUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  isAdmin: boolean;
}

export interface AppSettings {
  defaultModelId: string | null;
  enterToSend: boolean;
  maxUploadMb: number;
  maxFilesPerMessage: number;
  announcement: string;
}

interface ConversationPage {
  items: ConversationSummary[];
  nextCursor: string | null;
}

interface AppContextValue {
  user: AppUser;
  models: ModelInfo[];
  settings: AppSettings;
  /** Changes with every "New chat", so an open draft page starts afresh. */
  draftKey: number;
  newChat: (query?: string) => void;
  refreshConversations: () => void;
  patchConversation: (id: string, patch: Partial<ConversationSummary> | null) => void;
  conversations: {
    items: ConversationSummary[];
    loading: boolean;
    failed: boolean;
    hasMore: boolean;
    loadMore: () => void;
    search: string;
    setSearch: (search: string) => void;
  };
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}

interface AppProviderProps {
  user: AppUser;
  models: ModelInfo[];
  settings: AppSettings;
  children: React.ReactNode;
}

export function AppProvider({ user, models, settings, children }: AppProviderProps) {
  const router = useRouter();
  const [draftKey, setDraftKey] = useState(0);
  const [search, setSearch] = useState("");

  const { data, error, isLoading, size, setSize, mutate } = useSWRInfinite<ConversationPage>(
    (index: number, previous: ConversationPage | null) => {
      if (previous && !previous.nextCursor) return null;
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (index > 0 && previous?.nextCursor) params.set("cursor", previous.nextCursor);
      return `/api/conversations?${params}`;
    },
    getJson<ConversationPage>,
    { keepPreviousData: true, revalidateFirstPage: true },
  );

  const newChat = useCallback(
    (query = "") => {
      setDraftKey((key) => key + 1);
      router.push(`/chat${query}`);
    },
    [router],
  );

  const refreshConversations = useCallback(() => void mutate(), [mutate]);

  /**
   * Changes the list on screen at once. Follow it with refreshConversations when
   * the server has the change: this drops any refresh that is still under way.
   */
  const patchConversation = useCallback(
    (id: string, patch: Partial<ConversationSummary> | null) =>
      void mutate(
        (pages) =>
          pages?.map((page) => ({
            ...page,
            items: patch
              ? page.items.map((item) => (item.id === id ? { ...item, ...patch } : item))
              : page.items.filter((item) => item.id !== id),
          })),
        { revalidate: false },
      ),
    [mutate],
  );

  const items = useMemo(() => {
    const seen = new Map<string, ConversationSummary>();
    for (const page of data ?? []) for (const item of page.items) seen.set(item.id, item);
    return [...seen.values()];
  }, [data]);

  const value: AppContextValue = {
    user,
    models,
    settings,
    draftKey,
    newChat,
    refreshConversations,
    patchConversation,
    conversations: {
      items,
      loading: isLoading,
      failed: Boolean(error),
      hasMore: Boolean(data?.at(-1)?.nextCursor),
      loadMore: () => void setSize(size + 1),
      search,
      setSearch,
    },
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
