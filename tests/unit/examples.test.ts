import { describe, expect, it } from "vitest";
import { DEMO_MAX_MESSAGE, exampleInstructions, EXAMPLES, findExample } from "@/lib/examples";

describe("example chatbots", () => {
  it("have unique addresses and complete content", () => {
    expect(new Set(EXAMPLES.map((example) => example.slug)).size).toBe(EXAMPLES.length);
    for (const example of EXAMPLES) {
      expect(example.slug).toMatch(/^[a-z-]+$/);
      expect(example.starters.length).toBeGreaterThan(1);
      for (const starter of example.starters) expect(starter.length).toBeLessThanOrEqual(DEMO_MAX_MESSAGE);
      expect(example.sample.at(0)?.role).toBe("user");
      expect(example.sample.at(-1)?.role).toBe("assistant");
    }
  });

  it("put every fact and rule on the page into the instructions", () => {
    for (const example of EXAMPLES) {
      const instructions = exampleInstructions(example);
      for (const line of [...example.facts, ...example.rules]) expect(instructions).toContain(line);
      // The app accepts instructions of up to 20,000 characters.
      expect(instructions.length).toBeLessThan(20_000);
    }
  });

  it("ignores unknown addresses", () => {
    expect(findExample("nothing")).toBeUndefined();
    expect(findExample(null)).toBeUndefined();
  });
});
