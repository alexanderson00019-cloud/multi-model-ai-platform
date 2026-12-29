import { ADMIN } from "../../support/test-env";
import { expect, makePdf, model, PASSWORD, PNG, sql, test } from "../../support/fixtures";

const PRIVATE: [string, string][] = [
  ["GET", "/api/conversations"],
  ["DELETE", "/api/conversations"],
  ["GET", "/api/conversations/x"],
  ["PATCH", "/api/conversations/x"],
  ["DELETE", "/api/conversations/x"],
  ["POST", "/api/chat"],
  ["POST", "/api/chat/stop"],
  ["POST", "/api/attachments"],
  ["GET", "/api/attachments/x"],
  ["DELETE", "/api/attachments/x"],
  ["PATCH", "/api/settings"],
  ["PUT", "/api/keys/openai"],
  ["DELETE", "/api/keys/openai"],
  ["GET", "/api/prompts"],
  ["POST", "/api/prompts"],
  ["PATCH", "/api/prompts/x"],
  ["DELETE", "/api/prompts/x"],
  ["GET", "/api/compare"],
  ["POST", "/api/compare"],
  ["GET", "/api/compare/x"],
  ["DELETE", "/api/compare/x"],
  ["POST", "/api/compare/x/run"],
  ["POST", "/api/compare/x/stop"],
  ["POST", "/api/compare/x/continue"],
];
const ADMIN_ONLY: [string, string][] = [
  ["PATCH", "/api/admin/users/x"],
  ["DELETE", "/api/admin/users/x"],
  ["POST", "/api/admin/users/x/password"],
  ["PATCH", "/api/admin/providers/openai"],
  ["GET", "/api/admin/providers/openai/models"],
  ["POST", "/api/admin/models"],
  ["PATCH", "/api/admin/models/x"],
  ["DELETE", "/api/admin/models/x"],
  ["PATCH", "/api/admin/settings"],
  ["DELETE", "/api/admin/errors?olderThanDays=0"],
];

test("every private route needs a session", async ({ anonymous }) => {
  for (const [method, url] of [...PRIVATE, ...ADMIN_ONLY]) {
    const response = await anonymous.fetch(url, { method, data: method === "GET" ? undefined : {} });
    expect(response.status(), `${method} ${url}`).toBe(401);
  }
});

test("admin routes and pages refuse normal users", async ({ user }) => {
  for (const [method, url] of ADMIN_ONLY) {
    expect((await user.refused(method, url, method === "GET" ? undefined : {})).status, `${method} ${url}`).toBe(403);
  }
  for (const page of ["", "/users", "/models", "/usage", "/errors", "/settings", "/system"]) {
    const response = await user.request.get(`/admin${page}`, { maxRedirects: 0 });
    expect(await response.text(), `/admin${page}`).not.toContain("Estimated cost");
    expect(response.status() === 307 || (await response.text()).includes("NEXT_REDIRECT"), `/admin${page}`).toBe(true);
  }
});

test("pages send visitors to the sign-in page", async ({ anonymous }) => {
  for (const path of ["/chat", "/chat?example=bike-shop", "/compare", "/settings", "/admin"]) {
    const response = await anonymous.get(path);
    expect(response.url(), path).toContain("/login");
  }
});

test("requests from other sites are refused", async ({ user }) => {
  for (const origin of ["https://evil.example", "null", ""]) {
    const response = await user.request.post("/api/prompts", {
      data: { title: "x", content: "x" },
      headers: { Origin: origin },
    });
    expect(response.status(), `Origin "${origin}"`).toBe(403);
  }
});

