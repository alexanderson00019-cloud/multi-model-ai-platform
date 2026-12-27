import { describe, expect, it } from "vitest";
import { buildContext, type ContextMessage } from "@/server/ai/context";
import { costOf } from "@/server/ai/cost";
import { estimateTokens, IMAGE_TOKENS } from "@/server/ai/tokens";

const message = (id: number, content: string, images = 0): ContextMessage => ({
  id: String(id),
  role: id % 2 ? "assistant" : "user",
  content,
  images: Array.from({ length: images }, () => ({ mimeType: "image/png", base64: "" })),
});

describe("buildContext", () => {
  it("keeps everything that fits", () => {
    const built = buildContext([message(0, "Hi"), message(1, "Hello"), message(2, "More")], 1_000);
    expect(built.dropped).toEqual([]);
    expect(built.turns.map((turn) => turn.role)).toEqual(["user", "assistant", "user"]);
  });

  it("drops the oldest first, down to 70% of the budget, and starts with the user", () => {
    const long = Array.from({ length: 21 }, (_, i) => message(i, "x".repeat(400)));
    const built = buildContext(long, 1_000);
    expect(built.estimatedTokens).toBeLessThanOrEqual(700);
    expect(built.turns[0].role).toBe("user");
    expect(built.turns.at(-1)!.text).toBe(long.at(-1)!.content);
    expect(built.dropped.length + built.turns.length).toBe(21);
  });

  it("never drops the newest message, even when it alone is too long", () => {
    const built = buildContext([message(0, "old"), message(1, "old"), message(2, "y".repeat(10_000))], 100);
    expect(built.turns).toHaveLength(1);
    expect(built.turns[0].text).toHaveLength(10_000);
  });

  it("merges two user turns left by a failed reply", () => {
    const failed = { ...message(1, ""), role: "assistant" as const };
    const built = buildContext([message(0, "First"), failed, message(2, "Second")], 1_000);
    expect(built.turns).toHaveLength(1);
    expect(built.turns[0].text).toBe("First\n\nSecond");
  });

  it("counts images", () => {
    expect(buildContext([message(0, "", 2)], 100_000).estimatedTokens).toBeGreaterThan(2 * IMAGE_TOKENS);
  });
});

describe("estimates", () => {
  it("counts Latin and dense scripts differently", () => {
    expect(estimateTokens("")).toBe(0);
    expect(estimateTokens("a".repeat(400))).toBe(100);
    expect(estimateTokens("漢".repeat(100))).toBe(90);
  });

  it("charges cached input at its own price", () => {
    const usage = { inputTokens: 1_000_000, cachedTokens: 400_000, outputTokens: 100_000, reasoningTokens: 50_000 };
    // 0.6 × $2 + 0.4 × $0.2 + 0.1 × $10
    expect(costOf(usage, { inputPrice: "2", cachedInputPrice: "0.2", outputPrice: "10" })).toBeCloseTo(2.28, 10);
  });
});
