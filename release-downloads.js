// Release list download buttons and release card rendering.
function groupByFamily(classified) {
  return FAMILY_ORDER.map((family) => ({
    family,
    label: FAMILY_LABELS[family],
    items: classified.filter((c) => c.family === family),
  })).filter((group) => group.items.length);
}

function renderDownloads(classified) {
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
          ? `<p class="fine fine--caveat">${MAC_NOTE_LINK}</p>`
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

  const downloads = renderDownloads(classified);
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
