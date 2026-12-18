const RELEASES_API =
  "https://api.github.com/repos/advtage/advtage.github.io/releases?per_page=100";
const RELEASES_GITHUB =
  "https://github.com/advtage/advtage.github.io/releases";
const SIG_RE = /\.sig$/i;
const OS_ICONS = window.ADVTAGE_OS_ICONS || {};

const PLATFORM_SPECS = [
  {
    id: "windows",
    family: "windows",
    label: "x64",
    test: (name) => /Advtage_.*_x64-setup\.exe$/i.test(name),
  },
  {
    id: "mac-arm",
    family: "mac",
    label: "Apple Silicon",
    test: (name) => /Advtage_.*_aarch64\.dmg$/i.test(name),
  },
  {
    id: "mac-intel",
    family: "mac",
    label: "Intel",
    test: (name) => /Advtage_.*_x64\.dmg$/i.test(name),
  },
  {
    id: "linux-appimage",
    family: "linux",
    label: "AppImage",
    test: (name) => /Advtage_.*_amd64\.AppImage$/i.test(name),
  },
  {
    id: "linux-deb",
    family: "linux",
    label: ".deb",
    test: (name) => /Advtage_.*_amd64\.deb$/i.test(name),
  },
];

const FAMILY_ORDER = ["windows", "mac", "linux"];
const FAMILY_LABELS = {
  windows: "Windows",
  mac: "Mac",
  linux: "Linux",
};

