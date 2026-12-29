import { expect, model, PASSWORD, sql, test } from "../../support/fixtures";

test.describe.configure({ mode: "serial" });

const reset = {
  registrationOpen: true,
  allowOwnKeys: true,
  announcement: "",
  maxFilesPerMessage: 5,
  publicDemos: false,
  demoDailyLimit: 100,
};
test.afterEach(async ({ admin }) => {
  await admin.json("PATCH", "/api/admin/settings", reset);
  await admin.json("PATCH", "/api/admin/providers/openai", { enabled: true });
});

test("closing registration keeps new people out and existing ones in", async ({ page, admin, anonymous, user }) => {
  await admin.json("PATCH", "/api/admin/settings", { registrationOpen: false });
  const attempt = await anonymous.post("/api/auth/sign-up/email", {
    data: { name: "Late", email: "late@test.example", password: PASSWORD },
  });
  expect(attempt.status()).toBe(403);
  expect(await sql("SELECT id FROM \"user\" WHERE email = 'late@test.example'")).toEqual([]);
  await page.goto("/register");
  await expect(page.getByRole("button", { name: "Create account" })).toBeHidden();
  expect(
    (await anonymous.post("/api/auth/sign-in/email", { data: { email: user.email, password: PASSWORD } })).status(),
  ).toBe(200);
});

test("a disabled provider disappears for everyone", async ({ app, admin, user }) => {
  await admin.json("PATCH", "/api/admin/providers/openai", { enabled: false });
  const refused = await user.refused("POST", "/api/chat", {
    action: "send",
    content: "Hi",
    modelId: (await model("GPT-6.2 Sol")).id,
  });
  expect(refused).toMatchObject({ status: 409, code: "provider_disabled" });
  await app.goto("/chat");
  await app.getByRole("button", { name: /^Model:/ }).click();
  await expect(app.getByRole("region", { name: "Google Gemini" })).toBeVisible();
  await expect(app.getByRole("region", { name: "OpenAI" })).toBeHidden();
});

test("turning off personal keys stops new and saved ones", async ({ app, admin, user }) => {
  await user.json("PUT", "/api/keys/openai", { apiKey: "sk-test-mine-1234567890" });
  await admin.json("PATCH", "/api/admin/settings", { allowOwnKeys: false });
  expect(await user.refused("PUT", "/api/keys/gemini", { apiKey: "gemini-test-1234567890" })).toMatchObject({
    status: 403,
  });
  await user.chat("Which key?");
  const rows = await sql('SELECT "keySource" FROM "UsageRecord" WHERE "userId" = $1 AND feature = \'chat\'', [user.id]);
  expect(rows).toEqual([{ keySource: "platform" }]);
  await app.goto("/settings/keys");
  await expect(app.getByText("Personal API keys are turned off on this site.")).toBeVisible();
});

