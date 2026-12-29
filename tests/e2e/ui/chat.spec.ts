import { expect, makePdf, PASSWORD, PNG, test } from "../../support/fixtures";
import type { Page } from "@playwright/test";

const box = (page: Page) => page.getByRole("textbox", { name: "Message" });
const reply = (page: Page) => page.getByRole("article", { name: /GPT|Gemini|DeepSeek/ }).last();

async function ask(page: Page, text: string) {
  await box(page).fill(text);
  await box(page).press("Enter");
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeHidden({ timeout: 15_000 });
  await expect(reply(page)).toHaveAttribute("aria-busy", "false");
}

test("register, chat, sign out and sign in again", async ({ page }) => {
  const email = `ui-${Date.now()}@test.example`;
  await page.goto("/");
  await page.getByRole("banner").getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByRole("link", { name: /create/i }).click();
  await page.getByLabel("Name").fill("Ada Example");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ada");

  await ask(page, "How do tides work?");
  await expect(reply(page)).toContainText("Reply to: How do tides work?");
  await expect(page).toHaveURL(/\/chat\/.+/);
  const address = page.url();
  await expect(page.getByRole("complementary").getByRole("link", { name: "Harbour Test Title" })).toBeVisible();

  await page.getByRole("button", { name: new RegExp(email) }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto(address);
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: /password/i })).toBeVisible();
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: "Harbour Test Title" }).click();
  await expect(reply(page)).toContainText("Reply to: How do tides work?");
});

test("code is highlighted and can be copied", async ({ app, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await app.goto("/chat");
  await ask(app, "Show me some #code");
  await expect(app.locator("pre .hljs-keyword").first()).toHaveText("export");
  await expect(app.getByRole("table")).toBeVisible();
  await app.getByRole("button", { name: "Copy code" }).click();
  expect(await app.evaluate(() => navigator.clipboard.readText())).toContain("return a + b;");
  await app.getByRole("button", { name: "Copy reply" }).click();
  expect(await app.evaluate(() => navigator.clipboard.readText())).toContain("```typescript");
});

test("regenerate, switch versions, then edit and resend", async ({ app }) => {
  await app.goto("/chat");
  await ask(app, "First wording");
  await app.getByRole("button", { name: "Write another version" }).click();
  await expect(app.getByText("2 of 2")).toBeVisible();
  await app.getByRole("button", { name: "Previous version" }).click();
  await expect(app.getByText("1 of 2")).toBeVisible();

  const question = app.getByRole("article", { name: "You" });
  await question.hover();
  await question.getByRole("button", { name: "Edit and send again" }).click();
  await app.getByRole("textbox", { name: "Edit message" }).fill("Second wording");
  await app.getByRole("button", { name: "Send again" }).click();
  await expect(reply(app)).toContainText("Reply to: Second wording");
  await expect(question).toContainText("Second wording");
  await expect(question.getByText("2 of 2")).toBeVisible();

  await question.getByRole("button", { name: "Previous version" }).click();
  await expect(question).toContainText("First wording");
  await app.reload();
  await expect(app.getByRole("article", { name: "You" })).toContainText("First wording");
});

test("stop a reply, and pick up a running one after a reload", async ({ app }) => {
  await app.goto("/chat");
  await box(app).fill("Tell a story #slow");
  await box(app).press("Enter");
  await expect(reply(app)).toContainText("word5");
  await app.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(app.getByText("You stopped this reply.")).toBeVisible();

  await box(app).fill("Another story #slow");
  await box(app).press("Enter");
  await expect(reply(app)).toContainText("word5");
  await app.reload();
  await expect(reply(app)).toHaveAttribute("aria-busy", "true");
  await expect(reply(app)).toContainText("word199", { timeout: 20_000 });
  await expect(reply(app)).toHaveAttribute("aria-busy", "false");
});

test("a failed reply explains itself and can be retried", async ({ app }) => {
  await app.goto("/chat");
  await box(app).fill("Please fail #quota");
  await box(app).press("Enter");
  const alert = reply(app).getByRole("alert");
  await expect(alert).toBeVisible();
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(app.getByText("2 of 2")).toBeVisible();
  await ask(app, "A normal question");
  await expect(reply(app)).toContainText("Reply to: A normal question");
});

test("a reply cannot run scripts or load outside images", async ({ app }) => {
  const outside: string[] = [];
  app.on("request", (request) => {
    if (!/^(http:\/\/localhost:3100|data:|blob:)/.test(request.url())) outside.push(request.url());
  });
  await app.goto("/chat");
  await ask(app, "Say something #unsafe");
  await expect(reply(app)).toContainText("Look:");
  expect(await app.evaluate(() => "pwned" in window)).toBe(false);
  expect(await reply(app).locator('script, [onerror], a[href^="javascript"], img[src*="evil"]').count()).toBe(0);
  expect(outside).toEqual([]);
});

test("attach a PDF and an image by file picker and drag and drop", async ({ app }) => {
  await app.goto("/chat?assistant=documents");
  await app
    .locator('input[type="file"]')
    .setInputFiles({ name: "terms.pdf", mimeType: "application/pdf", buffer: makePdf(["Page one", "Page two"]) });
  await expect(app.getByText("2 pages")).toBeVisible();

  const data = await app.evaluateHandle(
    (bytes) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(bytes)], "map.png", { type: "image/png" }));
      return transfer;
    },
    [...PNG],
  );
  await box(app).dispatchEvent("drop", { dataTransfer: data });
  await expect(app.getByRole("img", { name: "map.png" })).toBeVisible();
  await ask(app, "What does it say?");
  await expect(app.getByRole("article", { name: "You" }).getByRole("img", { name: "map.png" })).toBeVisible();
  await expect(app.getByRole("article", { name: "You" }).getByText("terms.pdf")).toBeVisible();

  await app
    .locator('input[type="file"]')
    .setInputFiles({ name: "tool.exe", mimeType: "application/octet-stream", buffer: Buffer.from([0x4d, 0x5a, 0]) });
  await expect(app.getByText(/not a supported file/)).toBeVisible();
});

