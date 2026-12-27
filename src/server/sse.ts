import "server-only";
import type { ChatEvent } from "@/lib/types";

const KEEP_ALIVE_MS = 15_000;

/** A server-sent event stream. Sending after the browser has left is harmless. */
export function createEventStream() {
  const encoder = new TextEncoder();
  let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  let timer: NodeJS.Timeout | undefined;

  const end = () => {
    clearInterval(timer);
    controller = null;
  };
  const write = (text: string) => {
    try {
      controller?.enqueue(encoder.encode(text));
    } catch {
      end();
    }
  };

  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
      timer = setInterval(() => write(": keep-alive\n\n"), KEEP_ALIVE_MS);
    },
    cancel: end,
  });

  return {
    send: (event: ChatEvent) => write(`data: ${JSON.stringify(event)}\n\n`),
    close() {
      const open = controller;
      end();
      try {
        open?.close();
      } catch {
        // Already closed by the browser.
      }
    },
    response: () =>
      new Response(body, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          "X-Accel-Buffering": "no",
        },
      }),
  };
}