test("one person can never reach another's data", async ({ newUser }) => {
  const [owner, stranger] = [await newUser(), await newUser()];
  const file = (await (await owner.upload("notes.txt", "text/plain", Buffer.from("private notes"))).json()) as {
    id: string;
  };
  const chat = await owner.chat("My secret", { attachmentIds: [file.id] });
  const reply = chat.messages.find((message) => message.role === "assistant")!;
  const prompt = await owner.json<{ id: string }>("POST", "/api/prompts", { title: "Mine", content: "Private" });
  const modelIds = [(await model("GPT-6.2 Sol")).id, (await model("DeepSeek Flash")).id];
  const comparison = await owner.json<{ id: string }>("POST", "/api/compare", {
    prompt: "Private comparison",
    modelIds,
  });
  const { entries } = await owner.json<{ entries: { id: string }[] }>("GET", `/api/compare/${comparison.id}`);

  const attempts: [string, string, object?][] = [
    ["GET", `/api/conversations/${chat.id}`],
    ["PATCH", `/api/conversations/${chat.id}`, { title: "Taken" }],
    ["DELETE", `/api/conversations/${chat.id}`],
    ["POST", "/api/chat", { action: "send", conversationId: chat.id, content: "Hi", modelId: modelIds[0] }],
    ["POST", "/api/chat", { action: "regenerate", conversationId: chat.id, messageId: reply.id, modelId: modelIds[0] }],
    ["POST", "/api/chat", { action: "send", content: "Read this", attachmentIds: [file.id], modelId: modelIds[0] }],
    ["POST", "/api/chat/stop", { messageId: reply.id }],
    ["GET", `/api/attachments/${file.id}`],
    ["PATCH", `/api/prompts/${prompt.id}`, { title: "Taken", content: "Taken" }],
    ["DELETE", `/api/prompts/${prompt.id}`],
    ["GET", `/api/compare/${comparison.id}`],
    ["DELETE", `/api/compare/${comparison.id}`],
    ["POST", `/api/compare/${comparison.id}/run`, { entryId: entries[0].id }],
    ["POST", `/api/compare/${comparison.id}/continue`, { entryId: entries[0].id }],
    ["POST", "/api/compare", { prompt: "x", modelIds, attachmentIds: [file.id] }],
  ];
  for (const [method, url, body] of attempts) {
    const { status } = await stranger.refused(method, url, body);
    expect([400, 404], `${method} ${url} gave ${status}`).toContain(status);
  }
  expect((await stranger.request.delete(`/api/attachments/${file.id}`)).ok()).toBe(false);

  // Nothing was changed, and lists only show what is yours.
  expect((await owner.json<{ title: string }>("GET", `/api/conversations/${chat.id}`)).title).toBe(chat.title);
  expect(await stranger.json("GET", "/api/conversations")).toMatchObject({ items: [] });
  expect(await stranger.json("GET", "/api/prompts")).toMatchObject({ prompts: [] });
  expect(await stranger.json("GET", "/api/compare")).toMatchObject({ comparisons: [] });
  expect((await stranger.request.get(`/chat/${chat.id}`)).status()).toBe(404);
});

test("nobody can give themselves the admin role", async ({ anonymous, user }) => {
  const email = `sneaky-${Date.now()}@test.example`;
  await anonymous.post("/api/auth/sign-up/email", {
    data: { name: "Sneaky", email, password: PASSWORD, role: "admin", suspended: false },
  });
  await user.request.post("/api/auth/update-user", { data: { name: "Me", role: "admin" } });
  await user.json("PATCH", "/api/settings", { name: "Me", role: "admin" });
  const rows = await sql<{ role: string }>('SELECT role FROM "user" WHERE email = ANY($1)', [[email, user.email]]);
  expect(rows.map((row) => row.role)).toEqual(expect.not.arrayContaining(["admin"]));
});

test("sign-in does not reveal which addresses exist", async ({ anonymous, user }) => {
  const attempt = (email: string) =>
    anonymous.post("/api/auth/sign-in/email", { data: { email, password: "wrong-password-1" } });
  const [known, unknown] = [await attempt(user.email), await attempt("nobody@test.example")];
  expect(known.status()).toBe(401);
  expect(unknown.status()).toBe(401);
  expect(await known.json()).toEqual(await unknown.json());
});