test("rename, pin, search and delete chats", async ({ app, user }) => {
  await user.chat("About boats");
  await user.chat("About trains");
  await app.goto("/chat");
  const side = app.getByRole("complementary");
  await expect(side.getByRole("link", { name: "Harbour Test Title" })).toHaveCount(2);

  await side.getByRole("button", { name: "Options for Harbour Test Title" }).first().click();
  await app.getByRole("menuitem", { name: "Rename" }).click();
  await app.getByRole("textbox", { name: "Chat title" }).fill("Train notes");
  await app.keyboard.press("Enter");
  await expect(side.getByRole("link", { name: "Train notes" })).toBeVisible();

  await side.getByRole("button", { name: "Options for Harbour Test Title" }).click();
  await app.getByRole("menuitem", { name: "Pin" }).click();
  await expect(
    side.getByRole("region", { name: "Pinned" }).getByRole("link", { name: "Harbour Test Title" }),
  ).toBeVisible();

  await side.getByRole("searchbox", { name: "Search chats" }).fill("train");
  await expect(side.getByRole("link", { name: "Harbour Test Title" })).toBeHidden();
  await side.getByRole("link", { name: "Train notes" }).click();
  await expect(app.getByRole("article", { name: "You" })).toContainText("About trains");

  await side.getByRole("button", { name: "Options for Train notes" }).click();
  await app.getByRole("menuitem", { name: "Delete" }).click();
  await app.getByRole("dialog").getByRole("button", { name: "Delete chat" }).click();
  await expect(side.getByText("No chats match your search.")).toBeVisible();
  await expect(app).toHaveURL(/\/chat$/);
});

test("switch models and give a chat its own instructions", async ({ app }) => {
  await app.goto("/chat");
  await app.getByRole("button", { name: /^Model:/ }).click();
  await app.getByRole("button", { name: /DeepSeek Flash/ }).click();
  await app.getByRole("button", { name: "Instructions for this chat" }).click();
  await app.getByLabel("System prompt").fill("Answer like a pirate.");
  await app.getByRole("button", { name: "Save" }).click();
  await ask(app, "Hello there");
  await expect(app.getByRole("article", { name: "DeepSeek Flash" })).toBeVisible();
  await app.getByRole("button", { name: /^Model:/ }).click();
  await app.getByRole("button", { name: /Gemini 3.8 Flash/ }).click();
  await ask(app, "And again");
  await expect(app.getByRole("article", { name: "Gemini 3.8 Flash" })).toBeVisible();
  await app.reload();
  await app.getByRole("button", { name: "Instructions for this chat" }).click();
  await expect(app.getByLabel("System prompt")).toHaveValue("Answer like a pirate.");
});

test("a new chat reaches the sidebar even when the list loads slowly", async ({ app }) => {
  await app.goto("/chat");
  await expect(app.getByText("Your chats will appear here.")).toBeVisible();
  // The title arrives while the list is still on its way.
  await app.route("**/api/conversations?*", async (route) => {
    const response = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    await route.fulfill({ response });
  });
  await ask(app, "A quick question");
  await expect(app.getByRole("complementary").getByRole("link", { name: "Harbour Test Title" })).toBeVisible();
});

test("a rename that fails is undone in the sidebar", async ({ app, user }) => {
  await user.chat("About boats");
  await app.goto("/chat");
  const side = app.getByRole("complementary");
  await app.route("**/api/conversations/*", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({ status: 503, json: { error: { code: "server_error", message: "Please try again." } } })
      : route.continue(),
  );
  await side.getByRole("button", { name: "Options for Harbour Test Title" }).click();
  await app.getByRole("menuitem", { name: "Rename" }).click();
  await app.getByRole("textbox", { name: "Chat title" }).fill("Never saved");
  await app.keyboard.press("Enter");
  await expect(app.getByText("Please try again.")).toBeVisible();
  await expect(side.getByRole("link", { name: "Harbour Test Title" })).toBeVisible();
});
