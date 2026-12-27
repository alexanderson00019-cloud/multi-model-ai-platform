import type { ChatTurn, TurnImage } from "./types";
import { estimateTokens, IMAGE_TOKENS } from "./tokens";

export interface ContextMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  images: TurnImage[];
}

export interface BuiltContext {
  turns: ChatTurn[];
  /** Messages that did not fit, oldest first. */
  dropped: ContextMessage[];
  estimatedTokens: number;
}

const PER_MESSAGE_OVERHEAD = 6;
/** Once over budget, trim below it so the next few turns do not trim again. */
const TRIM_TARGET = 0.7;

const sizeOf = (message: ContextMessage) =>
  estimateTokens(message.content) + message.images.length * IMAGE_TOKENS + PER_MESSAGE_OVERHEAD;

/**
 * Chooses which messages the model sees. The newest message always stays, the
 * oldest go first, and the result starts with a user turn because Gemini
 * requires it.
 */
export function buildContext(messages: ContextMessage[], budget: number): BuiltContext {
  const usable = messages.filter((message) => message.content.trim() || message.images.length);
  const sizes = usable.map(sizeOf);
  const total = sizes.reduce((sum, size) => sum + size, 0);

  let start = 0;
  let used = total;
  if (total > budget) {
    const target = budget * TRIM_TARGET;
    while (start < usable.length - 1 && used > target) used -= sizes[start++];
  }
  while (start < usable.length - 1 && usable[start].role !== "user") used -= sizes[start++];

  return {
    turns: mergeRoles(usable.slice(start)),
    dropped: usable.slice(0, start),
    estimatedTokens: used,
  };
}

/** Failed replies leave two user turns in a row; providers expect alternation. */
function mergeRoles(messages: ContextMessage[]): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const message of messages) {
    const last = turns.at(-1);
    if (last && last.role === message.role) {
      last.text = `${last.text}\n\n${message.content}`;
      last.images = [...(last.images ?? []), ...message.images];
    } else {
      turns.push({ role: message.role, text: message.content, images: [...message.images] });
    }
  }
  return turns;
}