test("guessing one account's password is stopped", async ({ anonymous, user }) => {
  const statuses: number[] = [];
  for (let i = 0; i < 21; i++) {
    statuses.push(
      (
        await anonymous.post("/api/auth/sign-in/email", { data: { email: user.email, password: `wrong-guess-${i}` } })
      ).status(),
    );
  }
  expect(statuses.at(-1)).toBe(429);
});

test("passwords are hashed and signing out ends the session on the server", async ({ user }) => {
  const [account] = await sql<{ password: string }>('SELECT password FROM account WHERE "userId" = $1', [user.id]);
  expect(account.password).not.toContain(PASSWORD);
  const { cookies } = await user.request.storageState();
  await user.request.post("/api/auth/sign-out", { data: {} });
  const replay = await user.request.get("/api/conversations", {
    headers: { Cookie: cookies.map((c) => `${c.name}=${c.value}`).join("; ") },
  });
  expect(replay.status()).toBe(401);
  expect(cookies.every((cookie) => cookie.httpOnly && cookie.sameSite === "Lax")).toBe(true);
});

test("a suspended user is out at once and cannot return", async ({ newUser, admin, anonymous }) => {
  const person = await newUser();
  await admin.json("PATCH", `/api/admin/users/${person.id}`, { suspended: true });
  expect((await person.refused("GET", "/api/conversations")).status).toBe(401);
  const signIn = await anonymous.post("/api/auth/sign-in/email", { data: { email: person.email, password: PASSWORD } });
  expect(signIn.status()).toBe(403);
  await admin.json("PATCH", `/api/admin/users/${person.id}`, { suspended: false });
  expect(
    (await anonymous.post("/api/auth/sign-in/email", { data: { email: person.email, password: PASSWORD } })).status(),
  ).toBe(200);
});

test("the site always keeps an administrator", async ({ admin }) => {
  expect((await admin.refused("PATCH", `/api/admin/users/${admin.id}`, { role: "user" })).status).toBe(409);
  expect((await admin.refused("DELETE", `/api/admin/users/${admin.id}`)).status).toBe(409);
  const own = await admin.request.post("/api/auth/delete-user", { data: { password: ADMIN.password } });
  expect(own.ok()).toBe(false);
  expect(await own.text()).toContain("only administrator");
});

test("a temporary password works once handed over and ends old sessions", async ({ newUser, admin, anonymous }) => {
  const person = await newUser();
  const { password } = await admin.json<{ password: string }>("POST", `/api/admin/users/${person.id}/password`);
  expect((await person.refused("GET", "/api/conversations")).status).toBe(401);
  expect(
    (await anonymous.post("/api/auth/sign-in/email", { data: { email: person.email, password: PASSWORD } })).status(),
  ).toBe(401);
  expect((await anonymous.post("/api/auth/sign-in/email", { data: { email: person.email, password } })).status()).toBe(
    200,
  );
});

test("deleting an account removes its data but keeps usage totals", async ({ newUser }) => {
  const person = await newUser();
  const chat = await person.chat("Remember me");
  const [usage] = await sql<{ id: string }>('SELECT id FROM "UsageRecord" WHERE "userId" = $1', [person.id]);
  const wrong = await person.request.post("/api/auth/delete-user", { data: { password: "not-the-password" } });
  expect(wrong.ok()).toBe(false);
  expect((await person.request.post("/api/auth/delete-user", { data: { password: PASSWORD } })).status()).toBe(200);
  expect(await sql('SELECT id FROM "Conversation" WHERE id = $1', [chat.id])).toEqual([]);
  expect(await sql('SELECT id FROM "Message" WHERE "conversationId" = $1', [chat.id])).toEqual([]);
  expect(await sql('SELECT id FROM "user" WHERE id = $1', [person.id])).toEqual([]);
  expect(await sql('SELECT "userId" FROM "UsageRecord" WHERE id = $1', [usage.id])).toEqual([{ userId: null }]);
});

