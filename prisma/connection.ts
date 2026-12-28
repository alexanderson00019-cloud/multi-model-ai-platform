/**
 * Address for migrations and the seed, which need a direct connection rather
 * than a pooled one. Neon's Vercel integration sets DATABASE_URL_UNPOOLED.
 */
export function directDatabaseUrl(): string {
  const { DIRECT_DATABASE_URL, DATABASE_URL_UNPOOLED, DATABASE_URL } = process.env;
  return DIRECT_DATABASE_URL || DATABASE_URL_UNPOOLED || DATABASE_URL || "";
}
