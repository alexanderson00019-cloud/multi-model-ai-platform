import "server-only";
import { extractText, getDocumentProxy } from "unpdf";
import { AppError } from "@/lib/errors";
import { TEXT_EXTENSIONS } from "@/lib/uploads";
import { chunkPages, type Page } from "./ai/retrieval";

const MAX_PDF_PAGES = 600;
const MAX_TEXT_CHARS = 3_000_000;
const PDF_TIMEOUT_MS = 25_000;

export interface InspectedFile {
  kind: "image" | "document";
  /** Decided from the bytes, never from what the browser claimed. */
  mimeType: string;
}

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  signature.every((byte, index) => bytes[offset + index] === byte);

/** Identifies a file by its content. Anything unrecognised is refused. */
export function inspectFile(bytes: Uint8Array, filename: string): InspectedFile {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return { kind: "image", mimeType: "image/png" };
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { kind: "image", mimeType: "image/jpeg" };
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return { kind: "image", mimeType: "image/webp" };
  }
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return { kind: "document", mimeType: "application/pdf" };

  const extension = filename.toLowerCase().split(".").pop() ?? "";
  if ((TEXT_EXTENSIONS as readonly string[]).includes(extension) && decodeText(bytes) !== null) {
    return { kind: "document", mimeType: "text/plain" };
  }
  throw new AppError(
    "unsupported_file",
    415,
    `${safeFilename(filename)} is not a supported file. Use PNG, JPEG, WebP, PDF, or a text or code file.`,
  );
}

function decodeText(bytes: Uint8Array): string | null {
  if (bytes.includes(0)) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** Strips paths, control characters and direction overrides that can disguise a name. */
export function safeFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const clean = base
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069"<>|:*?]/g, "")
    .trim()
    .replace(/^\.+/, "");
  if (clean.length <= 120) return clean || "file";
  const extension = clean.match(/\.[A-Za-z0-9]{1,8}$/)?.[0] ?? "";
  return clean.slice(0, 120 - extension.length) + extension;
}

export interface ExtractedDocument {
  pageCount: number | null;
  textLength: number;
  chunks: { index: number; page: number | null; content: string }[];
}

export async function extractDocument(bytes: Uint8Array, mimeType: string): Promise<ExtractedDocument> {
  const pages: Page[] =
    mimeType === "application/pdf" ? await readPdf(bytes) : [{ number: null, text: decodeText(bytes) ?? "" }];

  const textLength = pages.reduce((sum, page) => sum + page.text.length, 0);
  if (!pages.some((page) => page.text.trim())) {
    throw new AppError(
      "no_text",
      422,
      mimeType === "application/pdf"
        ? "This PDF has no readable text; it is probably a scan. Upload the pages as images instead."
        : "This file is empty.",
    );
  }
  if (textLength > MAX_TEXT_CHARS)
    throw new AppError("too_large", 413, "This document has too much text. Split it into parts.");
  return { pageCount: mimeType === "application/pdf" ? pages.length : null, textLength, chunks: chunkPages(pages) };
}

async function readPdf(bytes: Uint8Array): Promise<Page[]> {
  const read = async () => {
    // pdf.js takes ownership of the buffer, so hand it a copy.
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    try {
      if (pdf.numPages > MAX_PDF_PAGES) {
        throw new AppError(
          "too_large",
          413,
          `This PDF has ${pdf.numPages} pages. The most allowed is ${MAX_PDF_PAGES}.`,
        );
      }
      const { text } = await extractText(pdf, { mergePages: false });
      return text.map((page, index) => ({ number: index + 1, text: page.replaceAll("\u0000", "") }));
    } finally {
      await pdf.loadingTask?.destroy?.();
    }
  };

  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new AppError("pdf_timeout", 422, "This PDF took too long to read.")),
      PDF_TIMEOUT_MS,
    );
  });
  try {
    return await Promise.race([read(), timeout]);
  } catch (error) {
    if (error instanceof AppError) throw error;
    const locked = error instanceof Error && /password/i.test(`${error.name} ${error.message}`);
    throw new AppError(
      "bad_pdf",
      422,
      locked
        ? "This PDF is password-protected. Remove the password and try again."
        : "This PDF is damaged or could not be read.",
    );
  } finally {
    clearTimeout(timer);
  }
}