const BOILERPLATE_PARA_RE =
  /^\s*Auto-built from private source\b[^\n]*(?:\n(?![#\-*]|\d+\.)[^\n]*)*/i;
const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const GATEKEEPER_HEADING_RE = /macOS\s+Gatekeeper/i;
const MAC_INSTALL_NOTE =
  "Unsigned build. First launch: right-click → Open, or allow it in System Settings → Privacy & Security.";
const MAC_ADHOC_NOTE_BEFORE =
  "Ad-hoc signed, not notarized. If macOS says Advtage is damaged, drag it into Applications, run ";
const MAC_ADHOC_COMMAND = "xattr -cr /Applications/Advtage.app";
const MAC_ADHOC_NOTE_AFTER =
  " in Terminal, then open it again. You can also use Open Anyway in System Settings → Privacy & Security.";

document.getElementById("year").textContent = String(new Date().getFullYear());

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function macNoteIsAdHoc(body) {
  return /ad-hoc|ad hoc|adhoc|xattr/i.test(String(body || ""));
}

function macInstallNoteHtml(body) {
  if (macNoteIsAdHoc(body)) {
    return (
      escapeHtml(MAC_ADHOC_NOTE_BEFORE) +
      "<code>" +
      escapeHtml(MAC_ADHOC_COMMAND) +
      "</code>" +
      escapeHtml(MAC_ADHOC_NOTE_AFTER)
    );
  }
  return escapeHtml(MAC_INSTALL_NOTE);
}

function rateLimitInfo(res) {
  if (res.status !== 403 && res.status !== 429) return null;
  if (
    res.headers.get("x-ratelimit-remaining") !== "0" &&
    res.status !== 429
  ) {
    return null;
  }
  let resetText = "";
  const reset = res.headers.get("x-ratelimit-reset");
  if (reset) {
    const sec = Number(reset);
    if (!Number.isNaN(sec)) {
      resetText = new Date(sec * 1000).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      });
    }
  } else {
    const retryAfter = res.headers.get("retry-after");
    if (retryAfter) {
      const sec = Number(retryAfter);
      if (!Number.isNaN(sec)) {
        resetText = new Date(Date.now() + sec * 1000).toLocaleTimeString([], {
          hour: "numeric",
          minute: "2-digit",
        });
      }
    }
  }
  return { resetText };
}

function formatVersion(tagName, fallbackName) {
  const fromTag = (tagName || "").replace(/^app-v/, "");
  if (fromTag) return fromTag;
  return (fallbackName || "").replace(/^Advtage\s*v?/i, "") || "Unknown";
}

function formatDate(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

function classifyAssets(assets) {
  const list = assets || [];
  const found = [];
  for (const spec of PLATFORM_SPECS) {
    const asset = list.find(
      (a) =>
        !SIG_RE.test(a.name) &&
        !/^latest\.json$/i.test(a.name) &&
        spec.test(a.name)
    );
    if (asset) found.push({ ...spec, asset });
  }
  return found;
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

function groupByFamily(classified) {
  return FAMILY_ORDER.map((family) => ({
    family,
    label: FAMILY_LABELS[family],
    items: classified.filter((c) => c.family === family),
  })).filter((group) => group.items.length);
}

function renderDownloads(classified, body) {
  if (!classified.length) {
    return `<p class="release__downloads-empty">This release has no installers attached.</p>`;
  }

  const sections = groupByFamily(classified)
    .map(({ family, label, items }) => {
      const buttons = items
        .map(({ label: option, asset, family: f }) => {
          const icon = OS_ICONS[f] || "";
          return `<a class="btn btn--download" href="${escapeHtml(asset.browser_download_url)}" aria-label="Download for ${escapeHtml(FAMILY_LABELS[f] || f)} (${escapeHtml(option)})">${icon}<span class="btn__label">${escapeHtml(option)}</span></a>`;
        })
        .join("");
      const note =
        family === "mac"
          ? `<p class="fine fine--caveat">${macInstallNoteHtml(body)}</p>`
          : "";
      return `<section class="dl-section" data-os="${family}" aria-label="${escapeHtml(label)}">
  <h3 class="dl-section__title">${escapeHtml(label)}</h3>
  <div class="dl-section__btns">${buttons}</div>
  ${note}
</section>`;
    })
    .join("");

  return `<div class="release__downloads">${sections}</div>`;
}

function renderRelease(release, isLatest) {
  const version = formatVersion(release.tag_name, release.name);
  const title = escapeHtml(release.name || `Advtage v${version}`);
  const published = formatDate(release.published_at || release.created_at);
  const notesText = cleanReleaseNotes(release.body || "");
  const classified = classifyAssets(release.assets);

  const metaParts = [];
  if (isLatest) metaParts.push('<span class="release__flag release__flag--latest">Latest</span>');
  if (release.prerelease) {
    metaParts.push('<span class="release__flag">Pre-release</span>');
  }
  if (published) {
    metaParts.push(
      `<time datetime="${escapeHtml(release.published_at || release.created_at)}">${escapeHtml(published)}</time>`
    );
  }
  metaParts.push(`<span>v${escapeHtml(version)}</span>`);
  if (classified.length) {
    const platformNames = [...new Set(classified.map((c) => {
      if (c.family === "mac") return "Mac";
      if (c.family === "linux") return "Linux";
      return "Windows";
    }))];
    metaParts.push(`<span>${escapeHtml(platformNames.join(" · "))}</span>`);
    const totalDownloads = classified.reduce(
      (sum, item) => sum + (Number(item.asset.download_count) || 0),
      0
    );
    metaParts.push(
      `<span>${escapeHtml(totalDownloads)} installer download${totalDownloads === 1 ? "" : "s"}</span>`
    );
  }

  const notes = notesText
    ? `<div class="release__notes">${renderMarkdownLite(notesText)}</div>`
    : `<p class="release__notes release__notes--empty">No patch notes for this release.</p>`;

  const downloads = renderDownloads(classified, release.body);
  const githubFallback = classified.length
    ? ""
    : `<a class="actions__alt" href="${escapeHtml(release.html_url)}" target="_blank" rel="noopener noreferrer">See this release's files on GitHub</a>`;

  return `
    <article class="release">
      <header class="release__head">
        <div class="release__titles">
          <h2 class="release__title">${title}</h2>
          <p class="release__meta">${metaParts.join('<span class="mid" aria-hidden="true">•</span>')}</p>
        </div>
        <div class="release__actions">
          ${downloads}
          ${githubFallback}
        </div>
      </header>
      ${notes}
    </article>
  `;
}

async function loadReleases() {
  const root = document.getElementById("releases-list");

  try {
    const res = await fetch(RELEASES_API, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) {
      const rl = rateLimitInfo(res);
      const e = new Error(`release fetch failed (${res.status})`);
      e.kind = rl ? "rate" : "http";
      e.resetText = rl ? rl.resetText : "";
      throw e;
    }

    const releases = (await res.json()).filter((release) => !release.draft);
    if (!releases.length) {
      root.innerHTML = `
        <p class="releases__status">No public releases yet. Check back soon, or watch the GitHub page for the first build.</p>
        <p class="releases__fallback">
          <a class="actions__alt" href="${RELEASES_GITHUB}" target="_blank" rel="noopener noreferrer">Browse every release on GitHub</a>
        </p>
      `;
      return;
    }

    const latestStableIndex = releases.findIndex((release) => !release.prerelease);

    root.removeAttribute("role");
    root.removeAttribute("aria-live");
    root.innerHTML = releases
      .map((release, index) => renderRelease(release, index === latestStableIndex))
      .join("");
  } catch (err) {
    console.warn(err);
    const message = err && err.kind === "rate"
      ? `<p class="releases__status releases__status--error">GitHub's limit on API requests from your network has been reached${err.resetText ? `; it resets at ${escapeHtml(err.resetText)}` : ""}. The list will load again after that.</p>`
      : `<p class="releases__status releases__status--error">Couldn't reach GitHub to load the release list. Check your connection and reload the page.</p>`;
    root.innerHTML = `
      ${message}
      <p class="releases__fallback">
        <a class="actions__alt" href="${RELEASES_GITHUB}" target="_blank" rel="noopener noreferrer">Browse every release on GitHub</a>
      </p>
    `;
  }
}

loadReleases();
