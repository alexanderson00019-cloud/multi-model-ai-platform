# Parley

One place to talk to models from OpenAI, Google Gemini and DeepSeek. Switch models
in the middle of a conversation, compare their answers side by side, and ask
questions about your own documents.

- **Chat**: streamed replies that keep going if you close the tab, a stop button,
  regenerate, edit and resend with every version kept, Markdown, highlighted code,
  search, pinning and renaming.
- **Assistants**: general questions, writing, coding, summaries, translation and
  document questions, each with its own options.
- **Files**: PDF, text and code files are read on the server and quoted with page
  numbers; images go to models that support them.
- **Compare**: one prompt to several models at once, with time, tokens and cost.
- **Your settings**: custom instructions, saved prompts, your own API keys, usage
  charts, signed-in devices, light and dark themes.
- **Public website**: example chatbots to try, voice agents to call, and the models
  with their prices, for visitors without an account.
- **Administration**: users, providers, models and prices, limits, usage, errors
  and system health.

Built with Next.js, React, TypeScript, Tailwind CSS, Prisma, PostgreSQL and Better
Auth. The AI integrations use the official OpenAI and Google SDKs; DeepSeek is
reached through its OpenAI-compatible API.

## Run it locally

You need Node.js 22.12 or newer and PostgreSQL 14 or newer.

```bash
npm install
cp .env.example .env      # then fill it in, see below
npm run db:deploy         # create the tables
npm run db:seed           # add the models and the first administrator
npm run dev               # http://localhost:3000
```

No PostgreSQL yet? With Docker:

```bash
docker run -d --name parley-db -p 5432:5432 \
  -e POSTGRES_USER=parley -e POSTGRES_PASSWORD=parley -e POSTGRES_DB=parley postgres:16
# DATABASE_URL="postgresql://parley:parley@localhost:5432/parley"
```

## Environment variables

All of these are read on the server. Only the two voice agent IDs are ever sent to the
browser.

| Variable                                                  | Needed        | What it is                                                       |
| --------------------------------------------------------- | ------------- | ---------------------------------------------------------------- |
| `DATABASE_URL`                                            | yes           | PostgreSQL address. On serverless hosts, use the pooled one.     |
| `DIRECT_DATABASE_URL`                                     | with a pooler | Direct PostgreSQL address, used for migrations.                  |
| `BETTER_AUTH_SECRET`                                      | yes           | Signs session cookies. `openssl rand -base64 32`                 |
| `ENCRYPTION_KEY`                                          | yes           | Encrypts the API keys people save. `openssl rand -base64 32`     |
| `APP_URL`                                                 | other hosts   | Public address, without a slash at the end.                      |
| `OPENAI_API_KEY`                                          | one of three  | From platform.openai.com                                         |
| `GEMINI_API_KEY`                                          | one of three  | From aistudio.google.com                                         |
| `DEEPSEEK_API_KEY`                                        | one of three  | From platform.deepseek.com                                       |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`                           | first run     | Creates the first administrator. Remove the password afterwards. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                | no            | Turns on "Continue with Google".                                 |
| `ELEVENLABS_GUIDE_AGENT_ID`, `ELEVENLABS_CLINIC_AGENT_ID` | no            | Voice agents for the public website. See below.                  |
| `OPENAI_BASE_URL`, `GEMINI_BASE_URL`, `DEEPSEEK_BASE_URL` | no            | A different endpoint, such as a company gateway.                 |

Keep a backup of `ENCRYPTION_KEY`: if it changes, the keys people saved can no
longer be read and they have to enter them again.

A provider without a key is not offered, unless someone adds their own key under
Settings → API keys.

**Google sign-in**: in the Google Cloud console create an OAuth client of type
"Web application" with the redirect URI `https://YOUR-SITE/api/auth/callback/google`.

## The public website

The home page, `/examples`, `/voice` and `/models` are open to everyone.

- **Example chatbots** live in `src/lib/examples.ts`: facts, rules and a sample
  conversation for each. Visitors see the sample until an administrator turns on _Live
  example chatbots_ under _Admin → Settings_. From then on **anyone can chat with them and
  this site's API keys pay for it**. Each reply uses the provider's cheapest enabled model
  and is short. A visitor gets 6 replies a minute and 30 a day, and all visitors together
  share the daily limit you set. Nothing they write is stored.
- **Voice agents** run on ElevenLabs. Their IDs are public, so before you set
  `ELEVENLABS_GUIDE_AGENT_ID` and `ELEVENLABS_CLINIC_AGENT_ID`, give each agent a daily
  and a parallel call limit in ElevenLabs, and once you know the site's address, allow
  only that address. The page ends calls after 3 minutes, but only limits in ElevenLabs
  protect your credits. Check that your ElevenLabs plan allows commercial use.
- **Models** come from the list under _Admin → Models_.

## Deploy to Render in one step

This works from a phone too. It creates the site and its database together, and
generates the secret keys for you.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/alexanderson00019-cloud/multi-model-ai-platform)

1. Open the link above and sign in with GitHub.
2. Enter `ADMIN_EMAIL` and `ADMIN_PASSWORD`. These become your administrator account,
   so choose a new password with at least 10 characters.
3. Confirm, and wait until the service `parley` is marked as live. Its address ends in
   `.onrender.com`.
4. Open that address, sign in, and add an AI key under _Settings → API keys_. That key
   is yours alone. To offer a provider to everyone, add its key, such as
   `GEMINI_API_KEY`, under _Environment_ in Render instead.

