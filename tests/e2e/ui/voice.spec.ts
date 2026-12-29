import type { Page, WebSocketRoute } from "@playwright/test";
import { expect, test } from "../../support/fixtures";

test.use({
  launchOptions: {
    executablePath: process.env.CHROMIUM_PATH || undefined,
    // A made-up microphone that beeps, and no permission prompt.
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  },
});

/** Answers the call in ElevenLabs' place, speaking its protocol. */
async function answerCalls(page: Page) {
  const line = { address: "", heard: 0, closed: false, socket: null as WebSocketRoute | null };
  await page.routeWebSocket(/^wss:\/\/api\.elevenlabs\.io\//, (socket) => {
    line.address = socket.url();
    line.socket = socket;
    socket.onClose(() => {
      line.closed = true;
    });
    socket.onMessage((raw) => {
      const message = JSON.parse(String(raw)) as { type?: string; user_audio_chunk?: string };
      if (message.user_audio_chunk) line.heard++;
      if (message.type !== "conversation_initiation_client_data") return;
      const say = (event: object) => socket.send(JSON.stringify(event));
      say({
        type: "conversation_initiation_metadata",
        conversation_initiation_metadata_event: {
          conversation_id: "conv_test",
          agent_output_audio_format: "pcm_16000",
          user_input_audio_format: "pcm_16000",
        },
      });
      say({
        type: "agent_response",
        agent_response_event: { agent_response: "Hello from the test line.", event_id: 1 },
      });
      say({
        type: "audio",
        audio_event: { audio_base_64: Buffer.alloc(32_000).toString("base64"), event_id: 1 },
      });
      say({
        type: "user_transcript",
        user_transcription_event: { user_transcript: "What does a cleaning cost?", event_id: 2 },
      });
    });
  });
  return line;
}

test("call a voice agent, mute and hang up", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  const line = await answerCalls(page);
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Voice agents" }).click();

  const clinic = page.getByRole("article", { name: "Brightwater Dental" });
  await clinic.getByRole("button", { name: "Call Brightwater Dental" }).click();
  await expect(clinic.getByText("Hello from the test line.")).toBeVisible();
  await expect(clinic.getByText("What does a cleaning cost?")).toBeVisible();
  expect(line.address).toContain("agent_id=agent_test_clinic");
  // The microphone really is recorded and sent, under this page's security policy.
  await expect.poll(() => line.heard).toBeGreaterThan(3);
  await expect(clinic.getByRole("status")).toHaveText("Listening");
  // One call at a time.
  await expect(page.getByRole("button", { name: "Call Parley guide" })).toBeDisabled();

  await clinic.getByRole("button", { name: "Mute" }).click();
  await expect(clinic.getByRole("status")).toHaveText("Your microphone is off");
  await clinic.getByRole("button", { name: "End call" }).click();
  await expect(clinic.getByRole("button", { name: "Call Brightwater Dental" })).toBeVisible();
  // What was said stays readable.
  await expect(clinic.getByText("Hello from the test line.")).toBeVisible();
  await expect.poll(() => line.closed).toBe(true);
  expect(errors).toEqual([]);
});

test("a call that drops says so and can be repeated", async ({ page }) => {
  const line = await answerCalls(page);
  await page.goto("/voice");
  const guide = page.getByRole("article", { name: "Parley guide" });
  await guide.getByRole("button", { name: "Call Parley guide" }).click();
  await expect(guide.getByRole("status")).toHaveText(/Listening|Speaking/);
  await line.socket!.close({ code: 1011, reason: "Server trouble" });
  await expect(guide.getByRole("alert")).toContainText("cut off");
  await guide.getByRole("button", { name: "Call Parley guide" }).click();
  await expect(guide.getByRole("status")).toHaveText(/Listening|Speaking/);
  await expect(guide.getByRole("alert")).toBeHidden();
});

test("only the voice page may use the microphone and reach ElevenLabs", async ({ page, anonymous }) => {
  for (const path of ["/", "/voice", "/examples", "/login"]) {
    const headers = (await anonymous.get(path)).headers();
    const voice = path === "/voice";
    expect(headers["content-security-policy"].includes("elevenlabs.io"), path).toBe(voice);
    expect(headers["permissions-policy"], path).toContain(voice ? "microphone=(self)" : "microphone=()");
  }
  // Leaving the page loads a new document, so its permissions do not travel along.
  await page.goto("/voice");
  await page.evaluate(() => Object.assign(window, { sameDocument: true }));
  await page.getByRole("banner").getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(await page.evaluate(() => "sameDocument" in window)).toBe(false);
});
