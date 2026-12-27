import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { classifyError, toProviderError } from "@/server/ai/errors";
import { deepseekAdapter } from "@/server/ai/providers/deepseek";
import { geminiAdapter } from "@/server/ai/providers/gemini";
import { openaiAdapter } from "@/server/ai/providers/openai";
import type { GenerateRequest, ProviderAdapter, StreamEvent } from "@/server/ai/types";
import { startFakeProviders } from "../support/fake-providers";

let fake: Awaited<ReturnType<typeof startFakeProviders>>;

beforeAll(async () => {
  fake = await startFakeProviders();
  Object.assign(process.env, fake.env);
});
afterAll(() => fake.close());
beforeEach(() => {
  fake.requests.length = 0;
});

const adapters: [ProviderAdapter, string][] = [
  [openaiAdapter, "sk-test-openai"],
  [geminiAdapter, "gemini-test-key"],
  [deepseekAdapter, "sk-test-deepseek"],
];

function request(apiKey: string, text: string, extra: Partial<GenerateRequest> = {}): GenerateRequest {
  return {
    apiKey,
    model: "test-model",
    system: "Be brief.",
    turns: [
      { role: "user", text: "First question" },
      { role: "assistant", text: "First answer" },
      { role: "user", text },
    ],
    maxOutputTokens: 1234,
    effort: null,
    temperature: null,
    timeoutMs: 5_000,
    maxRetries: 0,
    signal: new AbortController().signal,
    ...extra,
  };
}

async function collect(stream: AsyncIterable<StreamEvent>) {
  const events: StreamEvent[] = [];
  for await (const event of stream) events.push(event);
  const join = (type: "text" | "reasoning") => events.map((e) => (e.type === type ? e.text : "")).join("");
  return {
    events,
    text: join("text"),
    reasoning: join("reasoning"),
    usage: events.filter((e) => e.type === "usage"),
    finish: events.find((e) => e.type === "finish"),
  };
}

describe.each(adapters)("$id adapter", (adapter, key) => {
  it("streams text in pieces and reports usage once", async () => {
    const result = await collect(adapter.stream(request(key, "Hello there")));
    expect(result.text).toBe("**Reply** to: Hello there. This text arrives in several pieces.");
    expect(result.events.filter((e) => e.type === "text").length).toBeGreaterThan(3);
    expect(result.usage).toEqual([
      { type: "usage", usage: { inputTokens: 1000, cachedTokens: 200, outputTokens: 500, reasoningTokens: 100 } },
    ]);
  });

  it("sends the whole conversation, the system prompt and the output cap", async () => {
    await collect(adapter.stream(request(key, "Hello")));
    const sent = JSON.stringify(fake.requests.at(-1)!.body);
    for (const part of ["Be brief.", "First question", "First answer", "Hello", "1234"]) expect(sent).toContain(part);
    expect(sent).not.toContain("temperature");
  });

  it("sends images inline", async () => {
    const turns = [
      { role: "user" as const, text: "What is this?", images: [{ mimeType: "image/png", base64: "QUJD" }] },
    ];
    await collect(adapter.stream(request(key, "", { turns })));
    const sent = JSON.stringify(fake.requests.at(-1)!.body);
    expect(sent).toContain("QUJD");
    expect(sent).toContain("image/png");
  });

  it("reports when the length limit was reached", async () => {
    const result = await collect(adapter.stream(request(key, "#long")));
    expect(result.finish).toEqual({ type: "finish", reason: "length" });
  });

  it("reports when the provider filtered the reply", async () => {
    const result = await collect(adapter.stream(request(key, "#filtered")));
    expect(result.finish).toEqual({ type: "finish", reason: "filtered" });
  });

  it.each([
    ["#429", "provider_rate_limit"],
    ["#500", "provider_overloaded"],
    ["#quota", "provider_quota"],
  ])("turns %s into %s", async (prompt, code) => {
    const error = await collect(adapter.stream(request(key, prompt))).then(
      () => null,
      (e: unknown) => e,
    );
    expect(classifyError(error).code).toBe(code);
  });

  it("recognises a rejected key and keeps it out of the user's message", async () => {
    const error = await collect(adapter.stream(request("bad-key-1234567890", "Hi"))).then(
      () => null,
      (e: unknown) => e,
    );
    const failure = toProviderError(adapter.id, error, true);
    expect(failure.code).toBe("provider_auth");
    expect(failure.message).not.toContain("bad-key");
  });

  it("fails when the connection drops halfway", async () => {
    const error = await collect(adapter.stream(request(key, "#cut"))).then(
      () => null,
      (e: unknown) => e,
    );
    expect(error).not.toBeNull();
    expect(["provider_network", "provider_unknown"]).toContain(classifyError(error).code);
  });

  it("stops promptly when aborted", async () => {
    const controller = new AbortController();
    const started = Date.now();
    let pieces = 0;
    try {
      for await (const event of adapter.stream(request(key, "#slow", { signal: controller.signal }))) {
        if (event.type === "text" && ++pieces === 3) controller.abort();
      }
    } catch {
      // SDKs may throw or simply end; both are fine.
    }
    expect(pieces).toBeLessThan(10);
    expect(Date.now() - started).toBeLessThan(3_000);
  });

  it("lists chat models only", async () => {
    const models = await adapter.listModels(key, AbortSignal.timeout(5_000));
    expect(models.length).toBeGreaterThan(1);
    expect(models.join()).not.toMatch(/image|whisper|embedding/);
  });
});

describe("thinking levels", () => {
  it("maps to each provider's own parameter", async () => {
    await collect(openaiAdapter.stream(request("sk-test-openai", "Hi", { effort: "low" })));
    expect(fake.requests.at(-1)!.body).toMatchObject({ reasoning: { effort: "low" }, store: false });

    await collect(deepseekAdapter.stream(request("sk-test-deepseek", "Hi", { effort: "none" })));
    expect(fake.requests.at(-1)!.body).toMatchObject({ thinking: { type: "disabled" } });
    expect(fake.requests.at(-1)!.body).not.toHaveProperty("reasoning_effort");

    await collect(deepseekAdapter.stream(request("sk-test-deepseek", "Hi", { effort: "high" })));
    expect(fake.requests.at(-1)!.body).toMatchObject({ thinking: { type: "enabled" }, reasoning_effort: "high" });

    await collect(geminiAdapter.stream(request("gemini-test-key", "Hi", { effort: "medium" })));
    expect(fake.requests.at(-1)!.body).toMatchObject({
      generationConfig: { thinkingConfig: { thinkingLevel: "MEDIUM" } },
    });
  });

  it("shows reasoning from DeepSeek and Gemini separately from the answer", async () => {
    const deepseek = await collect(deepseekAdapter.stream(request("sk-test-deepseek", "Hi")));
    expect(deepseek.reasoning).toBe("Considering the question.");
    const gemini = await collect(geminiAdapter.stream(request("gemini-test-key", "Hi")));
    expect(gemini.reasoning).toBe("Weighing options.");
    expect(gemini.text).not.toContain("Weighing");
  });
});
