import type { NextConfig } from "next";

const permissions = (microphone: string) => ({
  key: "Permissions-Policy",
  value: `camera=(), ${microphone}, geolocation=(), payment=(), usb=()`,
});

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  permissions("microphone=()"),
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    root: import.meta.dirname,
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  headers: async () => [
    { source: "/:path*", headers: securityHeaders },
    // Calls with a voice agent. The last match wins, and no other page gets the microphone.
    { source: "/voice", headers: [permissions("microphone=(self)")] },
  ],
};

export default nextConfig;
