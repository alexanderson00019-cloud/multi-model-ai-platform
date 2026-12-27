const PATTERNS: [RegExp, string][] = [
  // OpenAI and DeepSeek keys, including the partly masked form their errors echo back.
  [/\bsk-[A-Za-z0-9_*.-]{4,}/g, "[key]"],
  // Google API keys.
  [/\bAIza[A-Za-z0-9_-]{10,}/g, "[key]"],
  [/\bAQ\.[A-Za-z0-9_-]{10,}/g, "[key]"],
  [/([?&]key=)[^&\s"']+/gi, "$1[key]"],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, "$1 [key]"],
  [/\b(postgres(?:ql)?:\/\/)[^@\s]+@/gi, "$1[credentials]@"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]"],
];

/** Removes keys, credentials and email addresses before text reaches a log. */
export function redact(text: string, maxLength = 500): string {
  let result = text;
  for (const [pattern, replacement] of PATTERNS) result = result.replace(pattern, replacement);
  return result.length > maxLength ? `${result.slice(0, maxLength)}…` : result;
}
