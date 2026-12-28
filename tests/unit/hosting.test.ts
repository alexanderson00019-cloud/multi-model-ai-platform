import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appUrl, clientAddressHeaders, isHosted } from "@/server/env";

afterEach(() => vi.unstubAllEnvs());

describe("where the site is running", () => {
  it("uses the address the host gives it, unless one is configured", () => {
    for (const name of ["APP_URL", "VERCEL_ENV", "VERCEL_PROJECT_PRODUCTION_URL"]) vi.stubEnv(name, "");
    expect(appUrl()).toBe("http://localhost:3000");
    vi.stubEnv("RENDER_EXTERNAL_URL", "https://parley-x1y2.onrender.com");
    expect(appUrl()).toBe("https://parley-x1y2.onrender.com");
    vi.stubEnv("APP_URL", "https://chat.example.com/");
    expect(appUrl()).toBe("https://chat.example.com");
  });

  it("trusts only the address header that visitors cannot forge", () => {
    vi.stubEnv("RENDER", "");
    vi.stubEnv("VERCEL", "");
    expect(isHosted()).toBe(false);
    expect(clientAddressHeaders()).toEqual(["x-forwarded-for"]);
    vi.stubEnv("RENDER", "true");
    expect(isHosted()).toBe(true);
    expect(clientAddressHeaders()).toEqual(["cf-connecting-ip"]);
  });

  it("asks for nothing on Render that would hold a secret in the repository", () => {
    const blueprint = readFileSync("render.yaml", "utf8");
    for (const name of ["BETTER_AUTH_SECRET", "ENCRYPTION_KEY"])
      expect(blueprint).toMatch(new RegExp(`key: ${name}\\n\\s+generateValue: true`));
    for (const name of ["ADMIN_EMAIL", "ADMIN_PASSWORD"])
      expect(blueprint).toMatch(new RegExp(`key: ${name}\\n\\s+sync: false`));
  });
});
