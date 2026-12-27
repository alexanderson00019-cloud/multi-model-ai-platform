import { AppError } from "@/lib/errors";
import { PROVIDERS, type ProviderId } from "@/lib/providers";

export type ProviderErrorCode =
  | "provider_auth"
  | "provider_quota"
  | "provider_rate_limit"
  | "provider_overloaded"
  | "provider_timeout"
  | "provider_network"
  | "provider_model_missing"
  | "provider_context_length"
  | "provider_filtered"
  | "provider_rejected"
  | "provider_unknown";

/** A failure from an AI provider, with a message fit for users and a detail for the log. */
export class ProviderError extends AppError {
  constructor(
    readonly provider: ProviderId,
    code: ProviderErrorCode,
    readonly upstreamStatus: number | undefined,
    /** Raw upstream text. Goes through redact() before it is stored; never sent to the browser. */
    readonly detail: string,
    ownKey: boolean,
  ) {
    super(code, HTTP_STATUS[code], userMessage(provider, code, ownKey));
    this.name = "ProviderError";
  }
}

const HTTP_STATUS: Record<ProviderErrorCode, number> = {
  provider_auth: 502,
  provider_quota: 502,
  provider_rate_limit: 429,
  provider_overloaded: 503,
  provider_timeout: 504,
  provider_network: 502,
  provider_model_missing: 502,
  provider_context_length: 400,
  provider_filtered: 400,
  provider_rejected: 502,
  provider_unknown: 502,
};

function userMessage(provider: ProviderId, code: ProviderErrorCode, ownKey: boolean): string {
  const name = PROVIDERS[provider].name;
  switch (code) {
    case "provider_auth":
      return ownKey
        ? `${name} did not accept your API key. Check it in Settings → API keys.`
        : `${name} did not accept this site's API key. Try another model, or tell the administrator.`;
    case "provider_quota":
      return ownKey
        ? `Your ${name} account is out of credit. Top it up, or choose another model.`
        : `This site's ${name} account is out of credit. Try another model, or tell the administrator.`;
    case "provider_rate_limit":
      return `${name} is limiting requests right now. Wait a moment and try again, or switch models.`;
    case "provider_overloaded":
      return `${name} is overloaded right now. Try again shortly, or switch models.`;
    case "provider_timeout":
      return `${name} took too long to answer. Try again, or lower the thinking level.`;
    case "provider_network":
      return `Could not reach ${name}. Try again in a moment.`;
    case "provider_model_missing":
      return `${name} does not offer this model to the current API key. Choose another model.`;
    case "provider_context_length":
      return "This conversation is too long for the model. Start a new chat, or clear the context.";
    case "provider_filtered":
      return `${name} declined to answer because of its content policy.`;
    case "provider_rejected":
      return `${name} rejected the request. The model's settings may need an administrator's attention.`;
    default:
      return `${name} returned an unexpected error. Try again, or switch models.`;
  }
}

interface ErrorFacts {
  status?: number;
  message: string;
  /** Provider-specific code or type strings. */
  tags: string;
  name: string;
}

function readFacts(error: unknown): ErrorFacts {
  if (typeof error !== "object" || error === null) return { message: String(error), tags: "", name: "" };
  const e = error as Record<string, unknown>;
  const cause = e.cause as { code?: string; message?: string } | undefined;
  return {
    status: typeof e.status === "number" ? e.status : undefined,
    message: [e.message, cause?.message].filter(Boolean).join(" · ") || "Unknown error",
    tags: [e.code, e.type, cause?.code]
      .filter((v) => typeof v === "string")
      .join(" ")
      .toLowerCase(),
    name: String(e.name ?? ""),
  };
}

export function classifyError(error: unknown): { code: ProviderErrorCode; status?: number; detail: string } {
  const { status, message, tags, name } = readFacts(error);
  const text = `${message} ${tags}`.toLowerCase();
  const as = (code: ProviderErrorCode) => ({ code, status, detail: message });

  if (/timeout|timedout|etimedout/i.test(name) || /timed? ?out|etimedout|und_err_headers_timeout/.test(text)) {
    if (!status || status === 408 || status === 504) return as("provider_timeout");
  }
  // Billing problems hide behind 400, 402, 403 and 429 depending on the provider.
  if (status === 402 || /insufficient[_ ](quota|balance)|exceeded your current quota|billing/.test(text)) {
    return as("provider_quota");
  }
  // Gemini reports a bad key as 400 INVALID_ARGUMENT.
  if (status === 401 || /api key not valid|api_key_invalid|invalid[_ ]api[_ ]key|incorrect api key/.test(text)) {
    return as("provider_auth");
  }
  if (/context[_ ]length|maximum context|too many tokens|token count.*exceeds|prompt is too long/.test(text)) {
    return as("provider_context_length");
  }
  if (/content[_ ]policy|content[_ ]filter|safety|content exists risk/.test(text) && status !== 500) {
    return as("provider_filtered");
  }
  if (status === 403) return as("provider_auth");
  if (status === 404) return as("provider_model_missing");
  if (status === 429) return as("provider_rate_limit");
  if (status === 503 || status === 529 || /overloaded|server_overloaded/.test(text)) return as("provider_overloaded");
  if (status && status >= 500) return as("provider_overloaded");
  if (status && status >= 400) return as("provider_rejected");
  if (/fetch failed|connection error|econn|enotfound|eai_again|socket|network/.test(text))
    return as("provider_network");
  return as("provider_unknown");
}

export function toProviderError(provider: ProviderId, error: unknown, ownKey: boolean): ProviderError {
  if (error instanceof ProviderError) return error;
  const { code, status, detail } = classifyError(error);
  return new ProviderError(provider, code, status, detail, ownKey);
}
