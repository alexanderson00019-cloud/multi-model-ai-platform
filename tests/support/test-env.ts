import "dotenv/config";

export const APP_PORT = 3100;
export const FAKE_PORT = 4110;
export const APP_URL = `http://localhost:${APP_PORT}`;
export const FAKE_URL = `http://127.0.0.1:${FAKE_PORT}`;
export const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://parley:parley@localhost:5432/parley_test";
export const ADMIN = { email: "admin@test.example", password: "test-admin-password" };

/** Everything here is made up. The keys only work with the fake providers. */
export const APP_ENV: Record<string, string> = {
  DATABASE_URL,
  DIRECT_DATABASE_URL: DATABASE_URL,
  BETTER_AUTH_SECRET: "test-only-secret-test-only-secret-123",
  ENCRYPTION_KEY: Buffer.alloc(32, 42).toString("base64"),
  APP_URL,
  ADMIN_EMAIL: ADMIN.email,
  ADMIN_PASSWORD: ADMIN.password,
  OPENAI_API_KEY: "sk-test-platform",
  GEMINI_API_KEY: "gemini-test-platform",
  DEEPSEEK_API_KEY: "sk-test-platform",
  OPENAI_BASE_URL: `${FAKE_URL}/openai/v1`,
  GEMINI_BASE_URL: `${FAKE_URL}/gemini`,
  DEEPSEEK_BASE_URL: `${FAKE_URL}/deepseek`,
  // Made up: the voice tests answer the call themselves.
  ELEVENLABS_GUIDE_AGENT_ID: "agent_test_guide",
  ELEVENLABS_CLINIC_AGENT_ID: "agent_test_clinic",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  // Every test registers its own user from the same address.
  E2E_RELAX_AUTH_LIMITS: "1",
};
