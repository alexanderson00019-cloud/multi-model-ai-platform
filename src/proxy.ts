import { NextResponse, type NextRequest } from "next/server";

/** Where the browser holds a call with a voice agent. Only the voice page may connect there. */
const VOICE_HOSTS = "https://api.elevenlabs.io wss://api.elevenlabs.io";

/** Gives every page a strict Content Security Policy with a fresh nonce. */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const development = process.env.NODE_ENV === "development";
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    // Inline styles only: positioned menus and toasts need them.
    "style-src 'self' 'unsafe-inline'",
    // No remote images, so a reply cannot leak data through an image address.
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self'${request.nextUrl.pathname === "/voice" ? ` ${VOICE_HOSTS}` : ""}${development ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(request.nextUrl.protocol === "https:" ? ["upgrade-insecure-requests"] : []),
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|icon|manifest).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
