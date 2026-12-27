import { beforeAll, describe, expect, it } from "vitest";
import { inspectFile, extractDocument, safeFilename } from "@/server/files";
import { decryptSecret, encryptSecret } from "@/server/crypto";
import { looksLikeKey } from "@/server/keys";
import { redact } from "@/server/redact";

describe("stored API keys", () => {
  beforeAll(() => {
    process.env.DATABASE_URL = "postgresql://unused";
    process.env.BETTER_AUTH_SECRET = "unit-test-secret-of-sufficient-length";
    process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  });

  it("round-trips, and never encrypts the same way twice", () => {
    const first = encryptSecret("sk-secret", "user-1:openai");
    expect(first).not.toContain("sk-secret");
    expect(first).not.toBe(encryptSecret("sk-secret", "user-1:openai"));
    expect(decryptSecret(first, "user-1:openai")).toBe("sk-secret");
  });

  it("refuses a value moved to another user or changed by a byte", () => {
    const value = encryptSecret("sk-secret", "user-1:openai");
    expect(() => decryptSecret(value, "user-2:openai")).toThrow();
    const parts = value.split(".");
    parts[3] = `${parts[3][0] === "A" ? "B" : "A"}${parts[3].slice(1)}`;
    expect(() => decryptSecret(parts.join("."), "user-1:openai")).toThrow();
    expect(() => decryptSecret("nonsense", "user-1:openai")).toThrow();
  });
});

describe("key check", () => {
  it.each([
    // Put together here, so that no text in this file has the shape of a real key.
    ["openai", `sk-proj-${"Ab1".repeat(8)}`, true],
    ["openai", "My*secret@password1", false],
    ["deepseek", `sk-${"0a".repeat(16)}`, true],
    ["deepseek", "my-long-deepseek-password", false],
    ["gemini", `AIza${"x".repeat(35)}`, true],
    ["gemini", "Another*password@2026", false],
  ] as const)("%s: %s", (provider, value, expected) => {
    expect(looksLikeKey(provider, value)).toBe(expected);
  });
});

describe("redact", () => {
  it.each([
    ["Incorrect API key provided: sk-proj-abc***xyz9", "sk-proj"],
    ["Incorrect API key provided: My*pass@word1. You can find", "My*pass@word1"],
    ["Authentication Fails, Your api key: ****123@ is invalid", "123@"],
    ["key AIzaSyA1234567890abcdef failed", "AIza"],
    ["GET /v1?key=supersecret&x=1", "supersecret"],
    ["Authorization: Bearer abcdef1234567890", "abcdef1234567890"],
    ["postgresql://admin:hunter22@db.example.com/app", "hunter22"],
    ["user mira@example.com not found", "mira@example.com"],
  ])("hides secrets in %j", (text, secret) => {
    expect(redact(text)).not.toContain(secret);
  });

  it("hides the key that was used, whatever it looks like", () => {
    expect(redact("no such account: open sesame", "open sesame")).toBe("no such account: [key]");
  });

  it("shortens long messages", () => {
    expect(redact("x".repeat(2_000)).length).toBeLessThanOrEqual(501);
  });
});

describe("uploads", () => {
  const bytes = (...values: number[]) => new Uint8Array(values);
  const text = (value: string) => new TextEncoder().encode(value);
  const png = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);

  it("goes by the bytes, not the name", () => {
    expect(inspectFile(png, "holiday.txt")).toEqual({ kind: "image", mimeType: "image/png" });
    expect(inspectFile(text("%PDF-1.7"), "x")).toMatchObject({ mimeType: "application/pdf" });
    expect(inspectFile(text("<script>alert(1)</script>"), "page.html")).toMatchObject({ mimeType: "text/plain" });
  });

  it.each([
    ["program.exe", bytes(0x4d, 0x5a, 0x90, 0x00)],
    ["program.txt", bytes(0x4d, 0x5a, 0x90, 0x00)],
    ["drawing.svg", text("<svg onload='alert(1)'/>")],
    ["latin1.txt", bytes(0xe9, 0x74, 0xe9)],
    ["fake.png", text("not an image")],
  ])("refuses %s", (name, content) => {
    expect(() => inspectFile(content, name)).toThrow(/not a supported file/);
  });

  it("cleans file names", () => {
    expect(safeFilename("../../etc/passwd")).toBe("passwd");
    expect(safeFilename("C:\\temp\\a\u202Egnp.exe")).toBe("agnp.exe");
    expect(safeFilename("...")).toBe("file");
    expect(safeFilename(`${"a".repeat(300)}.pdf`)).toMatch(/^a+\.pdf$/);
  });

  it("explains damaged and empty files", async () => {
    await expect(extractDocument(text("%PDF-1.7 broken"), "application/pdf")).rejects.toThrow(/damaged/);
    await expect(extractDocument(text("   \n"), "text/plain")).rejects.toThrow(/empty/);
  });
});
