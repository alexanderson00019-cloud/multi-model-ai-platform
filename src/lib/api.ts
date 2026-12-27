import type { ChatEvent } from "./types";

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
  const fallback =
    response.status === 413
      ? "That is too large to send."
      : `The server did not respond properly (${response.status}). Try again.`;
  return new ApiError(body?.error?.code ?? "unknown", response.status, body?.error?.message ?? fallback);
}

const offline = () => new ApiError("offline", 0, "Could not reach the server. Check your connection and try again.");

export async function api<T = unknown>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  url: string,
  body?: unknown,
): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw offline();
  });
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as T;
}

export const getJson = <T>(url: string) => api<T>("GET", url);

export async function uploadFile<T>(file: File): Promise<T> {
  const form = new FormData();
  form.append("file", file);
  const response = await fetch("/api/attachments", { method: "POST", body: form }).catch(() => {
    throw offline();
  });
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as T;
}

/** Splits a text/event-stream into messages, wherever the network cuts it. */
export function createEventParser(onEvent: (event: ChatEvent) => void) {
  let buffer = "";
  return (text: string) => {
    buffer += text;
    let end: number;
    while ((end = buffer.indexOf("\n\n")) !== -1) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const data = block
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");
      if (data) onEvent(JSON.parse(data) as ChatEvent);
    }
  };
}

/** Resolves when the stream ends. Throws only if it never started. */
export async function streamEvents(url: string, body: unknown, onEvent: (event: ChatEvent) => void): Promise<void> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {
    throw offline();
  });
  if (!response.ok || !response.body) throw await toApiError(response);

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const parse = createEventParser(onEvent);
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      parse(value);
    }
  } catch {
    // The connection dropped. The server finishes and saves the reply on its
    // own, and the caller picks it up by polling.
  }
}

export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Try again.";
