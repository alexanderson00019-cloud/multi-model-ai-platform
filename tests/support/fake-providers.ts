/**
 * TEST ONLY. A local server that speaks the wire protocols of OpenAI
 * (Responses), DeepSeek (Chat Completions) and Gemini (streamGenerateContent),
 * so the real SDKs and adapters can be tested without keys or cost. The app
 * reaches it only when a test sets the *_BASE_URL variables.
 *
 * Words in the prompt choose the behaviour: "#slow", "#hang", "#429", "#500",
 * "#quota", "#filtered", "#cut" (connection drops), "#long" (length limit).
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

export interface RecordedRequest {
  provider: "openai" | "deepseek" | "gemini";
  path: string;
  authorized: boolean;
  body: Record<string, unknown>;
}

const GOOD_KEYS = /^(sk-test|gemini-test)-[a-z0-9-]+$/;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function readBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  const parts: Buffer[] = [];
  for await (const part of request) parts.push(part as Buffer);
  const text = Buffer.concat(parts).toString("utf8");
  return text ? JSON.parse(text) : {};
}

/** The last user text in any of the three request formats. */
function lastPrompt(body: Record<string, unknown>): string {
  const list = (body.input ?? body.messages ?? body.contents ?? []) as Record<string, unknown>[];
  const last = list.at(-1);
  const content = last?.content ?? last?.parts;
  if (typeof content === "string") return content;
  return ((content ?? []) as { text?: string }[]).map((part) => part.text ?? "").join("");
}

function systemText(body: Record<string, unknown>): string {
  if (typeof body.instructions === "string") return body.instructions;
  const instruction = body.systemInstruction as { parts?: { text?: string }[] } | undefined;
  if (instruction) return (instruction.parts ?? []).map((part) => part.text ?? "").join("");
  const first = (body.messages as { role: string; content: string }[] | undefined)?.[0];
  return first?.role === "system" ? first.content : "";
}

