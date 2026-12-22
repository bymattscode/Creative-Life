/**
 * Pure, XSS-safe formatting helpers for Creative Life's Notion-style WYSIWYG notes.
 * Strictly allows semantic formatting tags only and strips all attributes/scripts.
 */

const ALLOWED_TAGS = new Set([
  "b",
  "strong",
  "i",
  "em",
  "h2",
  "h3",
  "p",
  "div",
  "br",
  "ul",
  "ol",
  "li",
  "blockquote",
]);

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function serializeSanitizedNode(node: Node): string {
  if (node.nodeType === 3) {
    return escapeHtml(node.textContent ?? "");
  }
  if (node.nodeType !== 1) {
    return "";
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  // Drop dangerous or non-content subtrees completely
  if (
    tag === "script" ||
    tag === "style" ||
    tag === "iframe" ||
    tag === "object" ||
    tag === "embed" ||
    tag === "svg"
  ) {
    return "";
  }

  if (tag === "br") {
    return "<br>";
  }

  let inner = "";
  for (const child of Array.from(el.childNodes)) {
    inner += serializeSanitizedNode(child);
  }

  // Normalize <h1> to <h2> so typography hierarchy stays consistent inside note sheet
  const normalizedTag = tag === "h1" ? "h2" : tag;

  if (ALLOWED_TAGS.has(normalizedTag)) {
    return `<${normalizedTag}>${inner}</${normalizedTag}>`;
  }

  // Unwrap disallowed tags (e.g. span, font, a) while keeping their safe text children
  return inner;
}

/**
 * Strictly sanitizes note HTML to a minimal allowlist with zero attributes or event handlers.
 */
export function sanitizeNoteHtml(rawHtml: string): string {
  if (!rawHtml) return "";

  if (typeof window !== "undefined" && typeof DOMParser !== "undefined") {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${rawHtml}</div>`, "text/html");
    const wrapper = doc.body.firstElementChild;
    if (!wrapper) return "";
    let out = "";
    for (const child of Array.from(wrapper.childNodes)) {
      out += serializeSanitizedNode(child);
    }
    return out;
  }

  // Hardened non-DOM SSR fallback: escape all raw HTML
  return escapeHtml(rawHtml);
}

function formatInlineMarkdown(escapedLine: string): string {
  return escapedLine
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

/**
 * Converts legacy markdown-lite note content into safe, clean WYSIWYG HTML.
 */
export function markdownToInitialHtml(plain: string): string {
  if (!plain || !plain.trim()) return "";

  const lines = plain.split(/\r?\n/);
  const parts: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      parts.push("</ul>");
      inList = false;
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      closeList();
      continue;
    }

    if (trimmed.startsWith("- ")) {
      if (!inList) {
        parts.push("<ul>");
        inList = true;
      }
      parts.push(
        `<li>${formatInlineMarkdown(escapeHtml(trimmed.slice(2)))}</li>`
      );
      continue;
    }

    closeList();

    if (trimmed.startsWith("## ")) {
      parts.push(
        `<h2>${formatInlineMarkdown(escapeHtml(trimmed.slice(3)))}</h2>`
      );
    } else if (trimmed.startsWith("# ")) {
      parts.push(
        `<h2>${formatInlineMarkdown(escapeHtml(trimmed.slice(2)))}</h2>`
      );
    } else if (trimmed.startsWith("> ")) {
      parts.push(
        `<blockquote>${formatInlineMarkdown(escapeHtml(trimmed.slice(2)))}</blockquote>`
      );
    } else {
      parts.push(`<p>${formatInlineMarkdown(escapeHtml(rawLine))}</p>`);
    }
  }

  closeList();
  return sanitizeNoteHtml(parts.join(""));
}

/**
 * Extracts clean plain text from sanitized HTML for search indexing and 1-line previews.
 */
export function htmlToPlainText(html: string): string {
  if (!html) return "";
  return html
    .replace(/<\/(p|div|h2|h3|li|blockquote)>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}
