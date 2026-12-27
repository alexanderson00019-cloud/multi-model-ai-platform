/** Rough cost of one image; providers vary between about 250 and 1,500. */
export const IMAGE_TOKENS = 1_100;

/**
 * An estimate, used to trim context and to bill replies stopped before the
 * provider reported usage. About four Latin characters per token, and close to
 * one token per character for CJK and other dense scripts.
 */
export function estimateTokens(text: string): number {
  let dense = 0;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) > 0x2e7f) dense++;
  return Math.ceil((text.length - dense) / 4 + dense * 0.9);
}
