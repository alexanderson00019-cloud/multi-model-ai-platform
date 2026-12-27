export const ASSISTANT_IDS = ["general", "writing", "coding", "summarize", "translate", "documents"] as const;
export type AssistantId = (typeof ASSISTANT_IDS)[number];

export interface AssistantOption {
  key: string;
  label: string;
  /** The first choice is the default. */
  choices: { value: string; label: string }[];
}

export interface Assistant {
  id: AssistantId;
  name: string;
  tagline: string;
  placeholder: string;
  options: AssistantOption[];
  starters: string[];
  /** Opens the file picker prominently instead of starting from text. */
  wantsFile?: boolean;
}

const same = (...values: string[]) => values.map((value) => ({ value, label: value }));

export const LANGUAGES = [
  "English",
  "Arabic",
  "Bengali",
  "Chinese (Simplified)",
  "Chinese (Traditional)",
  "Czech",
  "Danish",
  "Dutch",
  "Finnish",
  "French",
  "German",
  "Greek",
  "Hebrew",
  "Hindi",
  "Hungarian",
  "Indonesian",
  "Italian",
  "Japanese",
  "Korean",
  "Malay",
  "Norwegian",
  "Persian",
  "Polish",
  "Portuguese",
  "Romanian",
  "Russian",
  "Spanish",
  "Swahili",
  "Swedish",
  "Tamil",
  "Thai",
  "Turkish",
  "Ukrainian",
  "Urdu",
  "Vietnamese",
];

export const ASSISTANTS: Record<AssistantId, Assistant> = {
  general: {
    id: "general",
    name: "Ask anything",
    tagline: "General knowledge, reasoning and conversation",
    placeholder: "Ask a question",
    options: [],
    starters: [
      "Explain how vaccines train the immune system",
      "What should I check before signing a flat lease?",
      "Compare solar and heat-pump water heating",
    ],
  },
  writing: {
    id: "writing",
    name: "Writing",
    tagline: "Draft, rewrite and polish text",
    placeholder: "Describe what to write, or paste text to improve",
    options: [
      {
        key: "task",
        label: "Task",
        choices: [
          { value: "draft", label: "Draft something new" },
          { value: "rewrite", label: "Rewrite my text" },
          { value: "proofread", label: "Fix grammar only" },
          { value: "shorten", label: "Make it shorter" },
          { value: "expand", label: "Expand it" },
        ],
      },
      { key: "tone", label: "Tone", choices: same("Neutral", "Friendly", "Formal", "Persuasive", "Direct", "Playful") },
      {
        key: "format",
        label: "Format",
        choices: same("Any format", "Email", "Article", "Report", "Social post", "Letter", "Speech"),
      },
    ],
    starters: [
      "Write an email asking a supplier to move our delivery to Friday",
      "Draft a short bio for a conference speaker page",
      "Write a polite reply declining an invitation",
    ],
  },
  coding: {
    id: "coding",
    name: "Coding",
    tagline: "Write, debug, review and explain code",
    placeholder: "Describe the problem, or paste code",
    options: [
      {
        key: "task",
        label: "Task",
        choices: [
          { value: "build", label: "Write code" },
          { value: "debug", label: "Find a bug" },
          { value: "review", label: "Review code" },
          { value: "explain", label: "Explain code" },
          { value: "tests", label: "Write tests" },
        ],
      },
      {
        key: "language",
        label: "Language",
        choices: same(
          "Detect",
          "TypeScript",
          "JavaScript",
          "Python",
          "Java",
          "C#",
          "C++",
          "Go",
          "Rust",
          "PHP",
          "Ruby",
          "Swift",
          "Kotlin",
          "SQL",
          "Shell",
        ),
      },
    ],
    starters: [
      "Write a function that groups dates into weeks starting on Monday",
      "Explain what this regular expression does: ^(?=.*\\d).{8,}$",
      "Write a SQL query that finds customers with no orders this year",
    ],
  },
  summarize: {
    id: "summarize",
    name: "Summarise",
    tagline: "Condense articles, notes and documents",
    placeholder: "Paste text, or attach a document",
    options: [
      {
        key: "length",
        label: "Length",
        choices: [
          { value: "short", label: "A few sentences" },
          { value: "medium", label: "A few paragraphs" },
          { value: "detailed", label: "Detailed" },
        ],
      },
      {
        key: "format",
        label: "Format",
        choices: [
          { value: "prose", label: "Prose" },
          { value: "bullets", label: "Bullet points" },
          { value: "actions", label: "Decisions and action items" },
        ],
      },
    ],
    starters: [],
    wantsFile: true,
  },
  translate: {
    id: "translate",
    name: "Translate",
    tagline: "Translate between languages, keeping tone and layout",
    placeholder: "Paste the text to translate",
    options: [
      { key: "target", label: "Translate to", choices: same(...LANGUAGES) },
      { key: "source", label: "From", choices: same("Detect language", ...LANGUAGES) },
      { key: "register", label: "Formality", choices: same("Match the original", "Formal", "Informal") },
    ],
    starters: [],
  },
  documents: {
    id: "documents",
    name: "Documents",
    tagline: "Ask questions about PDFs and text files",
    placeholder: "Attach a document, then ask about it",
    options: [
      {
        key: "grounding",
        label: "Answer from",
        choices: [
          { value: "strict", label: "The document only" },
          { value: "open", label: "Document and general knowledge" },
        ],
      },
    ],
    starters: [],
    wantsFile: true,
  },
};

export const ASSISTANT_LIST = ASSISTANT_IDS.map((id) => ASSISTANTS[id]);

/** Keeps known options with allowed values and fills in the rest with defaults. */
export function normalizeOptions(id: AssistantId, raw: unknown): Record<string, string> {
  const input = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(
    ASSISTANTS[id].options.map((option) => {
      const chosen = option.choices.find((choice) => choice.value === input[option.key]);
      return [option.key, (chosen ?? option.choices[0]).value];
    }),
  );
}
