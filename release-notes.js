// Release note cleanup and light markdown rendering for the releases page.
const BOILERPLATE_PARA_RE =
  /^\s*Auto-built from private source\b[^\n]*(?:\n(?![#\-*]|\d+\.)[^\n]*)*/i;
const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const GATEKEEPER_HEADING_RE = /macOS\s+Gatekeeper/i;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripMacGatekeeperSections(text) {
  const lines = text.split("\n");
  const kept = [];
  let skipping = false;
  for (const line of lines) {
    const heading = HEADING_RE.exec(line);
    if (heading) {
      if (GATEKEEPER_HEADING_RE.test(heading[2])) {
        skipping = true;
        continue;
      }
      skipping = false;
      kept.push(line);
      continue;
    }
    if (!skipping) kept.push(line);
  }
  return kept.join("\n");
}

function isMacInstallBoilerplate(block) {
  const trimmed = block.trim();
  if (!trimmed) return false;
  // Only free-standing paragraphs; leave headings, lists, quotes, and rules alone.
  if (/^(#{1,6}\s|[-*+]\s|\d+\.\s|>|```|---)/.test(trimmed)) return false;

  const lower = trimmed.toLowerCase();
  const mentionsUnsigned = /\bunsigned\b/.test(lower);
  const mentionsNotarized = /\bnotari[sz]ed\b/.test(lower);
  const mentionsPrivacy = /privacy\s*(?:&|and)\s*security|system settings/.test(lower);
  const mentionsRightClick = /right-click\s*(?:→|->|>)\s*open/.test(lower);
  const mentionsXattr = /\bxattr\b/.test(lower);
  const mentionsAdHoc = /\b(?:ad-hoc|ad hoc|adhoc)\b/.test(lower);
  const mentionsGatekeeper = /\bgatekeeper\b/.test(lower);
  const mentionsDamaged = /\bdamaged\b/.test(lower);
  const mentionsOpenAnyway = /\bopen anyway\b/.test(lower);
  const installContext = /first launch|first open|may require|may need|install/.test(lower);

  if (mentionsXattr) return true;
  if (
    mentionsAdHoc &&
    (mentionsGatekeeper ||
      mentionsNotarized ||
      mentionsDamaged ||
      mentionsOpenAnyway)
  ) {
    return true;
  }

  return (
    (mentionsUnsigned && mentionsNotarized) ||
    (mentionsOpenAnyway && mentionsPrivacy) ||
    (mentionsPrivacy && (mentionsUnsigned || mentionsRightClick)) ||
    (mentionsRightClick && installContext)
  );
}

function stripXattrCodeBlocks(text) {
  return text.replace(/```[^\n]*\n[\s\S]*?```/g, (block) =>
    /xattr/i.test(block) ? "" : block
  );
}

function stripMacInstallParagraphs(text) {
  return text
    .split(/\n{2,}/)
    .filter((block) => !isMacInstallBoilerplate(block))
    .join("\n\n");
}

function cleanReleaseNotes(raw) {
  if (!raw) return "";
  let text = String(raw).replace(/\r\n/g, "\n").trim();
  if (!text) return "";

  // Drop only the leading auto-built boilerplate; keep the rest of the release markdown.
  text = text.replace(BOILERPLATE_PARA_RE, "").replace(/^\s*\n+/, "").trim();
  text = stripMacGatekeeperSections(text);
  text = stripXattrCodeBlocks(text);
  text = stripMacInstallParagraphs(text);
  text = text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return text;
}

function inlineMarkdown(text) {
  let html = escapeHtml(text);
  html = html.replace(
    /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  // Bold before italics so ** wins over *
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<em>$1</em>");
  html = html.replace(/__([^_]+)__/g, "<strong>$1</strong>");
  html = html.replace(/(?<!_)_([^_\n]+)_(?!_)/g, "<em>$1</em>");
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  return html;
}

function renderMarkdownLite(raw) {
  const lines = raw.split("\n");
  const parts = [];
  let listType = null;

  function closeList() {
    if (listType) {
      parts.push(listType === "ol" ? "</ol>" : "</ul>");
      listType = null;
    }
  }

  for (const line of lines) {
    const heading = /^(#{1,4})\s+(.+)$/.exec(line);
    if (heading) {
      closeList();
      const level = Math.min(heading[1].length + 2, 6);
      parts.push(`<h${level} class="notes-h">${inlineMarkdown(heading[2])}</h${level}>`);
      continue;
    }

    if (/^---+\s*$/.test(line) || /^\*\*\*+\s*$/.test(line)) {
      closeList();
      parts.push('<hr class="notes-hr" />');
      continue;
    }

    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      closeList();
      parts.push(`<blockquote class="notes-quote">${inlineMarkdown(quote[1])}</blockquote>`);
      continue;
    }

    const ul = /^[-*+]\s+(.+)$/.exec(line);
    if (ul) {
      if (listType !== "ul") {
        closeList();
        parts.push('<ul class="notes-list">');
        listType = "ul";
      }
      parts.push(`<li>${inlineMarkdown(ul[1])}</li>`);
      continue;
    }

    const ol = /^\d+\.\s+(.+)$/.exec(line);
    if (ol) {
      if (listType !== "ol") {
        closeList();
        parts.push('<ol class="notes-list">');
        listType = "ol";
      }
      parts.push(`<li>${inlineMarkdown(ol[1])}</li>`);
      continue;
    }

    if (!line.trim()) {
      closeList();
      continue;
    }

    closeList();
    parts.push(`<p>${inlineMarkdown(line)}</p>`);
  }

  closeList();
  return parts.join("");
}
