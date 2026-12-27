import { randomUUID } from "node:crypto";
import { expect, test as base, type APIRequestContext, type Page } from "@playwright/test";
import { Client } from "pg";
import { createEventParser } from "@/lib/api";
import type { ChatEvent, ConversationDetail, ModelInfo } from "@/lib/types";
import { ADMIN, APP_URL, DATABASE_URL } from "./test-env";

export const PASSWORD = "correct-horse-battery";

/** A signed-in person talking to the API directly, the way an attacker could. */
export class ApiUser {
  constructor(
    readonly request: APIRequestContext,
    readonly email: string,
    readonly id: string,
  ) {}

  async json<T = Record<string, unknown>>(method: string, url: string, data?: unknown, status = 200): Promise<T> {
    const response = await this.request.fetch(url, { method, data: data as object });
    expect(response.status(), `${method} ${url}: ${await response.text()}`).toBe(status);
    return (await response.json()) as T;
  }

  /** The status and safe message of a request that should fail. */
  async refused(
    method: string,
    url: string,
    data?: unknown,
  ): Promise<{ status: number; code: string; message: string }> {
    const response = await this.request.fetch(url, { method, data: data as object });
    const body = (await response.json()) as { error?: { code: string; message: string } };
    expect(body.error, `${method} ${url} should have been refused`).toBeTruthy();
    return { status: response.status(), ...body.error! };
  }

  async upload(name: string, mimeType: string, buffer: Buffer) {
    return this.request.post("/api/attachments", { multipart: { file: { name, mimeType, buffer } } });
  }

  async events(url: string, data: unknown): Promise<ChatEvent[]> {
    const response = await this.request.post(url, { data: data as object });
    expect(response.status(), await response.text()).toBe(200);
    const events: ChatEvent[] = [];
    createEventParser((event) => events.push(event))(await response.text());
    return events;
  }

  /** Sends a message, waits for the whole reply and returns the stored chat. */
  async chat(
    content: string,
    options: Record<string, unknown> = {},
  ): Promise<ConversationDetail & { events: ChatEvent[] }> {
    const events = await this.events("/api/chat", {
      action: "send",
      content,
      modelId: (await model("GPT-6.2 Sol")).id,
      ...options,
    });
    const start = events.find((event) => event.type === "start");
    if (start?.type !== "start") throw new Error("The reply never started");
    const conversation = await this.json<ConversationDetail>("GET", `/api/conversations/${start.conversationId}`);
    return { ...conversation, events };
  }
}

const context = (playwright: { request: { newContext: (options: object) => Promise<APIRequestContext> } }) =>
  playwright.request.newContext({ baseURL: APP_URL, extraHTTPHeaders: { Origin: APP_URL } });

type Fixtures = {
  /** Registers a new person. */
  newUser: () => Promise<ApiUser>;
  user: ApiUser;
  admin: ApiUser;
  anonymous: APIRequestContext;
  /** A browser page signed in as a new person. Fails the test on any console error. */
  app: Page;
  consoleErrors: string[];
};

export const test = base.extend<Fixtures>({
  newUser: async ({ playwright }, provide) => {
    const contexts: APIRequestContext[] = [];
    await provide(async () => {
      const request = await context(playwright);
      contexts.push(request);
      const email = `user-${randomUUID()}@test.example`;
      const response = await request.post("/api/auth/sign-up/email", {
        data: { name: "Test Person", email, password: PASSWORD },
      });
      expect(response.status(), await response.text()).toBe(200);
      return new ApiUser(request, email, ((await response.json()) as { user: { id: string } }).user.id);
    });
    await Promise.all(contexts.map((request) => request.dispose()));
  },
  user: async ({ newUser }, provide) => provide(await newUser()),
  admin: async ({ playwright }, provide) => {
    const request = await context(playwright);
    const response = await request.post("/api/auth/sign-in/email", { data: ADMIN });
    expect(response.status()).toBe(200);
    await provide(new ApiUser(request, ADMIN.email, ((await response.json()) as { user: { id: string } }).user.id));
    await request.dispose();
  },
  anonymous: async ({ playwright }, provide) => {
    const request = await context(playwright);
    await provide(request);
    await request.dispose();
  },
  consoleErrors: async ({}, provide) => provide([]),
  app: async ({ page, user, consoleErrors }, provide) => {
    page.on("console", (message) => {
      // A refused request is logged by the browser itself; tests that expect one check the page instead.
      if (message.type() === "error" && !message.text().startsWith("Failed to load resource"))
        consoleErrors.push(message.text());
    });
    page.on("pageerror", (error) => consoleErrors.push(error.message));
    await page.context().addCookies((await user.request.storageState()).cookies);
    await provide(page);
    expect(consoleErrors, "The browser console should stay free of errors").toEqual([]);
  },
});

export { expect };

export async function sql<T extends object>(query: string, values: unknown[] = []): Promise<T[]> {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(query, values)).rows as T[];
  } finally {
    await client.end();
  }
}

let models: Pick<ModelInfo, "id" | "name">[] | undefined;

export async function model(name: string): Promise<Pick<ModelInfo, "id" | "name">> {
  models ??= await sql('SELECT id, "displayName" AS name FROM "AiModel"');
  const found = models.find((candidate) => candidate.name === name);
  if (!found) throw new Error(`No model called ${name}`);
  return found;
}

const escapePdf = (text: string) => text.replace(/([\\()])/g, "\\$1");

/** A small but valid PDF with one line of text per page. */
export function makePdf(pages: string[]): Buffer {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...pages.flatMap((text, i) => {
      const stream = text ? `BT /F1 12 Tf 72 720 Td (${escapePdf(text)}) Tj ET` : "";
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
        `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
      ];
    }),
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = body.length;
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body, "latin1");
}

/** A 2×2 red square. */
export const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4z8AARAwQCgAf7gP9i18U1AAAAABJRU5ErkJggg==",
  "base64",
);