test("bad input gets a clear answer and never a stack trace", async ({ user }) => {
  const { id } = await model("GPT-6.2 Sol");
  const cases: [string, string, unknown, number][] = [
    ["POST", "/api/chat", { action: "nonsense" }, 400],
    ["POST", "/api/chat", { action: "send", content: "", modelId: id }, 400],
    ["POST", "/api/chat", { action: "send", content: "Hi", modelId: "does-not-exist" }, 404],
    ["POST", "/api/chat", { action: "send", content: "x".repeat(200_001), modelId: id }, 400],
    ["POST", "/api/compare", { prompt: "x", modelIds: [id, id] }, 400],
    ["POST", "/api/prompts", { title: "", content: "x" }, 400],
    ["PUT", "/api/keys/unknown", { apiKey: "sk-test-1234567890123" }, 404],
    ["PATCH", "/api/settings", { name: { $ne: null } }, 400],
    ["GET", "/api/conversations/'%20OR%201=1--", undefined, 404],
  ];
  for (const [method, url, body, status] of cases) {
    const result = await user.refused(method, url, body);
    expect(result.status, `${method} ${url} ${JSON.stringify(body)?.slice(0, 60)}`).toBe(status);
    expect(result.message).not.toMatch(/prisma|at .*\.js|node_modules|SELECT/i);
  }
  const notJson = await user.request.post("/api/prompts", {
    data: "title=x",
    headers: { "Content-Type": "text/plain" },
  });
  expect(notJson.status()).toBe(415);
});

test("uploads are checked by content", async ({ user }) => {
  const image = await user.upload("photo.png", "image/png", PNG);
  expect(await image.json()).toMatchObject({ kind: "image", mimeType: "image/png" });

  const refused: [string, string, Buffer, number][] = [
    ["setup.exe", "image/png", Buffer.from([0x4d, 0x5a, 0x90, 0]), 415],
    ["logo.svg", "image/svg+xml", Buffer.from("<svg onload='alert(1)'/>"), 415],
    ["empty.txt", "text/plain", Buffer.alloc(0), 422],
    ["scan.pdf", "application/pdf", makePdf([""]), 422],
    ["broken.pdf", "application/pdf", Buffer.from("%PDF-1.7 nope"), 422],
    ["huge.txt", "text/plain", Buffer.alloc(4 * 1024 * 1024 + 1, 97), 413],
  ];
  for (const [name, type, content, status] of refused) {
    const response = await user.upload(name, type, content);
    expect(response.status(), name).toBe(status);
  }

  // HTML is kept as text and can never run on this site.
  const page = (await (
    await user.upload("page.html", "text/html", Buffer.from("<script>alert(1)</script>"))
  ).json()) as { id: string };
  const download = await user.request.get(`/api/attachments/${page.id}`);
  expect(download.headers()).toMatchObject({
    "content-type": "text/plain; charset=utf-8",
    "x-content-type-options": "nosniff",
  });
  expect(download.headers()["content-disposition"]).toMatch(/^attachment/);
  expect(download.headers()["content-security-policy"]).toContain("sandbox");
});

test("pages carry strict security headers", async ({ anonymous }) => {
  const response = await anonymous.get("/login");
  const headers = response.headers();
  const nonce = headers["content-security-policy"].match(/'nonce-([^']+)'/)?.[1];
  expect(nonce).toBeTruthy();
  expect(headers["content-security-policy"]).not.toMatch(/script-src[^;]*unsafe-(inline|eval)/);
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-powered-by"]).toBeUndefined();
  const second = await anonymous.get("/login");
  expect(second.headers()["content-security-policy"]).not.toContain(nonce!);
  expect((await anonymous.get("/api/health")).status()).toBe(200);
});
