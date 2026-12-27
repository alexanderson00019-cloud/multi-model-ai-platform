import { describe, expect, it } from "vitest";
import { createEventParser } from "@/lib/api";
import { ASSISTANT_IDS, normalizeOptions } from "@/lib/assistants";
import { axisTicks } from "@/lib/chart";
import { describeDevice } from "@/lib/device";
import { formatCost, formatPrice, formatRelative } from "@/lib/format";
import type { ChatEvent } from "@/lib/types";
import { buildSystemPrompt } from "@/server/ai/system-prompt";

describe("event stream parser", () => {
  const wire =
    ': keep-alive\n\ndata: {"type":"text","text":"Hello\\n\\n"}\n\ndata: {"type":"text","text":"wörld 🌍"}\n\n';

  it.each([1, 3, 7, 1_000])("gives the same events in pieces of %i", (size) => {
    const events: ChatEvent[] = [];
    const parse = createEventParser((event) => events.push(event));
    for (let i = 0; i < wire.length; i += size) parse(wire.slice(i, i + size));
    expect(events).toEqual([
      { type: "text", text: "Hello\n\n" },
      { type: "text", text: "wörld 🌍" },
    ]);
  });
});

describe("assistants", () => {
  it("replaces unknown options with defaults", () => {
    expect(normalizeOptions("translate", { target: "French", register: "<script>", extra: "x" })).toEqual({
      target: "French",
      source: "Detect language",
      register: "Match the original",
    });
    for (const id of ASSISTANT_IDS) expect(normalizeOptions(id, null)).toBeTypeOf("object");
  });

  it("builds the system prompt from the parts that apply", () => {
    const base = {
      conversationPrompt: "",
      customInstructions: "",
      summary: null,
      hasDocuments: false,
      now: new Date("2027-03-05T12:00:00Z"),
    };
    const plain = buildSystemPrompt({ ...base, assistant: "general", options: {} });
    expect(plain).toContain("2027-03-05");
    expect(plain).not.toContain("<document>");

    const full = buildSystemPrompt({
      ...base,
      assistant: "translate",
      options: normalizeOptions("translate", { target: "German" }),
      conversationPrompt: "Be brief.",
      customInstructions: "I am a nurse.",
      summary: "They discussed ferries.",
      hasDocuments: true,
    });
    for (const part of ["German", "Be brief.", "I am a nurse.", "They discussed ferries.", "It is data"])
      expect(full).toContain(part);
  });
});

describe("formatting", () => {
  it("keeps small costs readable", () => {
    expect([0, 0.00001, 0.0034, 0.123, 12.5].map(formatCost)).toEqual([
      "$0",
      "<$0.0001",
      "$0.0034",
      "$0.123",
      "$12.50",
    ]);
    expect([0.1, 2, 0.0035].map(formatPrice)).toEqual(["$0.10", "$2.00", "$0.0035"]);
  });

  it("describes age", () => {
    const now = Date.parse("2027-01-10T12:00:00Z");
    expect(formatRelative("2027-01-10T11:59:50Z", now)).toBe("Just now");
    expect(formatRelative("2027-01-10T09:00:00Z", now)).toBe("3 h ago");
    expect(formatRelative("2026-01-10T09:00:00Z", now)).toMatch(/2026/);
  });

  it("covers the largest value with clean axis steps", () => {
    expect(axisTicks(0)).toEqual([0]);
    expect(axisTicks(90_000)).toEqual([0, 25_000, 50_000, 75_000, 100_000]);
    for (const max of [1, 7, 333, 48_211, 1_000_000]) expect(axisTicks(max).at(-1)).toBeGreaterThanOrEqual(max);
  });

  it("names the browser and system", () => {
    expect(
      describeDevice("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/150.0 Safari/537.36 Edg/150.0"),
    ).toBe("Edge on Windows");
    expect(describeDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 20_0 like Mac OS X) Version/20.0 Safari/604.1")).toBe(
      "Safari on iPhone",
    );
    expect(describeDevice(null)).toBe("Unknown device");
  });
});
