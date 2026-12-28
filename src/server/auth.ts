import "server-only";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { db } from "./db";
import { appUrl, clientAddressHeaders, env, googleSignInConfigured, isHosted } from "./env";
import { consume } from "./rate-limit";
import { getPlatformSettings } from "./settings";

function createAuth() {
  const config = env();
  const baseURL = appUrl();

  return betterAuth({
    appName: "Parley",
    baseURL,
    secret: config.BETTER_AUTH_SECRET,
    trustedOrigins: [baseURL],
    database: prismaAdapter(db, { provider: "postgresql" }),
    telemetry: { enabled: false },

    emailAndPassword: {
      enabled: true,
      // Passwords are hashed with scrypt.
      minPasswordLength: 10,
      maxPasswordLength: 128,
    },

    socialProviders: googleSignInConfigured()
      ? { google: { clientId: config.GOOGLE_CLIENT_ID!, clientSecret: config.GOOGLE_CLIENT_SECRET! } }
      : {},

    account: {
      // Someone could register another person's address with a password and wait
      // for them to use Google. Linking therefore only happens while signed in.
      accountLinking: { enabled: true, disableImplicitLinking: true },
      encryptOAuthTokens: true,
    },

    user: {
      additionalFields: {
        // input: false means a sign-up request can never set these.
        role: { type: "string", input: false, required: false, defaultValue: "user" },
        suspended: { type: "boolean", input: false, required: false, defaultValue: false },
      },
      deleteUser: {
        enabled: true,
        beforeDelete: async ({ id }) => {
          const admins = await db.user.findMany({
            where: { role: "admin", suspended: false },
            select: { id: true },
            take: 2,
          });
          if (admins.length === 1 && admins[0].id === id) {
            throw new APIError("CONFLICT", {
              message: "You are the only administrator. Make someone else an administrator first.",
            });
          }
        },
      },
    },

    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      // No cookie cache: signing out or suspending someone takes effect at once.
      cookieCache: { enabled: false },
    },

    rateLimit: {
      enabled: process.env.NODE_ENV === "production" && (isHosted() || process.env.E2E_RELAX_AUTH_LIMITS !== "1"),
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 60, max: 8 },
        "/sign-up/email": { window: 3600, max: 10 },
        "/change-password": { window: 60, max: 5 },
        "/delete-user": { window: 60, max: 5 },
      },
    },

    advanced: {
      useSecureCookies: baseURL.startsWith("https://"),
      ipAddress: { ipAddressHeaders: clientAddressHeaders() },
    },

    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/email") return;
        const email = String(ctx.body?.email ?? "")
          .trim()
          .toLowerCase();
        if (!email) return;
        // A second limit by account, for guesses spread over many addresses.
        const attempt = await consume(`login:${email}`, 20, 15 * 60);
        if (!attempt.allowed) {
          throw new APIError("TOO_MANY_REQUESTS", {
            message: "Too many sign-in attempts. Try again in a few minutes.",
          });
        }
      }),
    },

    databaseHooks: {
      user: {
        create: {
          before: async () => {
            const settings = await getPlatformSettings();
            if (!settings.registrationOpen) {
              throw new APIError("FORBIDDEN", { message: "New registrations are closed right now." });
            }
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            const user = await db.user.findUnique({ where: { id: session.userId }, select: { suspended: true } });
            if (user?.suspended) {
              throw new APIError("FORBIDDEN", {
                message: "This account is suspended. Contact the site administrator.",
              });
            }
          },
        },
      },
    },
  });
}

type Auth = ReturnType<typeof createAuth>;
let instance: Auth | undefined;

export function auth(): Auth {
  return (instance ??= createAuth());
}
