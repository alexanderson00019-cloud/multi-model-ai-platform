import type { ProviderId } from "./providers";

export interface ModelInfo {
  id: string;
  provider: ProviderId;
  name: string;
  description: string;
  supportsVision: boolean;
  efforts: string[];
  defaultEffort: string | null;
  contextWindow: number;
  inputPrice: number;
  outputPrice: number;
  keySource: "platform" | "own";
}

export interface AttachmentInfo {
  id: string;
  kind: "image" | "document";
  filename: string;
  mimeType: string;
  size: number;
  pageCount: number | null;
  textLength: number;
}

export type MessageStatus = "complete" | "streaming" | "stopped" | "failed";

export interface MessageInfo {
  id: string;
  parentId: string | null;
  role: "user" | "assistant";
  content: string;
  reasoning: string;
  status: MessageStatus;
  error: string | null;
  notice: string | null;
  provider: ProviderId | null;
  modelName: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  latencyMs: number | null;
  createdAt: string;
  attachments: AttachmentInfo[];
}

export interface ConversationSummary {
  id: string;
  title: string;
  pinned: boolean;
  assistant: string;
  updatedAt: string;
}

export interface ConversationDetail extends ConversationSummary {
  modelId: string | null;
  effort: string | null;
  assistantOptions: Record<string, string>;
  systemPrompt: string;
  activeLeafId: string | null;
  contextStartId: string | null;
  /** Estimated size of the current context, and the most that will be sent. */
  context: { used: number; budget: number };
  messages: MessageInfo[];
}

export interface GenerationStats {
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
}

/** Server-sent events from /api/chat and /api/compare/[id]/run. */
export type ChatEvent =
  | {
      type: "start";
      conversationId: string;
      title: string;
      userMessage: MessageInfo | null;
      assistantMessage: MessageInfo;
    }
  | { type: "text"; text: string }
  | { type: "reasoning"; text: string }
  | { type: "notice"; text: string }
  | { type: "done"; status: MessageStatus; stats: GenerationStats; context?: { used: number; budget: number } }
  | { type: "error"; code: string; message: string }
  | { type: "title"; title: string };

export interface ComparisonEntryInfo {
  id: string;
  modelId: string | null;
  provider: ProviderId;
  modelName: string;
  content: string;
  reasoning: string;
  status: MessageStatus | "idle";
  error: string | null;
  notice: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  latencyMs: number | null;
}

export interface ComparisonDetail {
  id: string;
  prompt: string;
  systemPrompt: string;
  createdAt: string;
  attachments: AttachmentInfo[];
  entries: ComparisonEntryInfo[];
}

export interface ComparisonSummary {
  id: string;
  prompt: string;
  createdAt: string;
  entries: { provider: ProviderId; modelName: string }[];
}
