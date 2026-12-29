import AxeBuilder from "@axe-core/playwright";
import { EXAMPLES } from "@/lib/examples";
import { expect, PASSWORD, sql, test } from "../../support/fixtures";

const PAGES = ["/", "/examples", "/examples/bike-shop", "/examples/restaurant", "/voice", "/models"];

test("visitors find their way around without an account", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Chatbots, voice agents and AI models");
  await page.getByRole("tab", { name: /Saltmarsh Kitchen/ }).click();
  await expect(page.getByRole("list", { name: "Sample conversation with Saltmarsh Kitchen" })).toBeVisible();
  await page.getByRole("link", { name: "Open the Saltmarsh Kitchen example" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Saltmarsh Kitchen" })).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: "Models" }).click();
  await expect(page.getByRole("row", { name: /GPT-6\.2 Sol/ })).toContainText("$10.00");
  // Flagships are off by default, so they are not advertised.
  await expect(page.getByText("GPT-6.3 Astra")).toBeHidden();
  await nav.getByRole("link", { name: "Examples" }).click();
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(EXAMPLES.length);
});

test("an example can be taken into the app", async ({ page }) => {
  await page.goto("/examples/staff-handbook");
  await page.getByRole("link", { name: "Use it in Parley" }).click();
  await expect(page.getByText("start with the Northgate Studio example")).toBeVisible();
  const email = `example-${Date.now()}@test.example`;
  await page.getByLabel("Name").fill("Eve Example");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByText("instructions of the Northgate Studio example")).toBeVisible();
  await page.getByRole("button", { name: "Can I work from abroad?" }).click();
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(page.getByRole("article", { name: /GPT|Gemini|DeepSeek/ })).toContainText("Can I work from abroad?");
  const [saved] = await sql<{ systemPrompt: string }>(
    'SELECT "systemPrompt" FROM "Conversation" WHERE "userId" = (SELECT id FROM "user" WHERE email = $1)',
    [email],
  );
  expect(saved.systemPrompt).toContain("Up to 5 unused days move to the next year");

  // The next chat is an ordinary one.
  await page.getByRole("button", { name: "New chat" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Eve");
  await expect(page.getByText("instructions of the Northgate Studio example")).toBeHidden();
});

test("someone who is signed in gets back to the app", async ({ app }) => {
  await app.goto("/");
  await app.getByRole("banner").getByRole("link", { name: "Open Parley" }).click();
  await expect(app).toHaveURL(/\/chat$/);
});

test("an unknown example is not found", async ({ anonymous }) => {
  expect((await anonymous.get("/examples/nothing")).status()).toBe(404);
});

test("public pages fit a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 });
  for (const path of PAGES) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
  }
});

for (const theme of ["light", "dark"]) {
  test(`public pages meet WCAG AA in the ${theme} theme`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.addInitScript((value) => localStorage.setItem("parley-theme", value), theme);
    for (const path of PAGES) {
      await page.goto(path);
      await page.waitForTimeout(700);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      const report = violations.map(
        (v) =>
          `${v.id}: ${v.nodes
            .map((node) => node.target.join(" "))
            .slice(0, 4)
            .join(" | ")}`,
      );
      expect(report, path).toEqual([]);
    }
  });
}
