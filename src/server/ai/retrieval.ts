import { estimateTokens } from "./tokens";

export interface Page {
  number: number | null;
  text: string;
}

export interface Chunk {
  attachmentId: string;
  index: number;
  page: number | null;
  content: string;
}

export interface SourceDocument {
  id: string;
  filename: string;
  pageCount: number | null;
  chunks: Chunk[];
}

const CHUNK_CHARS = 1_600;

/** Splits text near paragraph, line or sentence ends, never across pages. */
export function chunkPages(pages: Page[]) {
  const chunks: { index: number; page: number | null; content: string }[] = [];
  for (const page of pages) {
    let rest = page.text.replace(/\r\n?/g, "\n");
    while (rest.length > CHUNK_CHARS) {
      const window = rest.slice(0, CHUNK_CHARS);
      const floor = CHUNK_CHARS * 0.5;
      const cut =
        [
          window.lastIndexOf("\n\n") + 2,
          window.lastIndexOf("\n") + 1,
          window.lastIndexOf(". ") + 2,
          window.lastIndexOf(" ") + 1,
        ].find((position) => position > floor) ?? CHUNK_CHARS;
      chunks.push({ index: chunks.length, page: page.number, content: rest.slice(0, cut) });
      rest = rest.slice(cut);
    }
    if (rest.trim()) chunks.push({ index: chunks.length, page: page.number, content: rest });
  }
  return chunks;
}

const STOPWORDS = new Set(
  "a an and are as at be but by can did do does for from has have how i in is it its me my of on or our please so tell that the their them then there these they this to us was we were what when where which who why will with would you your about document file pdf text summarize summarise summary explain describe overview main key points".split(
    " ",
  ),
);

/** Words for most scripts, character pairs for CJK, which has no spaces. */
export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  for (const word of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(word)) {
      if (word.length === 1) tokens.push(word);
      for (let i = 0; i < word.length - 1; i++) tokens.push(word.slice(i, i + 2));
    } else if (word.length > 1 || /\d/.test(word)) {
      // Light plural folding so "invoices" finds "invoice".
      tokens.push(word.length > 4 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word);
    }
  }
  return tokens;
}

/** Okapi BM25 over the document's sections. Returns one score per chunk. */
export function bm25(chunks: Pick<Chunk, "content">[], query: string): number[] {
  const terms = [...new Set(tokenize(query))].filter((term) => !STOPWORDS.has(term));
  if (!terms.length || !chunks.length) return chunks.map(() => 0);
  const wanted = new Set(terms);
  const documents = chunks.map((chunk) => {
    const counts = new Map<string, number>();
    const tokens = tokenize(chunk.content);
    for (const token of tokens) if (wanted.has(token)) counts.set(token, (counts.get(token) ?? 0) + 1);
    return { counts, length: tokens.length };
  });
  const average = documents.reduce((sum, d) => sum + d.length, 0) / documents.length || 1;
  const idf = new Map(
    terms.map((term) => {
      const containing = documents.filter((d) => d.counts.has(term)).length;
      return [term, Math.log(1 + (documents.length - containing + 0.5) / (containing + 0.5))];
    }),
  );
  return documents.map(({ counts, length }) => {
    let score = 0;
    for (const [term, count] of counts) {
      score += (idf.get(term)! * count * 2.2) / (count + 1.2 * (0.25 + (0.75 * length) / average));
    }
    return score;
  });
}

export interface DocumentContext {
  text: string;
  /** False when only excerpts fit. */
  complete: boolean;
  usedSections: number;
  totalSections: number;
}

/**
 * Everything when it fits. Otherwise the sections that best match the question
 * plus each document's opening; for broad requests such as "summarise this",
 * where no section matches better than another, an even spread.
 */
export function selectDocumentText(
  documents: SourceDocument[],
  question: string,
  tokenBudget: number,
): DocumentContext {
  const all = documents.flatMap((document) => document.chunks);
  const sizes = new Map(all.map((chunk) => [chunk, estimateTokens(chunk.content) + 12]));
  const total = all.reduce((sum, chunk) => sum + sizes.get(chunk)!, 0);
  if (total <= tokenBudget) {
    return { text: render(documents, null), complete: true, usedSections: all.length, totalSections: all.length };
  }

  const scores = bm25(all, question);
  const matches = all.map((chunk, i) => ({ chunk, score: scores[i] })).filter((entry) => entry.score > 0);
  const order: Chunk[] = documents.flatMap((document) => document.chunks.slice(0, 1));
  order.push(...matches.sort((a, b) => b.score - a.score).map((entry) => entry.chunk));
  if (matches.length < 5) order.push(...evenOrder(all));

  const chosen = new Set<Chunk>();
  let used = 0;
  for (const chunk of order) {
    if (chosen.has(chunk)) continue;
    const size = sizes.get(chunk)!;
    if (used + size > tokenBudget) continue;
    chosen.add(chunk);
    used += size;
  }
  return { text: render(documents, chosen), complete: false, usedSections: chosen.size, totalSections: all.length };
}

/** Halves, then quarters, then eighths, so any prefix covers the whole range. */
function evenOrder<T>(items: T[]): T[] {
  const result: T[] = [];
  const seen = new Set<number>();
  for (let parts = 2; result.length < items.length; parts *= 2) {
    for (let i = 0; i < parts; i++) {
      const index = Math.floor((i * items.length) / parts);
      if (!seen.has(index)) {
        seen.add(index);
        result.push(items[index]);
      }
    }
  }
  return result;
}

function render(documents: SourceDocument[], chosen: Set<Chunk> | null): string {
  return documents
    .map((document) => {
      let body = "";
      let page: number | null = null;
      let previous = -1;
      for (const chunk of document.chunks) {
        if (chosen && !chosen.has(chunk)) continue;
        if (chosen && chunk.index !== previous + 1) body += "\n[…]\n";
        if (chunk.page !== null && chunk.page !== page) {
          page = chunk.page;
          body += `\n[Page ${page}]\n`;
        }
        // A document cannot close its own tag and pose as the user.
        body += chunk.content.replace(/<(\/?)document/gi, "‹$1document");
        previous = chunk.index;
      }
      const name = document.filename.replace(/"/g, "'");
      const pages = document.pageCount ? ` pages="${document.pageCount}"` : "";
      return `<document name="${name}"${pages}${chosen ? ' excerpts="true"' : ""}>\n${body.trim()}\n</document>`;
    })
    .join("\n\n");
}
