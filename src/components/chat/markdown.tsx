"use client";

import { Check, Copy } from "lucide-react";
import { Children, isValidElement, memo, useRef, useState, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";

export function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1_600);
    } catch {
      toast.error("Your browser blocked copying. Select the text and copy it instead.");
    }
  };
  return { copied, copy };
}

const LANGUAGE_NAMES: Record<string, string> = {
  js: "JavaScript",
  javascript: "JavaScript",
  jsx: "JSX",
  ts: "TypeScript",
  typescript: "TypeScript",
  tsx: "TSX",
  py: "Python",
  python: "Python",
  sh: "Shell",
  bash: "Shell",
  shell: "Shell",
  json: "JSON",
  html: "HTML",
  css: "CSS",
  sql: "SQL",
  go: "Go",
  rust: "Rust",
  rs: "Rust",
  java: "Java",
  csharp: "C#",
  cs: "C#",
  cpp: "C++",
  c: "C",
  php: "PHP",
  ruby: "Ruby",
  yaml: "YAML",
  yml: "YAML",
  markdown: "Markdown",
  md: "Markdown",
  diff: "Diff",
  swift: "Swift",
  kotlin: "Kotlin",
  xml: "XML",
};

function CodeBlock({ children }: { children?: ReactNode }) {
  const block = useRef<HTMLPreElement>(null);
  const { copied, copy } = useCopy();
  const code = Children.toArray(children)[0];
  const className = isValidElement<{ className?: string }>(code) ? code.props.className : undefined;
  const language = className?.match(/language-([\w+#-]+)/)?.[1];

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-line bg-(--code-bg)">
      <div className="flex h-10 items-center justify-between border-b border-line pl-4 pr-1.5 text-[13px] text-muted">
        <span>{language ? (LANGUAGE_NAMES[language] ?? language) : "Code"}</span>
        <button
          type="button"
          onClick={() => void copy(block.current?.textContent ?? "")}
          className="flex items-center gap-1.5 rounded-md px-2 py-1 font-medium hover:bg-hover hover:text-ink"
        >
          {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
          <span aria-live="polite">{copied ? "Copied" : "Copy code"}</span>
        </button>
      </div>
      <pre
        ref={block}
        tabIndex={0}
        className="overflow-x-auto p-4 font-mono text-[13.5px] leading-relaxed [overflow-wrap:normal]"
      >
        {children}
      </pre>
    </div>
  );
}

const components: Components = {
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow">
      {children}
    </a>
  ),
  // Remote images could leak data through their address, so they become links.
  img: ({ src, alt }) =>
    typeof src === "string" && src ? (
      <a href={src} target="_blank" rel="noopener noreferrer nofollow">
        {alt || "Image link"}
      </a>
    ) : null,
  table: ({ children }) => (
    <div className="my-4 overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
};

/** Raw HTML in a reply is shown as text, never run. */
export const Markdown = memo(function Markdown({ children }: { children: string }) {
  return (
    <div className="prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { detect: false }]]}
        components={components}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
});
