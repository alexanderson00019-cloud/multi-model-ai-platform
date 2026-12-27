"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSWRConfig } from "swr";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog, type Confirmation } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/fields";
import { api, errorText } from "@/lib/api";

interface Prompt {
  id: string;
  title: string;
  content: string;
}

export function PromptLibrary({ prompts }: { prompts: Prompt[] }) {
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const [editing, setEditing] = useState<Prompt | "new" | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const refresh = () => {
    router.refresh();
    // The chat's instruction dialog keeps its own copy of this list.
    void mutate("/api/prompts");
  };

  return (
    <>
      <div className="flex items-start justify-between gap-6">
        <p className="max-w-prose text-sm text-muted">
          System prompts you use often. Pick one from the instructions button at the top right of any chat.
        </p>
        <Button variant="primary" onClick={() => setEditing("new")}>
          <Plus /> New prompt
        </Button>
      </div>
      {prompts.length > 0 ? (
        <ul className="mt-4 divide-y divide-line">
          {prompts.map((prompt) => (
            <li key={prompt.id} className="flex items-start gap-4 py-4">
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-semibold tracking-normal">{prompt.title}</h2>
                <p className="mt-0.5 line-clamp-2 text-sm text-muted">{prompt.content}</p>
              </div>
              <div className="flex gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Edit ${prompt.title}`}
                  onClick={() => setEditing(prompt)}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Delete ${prompt.title}`}
                  onClick={() =>
                    setConfirmation({
                      title: "Delete this prompt?",
                      description: `Chats that already use “${prompt.title}” keep their copy.`,
                      action: "Delete prompt",
                      run: async () => {
                        await api("DELETE", `/api/prompts/${prompt.id}`);
                        refresh();
                      },
                    })
                  }
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 rounded-xl bg-sunken px-5 py-8 text-center text-sm text-muted">No saved prompts yet.</p>
      )}
      {editing && (
        <PromptDialog prompt={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={refresh} />
      )}
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </>
  );
}

function PromptDialog({
  prompt,
  onClose,
  onSaved,
}: {
  prompt: Prompt | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(prompt?.title ?? "");
  const [content, setContent] = useState(prompt?.content ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (prompt) await api("PATCH", `/api/prompts/${prompt.id}`, { title, content });
      else await api("POST", "/api/prompts", { title, content });
      onSaved();
      onClose();
    } catch (caught) {
      setError(errorText(caught));
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={prompt ? "Edit prompt" : "New prompt"}>
      <form onSubmit={save} className="space-y-5">
        <Field label="Name">
          {(props) => (
            <Input
              {...props}
              required
              maxLength={80}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          )}
        </Field>
        <Field label="Prompt" error={error}>
          {(props) => (
            <Textarea
              {...props}
              required
              rows={9}
              maxLength={20_000}
              value={content}
              onChange={(event) => setContent(event.target.value)}
            />
          )}
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>
            Save prompt
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
