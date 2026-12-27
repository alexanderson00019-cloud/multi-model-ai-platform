import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "../../support/fixtures";

test("compare models side by side", async ({ app }) => {
  await app.goto("/compare");
  await app.getByLabel("Prompt", { exact: true }).fill("Why is the sea salty?");
  await app.getByRole("button", { name: "Compare 3 models" }).click();
  await expect(app).toHaveURL(/\/compare\/.+/);
  for (const name of ["GPT-6.2 Sol", "Gemini 3.8 Flash", "DeepSeek Flash"]) {
    const answer = app.getByRole("article", { name });
    await expect(answer).toContainText("Reply to: Why is the sea salty?");
    await expect(answer).toContainText("1,500");
  }
  // Opening a saved comparison shows it and does not run it again.
  const requests: string[] = [];
  app.on("request", (request) => requests.push(request.url()));
  await app.reload();
  await expect(app.getByRole("article")).toHaveCount(3);
  expect(requests.filter((url) => url.endsWith("/run"))).toEqual([]);

  await app
    .getByRole("article", { name: "DeepSeek Flash" })
    .getByRole("button", { name: "Continue in a chat" })
    .click();
  await expect(app).toHaveURL(/\/chat\/.+/);
  await expect(app.getByRole("article", { name: "DeepSeek Flash" })).toContainText("Why is the sea salty?");
});

test("settings are saved and used", async ({ app }) => {
  await app.goto("/settings");
  await app.getByLabel("Name").fill("Grace Example");
  await app.getByLabel("Default model").selectOption({ label: "Gemini 3.8 Flash" });
  await app.getByRole("switch", { name: "Enter sends the message" }).click();
  await app.getByRole("button", { name: "Save changes" }).click();
  await expect(app.getByText("Settings saved")).toBeVisible();

  await app.getByRole("button", { name: "New chat" }).first().click();
  await expect(app.getByRole("heading", { level: 1 })).toContainText("Grace");
  await expect(app.getByRole("button", { name: "Model: Gemini 3.8 Flash. Change model" })).toBeVisible();
  const box = app.getByRole("textbox", { name: "Message" });
  await box.fill("Line one");
  await box.press("Enter");
  await expect(box).toHaveValue("Line one\n");
  await box.press("Control+Enter");
  await expect(app.getByRole("article", { name: "Gemini 3.8 Flash" })).toContainText("Reply to: Line one");
});

test("add and remove your own API key", async ({ app }) => {
  await app.goto("/settings/keys");
  const form = app.locator("form").filter({ hasText: "DeepSeek" });
  await form.getByLabel("API key").fill("sk-not-a-real-key-000");
  await form.getByRole("button", { name: "Check and save" }).click();
  await expect(form.getByText(/did not accept this key/)).toBeVisible();
  await form.getByLabel("API key").fill("sk-test-mine-abcdef4321");
  await form.getByRole("button", { name: "Check and save" }).click();
  await expect(form.getByText("Using your key ending in 4321.")).toBeVisible();
  await expect(form.getByLabel("Replace key")).toHaveValue("");
  await form.getByRole("button", { name: "Remove key" }).click();
  await app.getByRole("dialog").getByRole("button", { name: "Remove key" }).click();
  await expect(form.getByText(/Using this site.s key/)).toBeVisible();
});

test("saved prompts can be used in a chat", async ({ app }) => {
  await app.goto("/settings/prompts");
  await app.getByRole("button", { name: "New prompt" }).click();
  await app.getByLabel("Name").fill("Tutor");
  await app.getByLabel("Prompt", { exact: true }).fill("You are a patient tutor.");
  await app.getByRole("button", { name: "Save prompt" }).click();
  await expect(app.getByRole("heading", { name: "Tutor" })).toBeVisible();
  await app.goto("/chat");
  await app.getByRole("button", { name: "Instructions for this chat" }).click();
  await app.getByLabel("Start from a saved prompt").selectOption({ label: "Tutor" });
  await expect(app.getByLabel("System prompt")).toHaveValue("You are a patient tutor.");
});

test("the theme can be changed and is remembered", async ({ app }) => {
  await app.goto("/chat");
  await app.getByRole("button", { name: /Test Person/ }).click();
  await app.getByRole("button", { name: "Dark" }).click();
  await expect(app.locator("html")).toHaveAttribute("data-theme", "dark");
  await app.reload();
  await expect(app.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("everything is reachable on a phone", async ({ app, user }) => {
  await app.setViewportSize({ width: 375, height: 720 });
  await user.chat("A question from the phone");
  for (const path of ["/chat", "/compare", "/settings", "/settings/keys", "/settings/usage", "/settings/security"]) {
    await app.goto(path);
    const overflow = await app.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
  }
  await app.getByRole("button", { name: "Open menu" }).click();
  await app.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "Harbour Test Title" }).click();
  await expect(app.getByRole("dialog", { name: "Menu" })).toBeHidden();
  await expect(app.getByRole("article", { name: "You" })).toContainText("A question from the phone");
});

async function expectAccessible(page: Page, name: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const report = violations.map(
    (violation) =>
      `${violation.id}: ${violation.nodes
        .map((node) => node.target.join(" "))
        .slice(0, 4)
        .join(" | ")}`,
  );
  expect(report, name).toEqual([]);
}

for (const theme of ["light", "dark"]) {
  test(`pages meet WCAG AA in the ${theme} theme`, async ({ app, user }) => {
    test.setTimeout(60_000);
    const chat = await user.chat("Show #code");
    await app.addInitScript((value) => localStorage.setItem("parley-theme", value), theme);
    for (const path of [
      "/chat",
      `/chat/${chat.id}`,
      "/compare",
      "/settings",
      "/settings/keys",
      "/settings/prompts",
      "/settings/usage",
      "/settings/security",
    ]) {
      await app.goto(path);
      await app.waitForTimeout(250);
      await expectAccessible(app, path);
    }
  });

  test(`the admin dashboard meets WCAG AA in the ${theme} theme`, async ({ page, admin }) => {
    test.setTimeout(60_000);
    await page.context().addCookies((await admin.request.storageState()).cookies);
    await page.addInitScript((value) => localStorage.setItem("parley-theme", value), theme);
    for (const path of ["", "/users", "/models", "/usage", "/errors", "/settings", "/system"]) {
      await page.goto(`/admin${path}`);
      await page.waitForTimeout(250);
      await expectAccessible(page, `/admin${path}`);
    }
  });
}

test("sign-in pages meet WCAG AA", async ({ page }) => {
  for (const path of ["/login", "/register"]) {
    await page.goto(path);
    await expectAccessible(page, path);
  }
});
