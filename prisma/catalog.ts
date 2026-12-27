/**
 * Starting model list, checked in December 2026 against the providers' SDKs and
 * the models.dev and LiteLLM datasets. It only fills an empty list: afterwards
 * the admin dashboard is the source of truth. Prices are US dollars per million
 * tokens and only feed cost estimates.
 */
interface CatalogModel {
  providerId: "openai" | "gemini" | "deepseek";
  apiName: string;
  displayName: string;
  description: string;
  enabled: boolean;
  supportsVision: boolean;
  efforts: string[];
  defaultEffort: string;
  contextWindow: number;
  prices: [input: number, cachedInput: number, output: number];
}

const OPENAI = { providerId: "openai", supportsVision: true, contextWindow: 1_050_000 } as const;
const GEMINI = { providerId: "gemini", supportsVision: true, contextWindow: 1_048_576 } as const;
const DEEPSEEK = { providerId: "deepseek", contextWindow: 1_000_000 } as const;

/** Covers thinking and answer together; admins can raise it per model. */
export const DEFAULT_MAX_OUTPUT = 32_000;

export const CATALOG: CatalogModel[] = [
  {
    ...OPENAI,
    apiName: "gpt-6.2-sol",
    displayName: "GPT-6.2 Sol",
    description: "Strong all-rounder for everyday work and coding",
    enabled: true,
    efforts: ["low", "medium", "high", "xhigh", "max"],
    defaultEffort: "low",
    prices: [2, 0.1, 10],
  },
  {
    ...OPENAI,
    apiName: "gpt-6.1-terra",
    displayName: "GPT-6.1 Terra",
    description: "Fast, with clear and natural writing",
    enabled: true,
    efforts: ["low", "medium", "high"],
    defaultEffort: "low",
    prices: [1, 0.05, 5],
  },
  {
    ...OPENAI,
    apiName: "gpt-6-luna",
    displayName: "GPT-6 Luna",
    description: "Lowest cost, for short and simple tasks",
    enabled: true,
    efforts: ["none", "low", "medium", "high", "xhigh", "max"],
    defaultEffort: "none",
    prices: [0.1, 0.01, 0.5],
  },
  {
    // Flagships start disabled because every visitor would spend at their price.
    ...OPENAI,
    apiName: "gpt-6.3-astra",
    displayName: "GPT-6.3 Astra",
    description: "Flagship for the hardest problems",
    enabled: false,
    efforts: ["low", "medium", "high", "xhigh", "max"],
    defaultEffort: "medium",
    prices: [8, 0.4, 40],
  },
  {
    // Promotional half price ends on 31 December 2026; these are the standard rates.
    ...GEMINI,
    apiName: "gemini-3.8-flash",
    displayName: "Gemini 3.8 Flash",
    description: "Quick and capable, good with images and documents",
    enabled: true,
    efforts: ["low", "medium", "high"],
    defaultEffort: "low",
    prices: [1.5, 0.15, 7.5],
  },
  {
    ...GEMINI,
    apiName: "gemini-4-hydrogen",
    displayName: "Gemini 4 Hydrogen",
    description: "Everyday coding and multi-step work",
    enabled: true,
    efforts: ["low", "medium", "high", "xhigh"],
    defaultEffort: "low",
    prices: [1.5, 0.075, 7.5],
  },
  {
    ...GEMINI,
    apiName: "gemini-3.5-flash-lite",
    displayName: "Gemini 3.5 Flash Lite",
    description: "Fastest Gemini, for short tasks",
    enabled: true,
    efforts: ["minimal", "low", "medium", "high"],
    defaultEffort: "minimal",
    prices: [0.3, 0.03, 2.5],
  },
  {
    ...GEMINI,
    apiName: "gemini-4-carbon",
    displayName: "Gemini 4 Carbon",
    description: "Most capable Gemini, for research and difficult reasoning",
    enabled: false,
    efforts: ["low", "medium", "high"],
    defaultEffort: "medium",
    prices: [4, 0.2, 20],
  },
  {
    // DeepSeek bills half these rates outside peak hours, so costs are upper bounds.
    ...DEEPSEEK,
    apiName: "deepseek-flash",
    displayName: "DeepSeek Flash",
    description: "Low cost with visible reasoning, reads images",
    enabled: true,
    supportsVision: true,
    efforts: ["none", "low", "high", "max"],
    defaultEffort: "low",
    prices: [0.3, 0.006, 1.2],
  },
  {
    ...DEEPSEEK,
    apiName: "deepseek-v4-pro",
    displayName: "DeepSeek V4 Pro",
    description: "Deeper reasoning for maths, code and analysis",
    enabled: true,
    supportsVision: false,
    efforts: ["none", "low", "high", "max"],
    defaultEffort: "high",
    prices: [1.32, 0.044, 3.96],
  },
];
