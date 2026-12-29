import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ExampleTurn } from "@/lib/examples";

const components: Components = {
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow">
      {children}
    </a>
  ),
  // Remote images could leak data through their address.
  img: ({ alt }) => <>{alt}</>,
};

/** One message. Raw HTML is shown as text, never run. */
export function Turn({ turn, speaker }: { turn: ExampleTurn; speaker: string }) {
  if (turn.role === "user") {
    return (
      <li className="flex justify-end">
        <span className="sr-only">Visitor: </span>
        <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-accent-tint px-4 py-2.5">
          {turn.text}
        </p>
      </li>
    );
  }
  return (
    <li className="max-w-[92%]">
      <p className="mb-1 text-[13px] font-semibold text-muted">{speaker}</p>
      <div className="prose">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {turn.text}
        </ReactMarkdown>
      </div>
    </li>
  );
}

export function Transcript({ turns, speaker, label }: { turns: ExampleTurn[]; speaker: string; label: string }) {
  return (
    <ol aria-label={label} className="space-y-5">
      {turns.map((turn, index) => (
        <Turn key={index} turn={turn} speaker={speaker} />
      ))}
    </ol>
  );
}
