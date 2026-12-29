import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";
import type { User } from "@/generated/prisma/client";
import { AppError } from "@/lib/errors";
import { recordError } from "./log";
import { enforce } from "./rate-limit";
import { userFromHeaders } from "./session";

const MAX_JSON_BYTES = 1_000_000;

interface RouteOptions<Body extends z.ZodType, Query extends z.ZodType> {
  /** Defaults to "user". */
  access?: "user" | "admin";
  body?: Body;
  query?: Query;
  /** Requests to this route allowed per user per minute. Defaults to 120. */
  perMinute?: number;
}

interface RouteInput<Params, Body, Query> {
  request: Request;
  user: User;
  params: Params;
  body: Body;
  query: Query;
}

/**
 * Wraps every private API route with the same guard: same-origin check,
 * session, role, rate limit, input validation and safe error responses.
 */
export function route<
  Params extends Record<string, string> = Record<string, never>,
  Body extends z.ZodType = z.ZodUndefined,
  Query extends z.ZodType = z.ZodUndefined,
>(
  options: RouteOptions<Body, Query>,
  handler: (input: RouteInput<Params, z.output<Body>, z.output<Query>>) => Promise<Response | object | void>,
) {
  return async (request: Request, context: { params: Promise<Params> }): Promise<Response> => {
    let userId: string | undefined;
    try {
      assertSameOrigin(request);
      const user = await userFromHeaders(request.headers);
      if (!user) throw new AppError("unauthorized", 401, "Please sign in again.");
      userId = user.id;
      if (options.access === "admin" && user.role !== "admin") {
        throw new AppError("forbidden", 403, "Only administrators can do that.");
      }
      const params = await context.params;
      await enforce(`api:${user.id}:${routeName(request, params)}`, options.perMinute ?? 120, 60);

      const query = options.query
        ? validate(options.query, Object.fromEntries(new URL(request.url).searchParams))
        : undefined;
      const body = options.body ? validate(options.body, await readJson(request)) : undefined;

      const result = await handler({
        request,
        user,
        params,
        body: body as z.output<Body>,
        query: query as z.output<Query>,
      });
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      return errorResponse(error, userId);
    }
  };
}

/** For routes that visitors without an account may use. The handler sets its own limits. */
export function publicRoute<Body extends z.ZodType>(
  options: { body: Body },
  handler: (input: { request: Request; body: z.output<Body> }) => Promise<Response>,
) {
  return async (request: Request): Promise<Response> => {
    try {
      assertSameOrigin(request);
      return await handler({ request, body: validate(options.body, await readJson(request)) });
    } catch (error) {
      return errorResponse(error);
    }
  };
}

/** "GET /api/conversations/*": one counter for a route, whatever the ids in it. */
function routeName(request: Request, params: Record<string, string> | undefined): string {
  // Routes without an id in their path get no params at all.
  const ids = new Set(Object.values(params ?? {}));
  const path = new URL(request.url).pathname.split("/").map((part) => (ids.has(decodeURIComponent(part)) ? "*" : part));
  return `${request.method} ${path.join("/")}`;
}

/** Browsers always send Origin on these requests, so a missing one is refused too. */
function assertSameOrigin(request: Request) {
  if (request.method === "GET" || request.method === "HEAD") return;
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  let originHost: string | null = null;
  try {
    originHost = origin ? new URL(origin).host : null;
  } catch {
    // A malformed Origin fails the comparison below.
  }
  if (!originHost || originHost !== host) {
    throw new AppError("bad_origin", 403, "This request did not come from the app.");
  }
}

async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    throw new AppError("bad_request", 415, "Expected a JSON request.");
  }
  const text = await request.text();
  if (text.length > MAX_JSON_BYTES) throw new AppError("too_large", 413, "That message is too long.");
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError("bad_request", 400, "The request was not valid JSON.");
  }
}

function validate<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  const field = issue?.path.join(".");
  throw new AppError("invalid_input", 400, field ? `${field}: ${issue.message}` : (issue?.message ?? "Invalid input."));
}

export async function errorResponse(error: unknown, userId?: string): Promise<Response> {
  if (error instanceof AppError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message } },
      {
        status: error.status,
        headers: {
          "Cache-Control": "no-store",
          ...(error.retryAfterSeconds ? { "Retry-After": String(error.retryAfterSeconds) } : {}),
        },
      },
    );
  }
  await recordError({
    source: "server",
    code: "unexpected",
    message: error instanceof Error ? `${error.name}: ${error.message}` : "Unknown error",
    userId,
  });
  return NextResponse.json(
    { error: { code: "server_error", message: "Something went wrong on our side. Please try again." } },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}
