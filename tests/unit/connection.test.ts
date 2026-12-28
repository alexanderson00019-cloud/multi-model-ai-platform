import { afterEach, expect, it, vi } from "vitest";
import { directDatabaseUrl } from "../../prisma/connection";

afterEach(() => vi.unstubAllEnvs());

it("prefers a direct connection for migrations, under either name", () => {
  vi.stubEnv("DIRECT_DATABASE_URL", "");
  vi.stubEnv("DATABASE_URL_UNPOOLED", "");
  vi.stubEnv("DATABASE_URL", "pooled");
  expect(directDatabaseUrl()).toBe("pooled");
  vi.stubEnv("DATABASE_URL_UNPOOLED", "neon-direct");
  expect(directDatabaseUrl()).toBe("neon-direct");
  vi.stubEnv("DIRECT_DATABASE_URL", "own-direct");
  expect(directDatabaseUrl()).toBe("own-direct");
});