Everything is described in `render.yaml`, on free plans. They have limits:

- **Render asks for a bank card** before it creates a Blueprint, even when every plan in
  it is free. Without a card, deploy to Vercel instead.
- **The free database expires after 30 days**, and its data is deleted 14 days later
  unless you upgrade it. Upgrade it before you rely on the site.
- The free site goes to sleep after 15 minutes without visitors. The next visit then
  takes up to a minute.

Later pushes to `main` go live once the GitHub checks have passed.

## Deploy to Vercel

1. **Project.** In Vercel choose _Add New → Project_ and import this repository.
   The build command comes from `vercel.json`; leave the other settings as they are.
2. **Database.** Under _Storage_ create a Neon database and connect it to the project
   for Production. That sets both database addresses for you. With another PostgreSQL
   provider, set `DATABASE_URL` (pooled) and `DIRECT_DATABASE_URL` (direct) yourself.
3. **Variables.** Add the other variables above for the **Production** environment. You
   can leave `APP_URL` out: the project's production domain is used.
4. **Deploy.** The build applies the database migrations and creates the models and
   the administrator.
5. **Check.** Open `/api/health`, which should answer `{"status":"ok"}`. Sign in as
   the administrator, open _Admin → Models_ and press _Test connection_ for each
   provider. Then change the password and delete `ADMIN_PASSWORD` in Vercel.

From then on every push to `main` deploys by itself, and pull requests get preview
deployments. Good to know:

- Choose a function region close to the database (_Settings → Functions_).
- Previews never run migrations. Give them their own database if you want to use
  them, not the live one.
- Vercel deploys without waiting for the GitHub checks. To change that, protect
  `main` and merge through pull requests with the CI checks required.
- Vercel accepts requests up to 4.5 MB, so uploads are limited to 4 MB by default.
  On other hosts you can raise this under _Admin → Settings_.

### Other hosts

Any Node.js host that keeps running after a response was sent will do:

```bash
npm ci && npm run build && npm run db:deploy && npm run db:seed && npm start
```

Set `APP_URL`, serve it over HTTPS, and put it behind a proxy that overwrites
`X-Forwarded-For`: the limit on sign-in attempts relies on that address.

## Changing the database

Edit `prisma/schema.prisma`, then run `npm run db:migrate -- --name what-changed` and
commit the new folder in `prisma/migrations`. It is applied to the live database on
the next deployment, before the new version goes live, so the old version must still
work with it: add first, remove in a later release.

## Models and prices

The first `db:seed` adds the models in `prisma/catalog.ts`. After that they live in the
database and are managed under _Admin → Models_: add, edit, switch off, delete.

Costs shown in the app are **estimates** made from the prices stored there. Providers
change prices without notice, so compare them with the official price lists before you
rely on them, and set spending limits in each provider's own console too.

## Tests

```bash
npm run lint
npm run typecheck
npm test                  # unit tests, no database needed
npm run build
npm run test:e2e          # API, security, browser and accessibility tests
```

The end-to-end tests run the production build against a separate database, which they
**empty every time**. Its name has to end in `_test`:

```bash
createdb parley_test
# .env: TEST_DATABASE_URL="postgresql://parley:parley@localhost:5432/parley_test"
npx playwright install chromium
```

The AI providers are replaced by local servers that speak the same protocols
(`tests/support/fake-providers.ts`), so the tests need no keys and cost nothing. They
exist for the tests only: the app itself has no mock mode. GitHub Actions runs all of
this on every pull request and every push to `main`.

## How it works

```text
prisma/            schema, migrations, model catalogue, seed
scripts/           build command for Vercel
src/app/           pages and API routes
src/components/    interface, grouped by area
src/lib/           code shared by browser and server
src/server/        server only: sign-in, chat, files, limits, admin
src/server/ai/     context, documents, costs and one adapter per provider
tests/             unit, API, browser and site-wide tests
```

- **Providers.** Each adapter turns one provider's stream into the same small set of
  events (`src/server/ai/types.ts`). To add a provider, write an adapter, register it
  in `registry.ts`, and add it to the `ProviderId` enum and the catalogue.
- **Replies outlive the connection.** A reply is generated in the background and
  written to the database about once a second. A page that was closed or reloaded
  picks it up again from there.
- **Versions.** Messages form a tree, so editing or regenerating adds a branch and
  nothing is lost.
- **Context.** When a conversation outgrows its budget, older messages are condensed
  into a summary. Large documents are searched and the best passages are sent, and the
  reply says so.

## Security

- Provider keys stay on the server. Keys that people save are encrypted with
  AES-256-GCM, bound to their owner, and never shown again, not even to
  administrators. Logs are stripped of anything that looks like a key.
- Every query is limited to the signed-in user. Administrators see accounts, usage
  and errors, but not conversations.
- Passwords are hashed with scrypt. Suspending someone ends their sessions at once.
- Limits per minute, per day, per month and on parallel replies protect your budget.
- Only `/voice` may use the microphone and connect to ElevenLabs. Entering or leaving it
  loads a new page, so those permissions never reach the app.
- A strict Content Security Policy with nonces, origin checks on every change, uploads
  checked by content, and no images or scripts from outside in replies.

Not included: the app sends no email, so addresses are not verified and there is no
"forgot password" link. An administrator can set a temporary password instead. If the
site is public, consider closing registration under _Admin → Settings_.