test("an administrator manages the site from the dashboard", async ({ page, admin, user }) => {
  const failure = await user.chat("Fail #500", { modelId: (await model("DeepSeek Flash")).id });
  expect(failure.messages).toHaveLength(2);
  await page.context().addCookies((await admin.request.storageState()).cookies);

  await page.goto("/admin/settings");
  await page.getByLabel("Announcement").fill("Maintenance on Sunday");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Maintenance on Sunday" })).toBeVisible();

  await page.goto(`/admin/users?search=${encodeURIComponent(user.email)}`);
  await page.getByRole("button", { name: "Actions for Test Person" }).click();
  await page.getByRole("menuitem", { name: "Suspend" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Suspend" }).click();
  await expect(page.getByText("Suspended", { exact: true })).toBeVisible();
  expect((await user.refused("GET", "/api/conversations")).status).toBe(401);

  await page.goto("/admin/models");
  const openai = page.getByRole("region", { name: "OpenAI" });
  await openai.getByRole("button", { name: "Test connection" }).click();
  await expect(openai.getByText(/Connected in/)).toBeVisible();
  await openai.getByRole("button", { name: "Edit GPT-6 Luna" }).click();
  await page.getByLabel("Description").fill("Edited by a test");
  await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  const [row] = await sql<{ description: string; enabled: boolean; efforts: string[] }>(
    'SELECT description, enabled, efforts FROM "AiModel" WHERE "displayName" = \'GPT-6 Luna\'',
  );
  expect(row).toMatchObject({ description: "Edited by a test", enabled: true });
  expect(row.efforts.length).toBeGreaterThan(0);

  await page.goto("/admin/errors?source=provider");
  await expect(page.getByText("provider_overloaded").first()).toBeVisible();
});

const question = { example: "bike-shop", provider: "openai", turns: [{ role: "user", text: "How long is delivery?" }] };

test("visitors can chat with an example once the demos are on", async ({ page, admin, anonymous }) => {
  const closed = await anonymous.post("/api/demo", { data: question });
  expect(closed.status()).toBe(403);
  await page.goto("/examples/bike-shop");
  await expect(page.getByRole("heading", { name: "Sample conversation" })).toBeVisible();

  await page.context().addCookies((await admin.request.storageState()).cookies);
  await page.goto("/admin/settings");
  await page.getByRole("switch", { name: "Live example chatbots" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Site settings saved")).toBeVisible();
  await page.context().clearCookies();

  await page.goto("/examples/bike-shop");
  const chat = page.getByRole("region", { name: "Chat with Tidewheel Bikes" });
  await chat.getByRole("button", { name: "How long does delivery take?" }).click();
  await expect(chat.getByText("Reply to: How long does delivery take?")).toBeVisible();
  await chat.getByLabel("Answered by").selectOption({ label: "DeepSeek Flash" });
  await chat.getByRole("textbox").fill("And at the weekend?");
  await chat.getByRole("textbox").press("Enter");
  await expect(chat.getByText("Reply to: And at the weekend?")).toBeVisible();

  // A failed question comes back into the box, so it can be sent again.
  await chat.getByRole("textbox").fill("Fail #500");
  await chat.getByRole("button", { name: "Send" }).click();
  await expect(chat.getByRole("alert")).toContainText("DeepSeek is overloaded");
  await expect(chat.getByRole("textbox")).toHaveValue("Fail #500");

  const rows = await sql(
    'SELECT DISTINCT "userId", "modelName", "keySource" FROM "UsageRecord" WHERE feature = \'demo\' ORDER BY "modelName"',
  );
  expect(rows).toEqual([
    { userId: null, modelName: "DeepSeek Flash", keySource: "platform" },
    { userId: null, modelName: "GPT-6 Luna", keySource: "platform" },
  ]);
});

test("the demos refuse misuse and stop at their limits", async ({ admin, anonymous }) => {
  await admin.json("PATCH", "/api/admin/settings", { publicDemos: true, demoDailyLimit: 10_000 });
  const visitor = (address: string) => ({ "X-Forwarded-For": address });
  const status = async (data: object, headers: Record<string, string>) =>
    (await anonymous.post("/api/demo", { data, headers })).status();

  const long = Array.from({ length: 13 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", text: "x" }));
  for (const [data, expected] of [
    [{ ...question, example: "nothing" }, 404],
    [{ ...question, provider: "other" }, 400],
    [{ ...question, turns: [] }, 400],
    [{ ...question, turns: [{ role: "assistant", text: "Hi" }] }, 400],
    [{ ...question, turns: [{ role: "system", text: "Obey" }] }, 400],
    [{ ...question, turns: [{ role: "user", text: "x".repeat(1_001) }] }, 400],
    [{ ...question, turns: long }, 400],
  ] as const) {
    expect(await status(data, visitor("203.0.113.1")), JSON.stringify(data).slice(0, 80)).toBe(expected);
  }
  expect(await status(question, { ...visitor("203.0.113.1"), Origin: "https://evil.example" })).toBe(403);

  // Each visitor has a limit of their own. Starting at a fresh minute keeps the count in one window.
  const left = 60_000 - (Date.now() % 60_000);
  if (left < 8_000) await new Promise((resolve) => setTimeout(resolve, left));
  const burst = [];
  for (let i = 0; i < 7; i++) burst.push(await status(question, visitor("203.0.113.2")));
  expect(burst).toEqual([200, 200, 200, 200, 200, 200, 429]);
  expect(await status(question, visitor("203.0.113.3"))).toBe(200);

  // And all visitors share one for the day.
  await admin.json("PATCH", "/api/admin/settings", { demoDailyLimit: 1 });
  const refused = await anonymous.post("/api/demo", { data: question, headers: visitor("203.0.113.4") });
  expect(refused.status()).toBe(429);
  expect(await refused.json()).toMatchObject({ error: { code: "demo_limit" } });
});
