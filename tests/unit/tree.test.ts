import { describe, expect, it } from "vitest";
import { newestLeafUnder, pathTo, siblingsOf } from "@/lib/tree";

const node = (id: string, parentId: string | null, minute: number) => ({
  id,
  parentId,
  createdAt: new Date(2026, 0, 1, 0, minute),
});

// q1 ─ a1 ─ q2 ─ a2
//    └ a1b (a retry) ─ q3
const messages = [
  node("q1", null, 0),
  node("a1", "q1", 1),
  node("q2", "a1", 2),
  node("a2", "q2", 3),
  node("a1b", "q1", 4),
  node("q3", "a1b", 5),
];

describe("message tree", () => {
  it("returns one branch from first to last", () => {
    expect(pathTo(messages, "a2").map((m) => m.id)).toEqual(["q1", "a1", "q2", "a2"]);
    expect(pathTo(messages, "q3").map((m) => m.id)).toEqual(["q1", "a1b", "q3"]);
  });

  it("copes with missing and circular links", () => {
    expect(pathTo(messages, null)).toEqual([]);
    expect(pathTo(messages, "gone")).toEqual([]);
    const loop = [node("a", "b", 0), node("b", "a", 1)];
    expect(pathTo(loop, "a")).toHaveLength(2);
    expect(newestLeafUnder(loop, "a")).toBeTypeOf("string");
  });

  it("orders versions by age and follows the newest one", () => {
    expect(siblingsOf(messages, messages[1]).map((m) => m.id)).toEqual(["a1", "a1b"]);
    expect(newestLeafUnder(messages, "q1")).toBe("q3");
    expect(newestLeafUnder(messages, "a1")).toBe("a2");
  });
});