function replyFor(body: Record<string, unknown>): string {
  const system = systemText(body);
  const prompt = lastPrompt(body);
  if (system.startsWith("Write a title")) return "Harbour Test Title";
  if (system.startsWith("You condense")) return "SUMMARY: earlier discussion condensed.";
  if (prompt.includes("#code")) {
    return "Here is a function:\n\n```typescript\nexport function add(a: number, b: number): number {\n  return a + b;\n}\n```\n\n| Input | Output |\n| --- | --- |\n| 1, 2 | 3 |\n";
  }
  if (prompt.includes("#unsafe")) {
    return 'Look: <img src=x onerror="window.pwned=1"> <script>window.pwned=1</script> [link](javascript:window.pwned=1) ![pic](https://evil.example/leak.png)';
  }
  const question = prompt.split("\n").at(-1)!.replace(/#\w+/g, "").trim();
  return `**Reply** to: ${question.slice(0, 200)}. This text arrives in several pieces.`;
}

export async function startFakeProviders(port = 0) {
  const requests: RecordedRequest[] = [];

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (url.pathname === "/__requests") {
      if (request.method === "DELETE") requests.length = 0;
      return json(response, 200, requests);
    }
    const provider = url.pathname.startsWith("/openai")
      ? "openai"
      : url.pathname.startsWith("/deepseek")
        ? "deepseek"
        : "gemini";
    const key =
      provider === "gemini"
        ? String(request.headers["x-goog-api-key"] ?? url.searchParams.get("key") ?? "")
        : String(request.headers.authorization ?? "").replace("Bearer ", "");
    // A "revoked" key could still be saved, and is refused from then on.
    const authorized = GOOD_KEYS.test(key) && !(key.includes("revoked") && request.method === "POST");
    const body = request.method === "POST" ? await readBody(request) : {};
    requests.push({ provider, path: url.pathname, authorized, body });

    if (!authorized) {
      return provider === "gemini"
        ? json(response, 400, {
            error: {
              code: 400,
              message: "API key not valid. Please pass a valid API key.",
              status: "INVALID_ARGUMENT",
            },
          })
        : json(response, 401, {
            error: {
              // OpenAI repeats short or unusual keys in full.
              message: `Incorrect API key provided: ${key}. Your key ${key} was rejected.`,
              type: "invalid_request_error",
              code: "invalid_api_key",
            },
          });
    }
    if (request.method === "GET") return listModels(provider, response);

    // Only the newest paragraph counts: a question that failed stays in the history.
    const prompt = lastPrompt(body).split("\n\n").at(-1)!;
    if (prompt.includes("#429"))
      return json(response, 429, { error: { message: "Rate limit reached", code: "rate_limit_exceeded" } });
    if (prompt.includes("#500")) return json(response, 500, { error: { message: "Internal error", code: 500 } });
    if (prompt.includes("#quota")) {
      return json(response, provider === "deepseek" ? 402 : 429, {
        error: {
          message: provider === "deepseek" ? "Insufficient Balance" : "You exceeded your current quota",
          code: "insufficient_quota",
        },
      });
    }

    response.writeHead(200, { "Content-Type": "text/event-stream" });
    if (prompt.includes("#hang")) return; // Never sends anything.

    const text = prompt.includes("#slow")
      ? Array.from({ length: 200 }, (_, i) => `word${i} `).join("")
      : replyFor(body);
    const pieces = text.match(/[\s\S]{1,12}/g) ?? [];
    const wait = prompt.includes("#slow") ? 60 : 3;
    const cutAt = prompt.includes("#cut") ? 2 : Infinity;
    const flavour = { openai: streamOpenAI, deepseek: streamDeepSeek, gemini: streamGemini }[provider];
    await flavour(response, {
      pieces,
      wait,
      cutAt,
      long: prompt.includes("#long"),
      filtered: prompt.includes("#filtered"),
    });
  });

  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  const address = server.address();
  const origin = `http://127.0.0.1:${typeof address === "object" && address ? address.port : port}`;
  return {
    origin,
    requests,
    env: {
      OPENAI_BASE_URL: `${origin}/openai/v1`,
      DEEPSEEK_BASE_URL: `${origin}/deepseek`,
      GEMINI_BASE_URL: `${origin}/gemini`,
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

interface Script {
  pieces: string[];
  wait: number;
  cutAt: number;
  long: boolean;
  filtered: boolean;
}

function json(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(value));
}

function listModels(provider: RecordedRequest["provider"], response: ServerResponse) {
  if (provider === "gemini") {
    return json(response, 200, {
      models: [
        { name: "models/gemini-3.8-flash", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-9-test", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-embedding-2", supportedGenerationMethods: ["embedContent"] },
      ],
    });
  }
  const ids =
    provider === "openai"
      ? ["gpt-6.2-sol", "gpt-9-test", "gpt-image-2", "whisper-1"]
      : ["deepseek-flash", "deepseek-v4-pro"];
  json(response, 200, { object: "list", data: ids.map((id) => ({ id, object: "model" })) });
}

async function streamOpenAI(response: ServerResponse, script: Script) {
  let sequence = 0;
  const send = (type: string, data: object) =>
    response.write(`event: ${type}\ndata: ${JSON.stringify({ type, sequence_number: sequence++, ...data })}\n\n`);
  send("response.created", { response: { id: "resp_1", status: "in_progress", output: [] } });
  if (!script.filtered) {
    for (const [index, piece] of script.pieces.entries()) {
      if (index >= script.cutAt) return void response.destroy();
      send("response.output_text.delta", { item_id: "msg_1", output_index: 0, content_index: 0, delta: piece });
      await sleep(script.wait);
    }
  }
  const reason = script.long ? "max_output_tokens" : script.filtered ? "content_filter" : null;
  send(reason ? "response.incomplete" : "response.completed", {
    response: {
      id: "resp_1",
      status: reason ? "incomplete" : "completed",
      incomplete_details: reason ? { reason } : null,
      output: [],
      usage: {
        input_tokens: 1000,
        input_tokens_details: { cached_tokens: 200 },
        output_tokens: 500,
        output_tokens_details: { reasoning_tokens: 100 },
        total_tokens: 1500,
      },
    },
  });
  response.end();
}

async function streamDeepSeek(response: ServerResponse, script: Script) {
  const send = (choice: object | null, usage: object | null = null) =>
    response.write(
      `data: ${JSON.stringify({ id: "c1", object: "chat.completion.chunk", created: 1, model: "deepseek", choices: choice ? [choice] : [], usage })}\n\n`,
    );
  send({ index: 0, delta: { role: "assistant", reasoning_content: "Considering " }, finish_reason: null });
  send({ index: 0, delta: { reasoning_content: "the question." }, finish_reason: null });
  if (!script.filtered) {
    for (const [index, piece] of script.pieces.entries()) {
      if (index >= script.cutAt) return void response.destroy();
      send({ index: 0, delta: { content: piece }, finish_reason: null });
      await sleep(script.wait);
    }
  }
  send({ index: 0, delta: {}, finish_reason: script.long ? "length" : script.filtered ? "content_filter" : "stop" });
  send(null, {
    prompt_tokens: 1000,
    completion_tokens: 500,
    total_tokens: 1500,
    prompt_cache_hit_tokens: 200,
    prompt_cache_miss_tokens: 800,
    completion_tokens_details: { reasoning_tokens: 100 },
  });
  response.write("data: [DONE]\n\n");
  response.end();
}

async function streamGemini(response: ServerResponse, script: Script) {
  const send = (parts: object[], finishReason?: string, promptFeedback?: object) =>
    response.write(
      `data: ${JSON.stringify({
        candidates: promptFeedback ? undefined : [{ index: 0, content: { role: "model", parts }, finishReason }],
        promptFeedback,
        // Running totals on every chunk, as the real API sends them.
        usageMetadata: {
          promptTokenCount: 1000,
          cachedContentTokenCount: 200,
          candidatesTokenCount: 400,
          thoughtsTokenCount: 100,
          totalTokenCount: 1500,
        },
      })}\r\n\r\n`,
    );
  if (script.filtered) {
    send([], undefined, { blockReason: "SAFETY" });
    return void response.end();
  }
  send([{ text: "Weighing options.", thought: true }]);
  for (const [index, piece] of script.pieces.entries()) {
    if (index >= script.cutAt) return void response.destroy();
    send([{ text: piece }]);
    await sleep(script.wait);
  }
  send([{ text: "" }], script.long ? "MAX_TOKENS" : "STOP");
  response.end();
}

if (process.argv[1]?.endsWith("fake-providers.ts")) {
  void startFakeProviders(Number(process.env.FAKE_PROVIDERS_PORT ?? 4010)).then((fake) =>
    console.log(`Fake providers on ${fake.origin}`),
  );
}
