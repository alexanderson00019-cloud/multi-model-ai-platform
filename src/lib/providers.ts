export const PROVIDER_IDS = ["openai", "gemini", "deepseek"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export const PROVIDERS: Record<ProviderId, { name: string; keyPage: string; envVar: string }> = {
  openai: { name: "OpenAI", keyPage: "https://platform.openai.com/api-keys", envVar: "OPENAI_API_KEY" },
  gemini: { name: "Google Gemini", keyPage: "https://aistudio.google.com/apikey", envVar: "GEMINI_API_KEY" },
  deepseek: { name: "DeepSeek", keyPage: "https://platform.deepseek.com/api_keys", envVar: "DEEPSEEK_API_KEY" },
};

const EFFORT_LABELS: Record<string, string> = {
  none: "Off",
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra high",
  max: "Maximum",
};
export const EFFORT_LEVELS = Object.keys(EFFORT_LABELS);
export const effortLabel = (effort: string) => EFFORT_LABELS[effort] ?? effort;
