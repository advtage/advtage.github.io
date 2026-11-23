const RELEASES_API =
  "https://api.github.com/repos/advtage/advtage.github.io/releases/latest";
const RELEASES_LATEST =
  "https://github.com/advtage/advtage.github.io/releases/latest";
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

document.getElementById("year").textContent = String(new Date().getFullYear());

function classifyAssets(assets) {
  const found = [];
  for (const spec of PLATFORM_SPECS) {
    const asset = (assets || []).find(
      (a) =>
        !SIG_RE.test(a.name) &&
        !/^latest\.json$/i.test(a.name) &&
        spec.test(a.name)
    );
    if (asset) found.push({ ...spec, asset });
  }
  return found;
}

function downloadButtonHtml(href, label, family) {
  const icon = OS_ICONS[family] || "";
  return `<a class="btn btn--download" href="${href}" aria-label="Download for ${FAMILY_LABELS[family] || family} (${label})">${icon}<span class="btn__label">${label}</span></a>`;
}

function groupByFamily(classified) {
  return FAMILY_ORDER.map((family) => ({
    family,
    label: FAMILY_LABELS[family],
    items: classified.filter((c) => c.family === family),
  })).filter((group) => group.items.length);
}

function renderDownloadButtons(classified) {
  const root = document.getElementById("download-row");
  if (!root) return;

  if (!classified.length) {
    root.innerHTML = `<a class="btn" id="download-btn" href="${RELEASES_LATEST}">Download the latest release</a>`;
    return;
  }

  root.innerHTML = groupByFamily(classified)
    .map(({ family, label, items }) => {
      const buttons = items
        .map(({ label: option, asset, family: f }) =>
          downloadButtonHtml(asset.browser_download_url, option, f)
        )
        .join("");
      return `<section class="dl-section" data-os="${family}" aria-label="${label}">
  <h2 class="dl-section__title">${label}</h2>
  <div class="dl-section__btns">${buttons}</div>
</section>`;
    })
    .join("");
}

async function wireDownload() {
  const versionLine = document.getElementById("version-line");
  const caveat = document.getElementById("mac-caveat");
  try {
    const res = await fetch(RELEASES_API, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) throw new Error("release fetch failed");
    const data = await res.json();
    const classified = classifyAssets(data.assets);
    const version = (data.tag_name || "").replace(/^app-v/, "") || data.name || "";
    const hasMac = classified.some((c) => c.family === "mac");
    const bits = [];
    if (classified.some((c) => c.family === "windows")) bits.push("Windows");
    if (hasMac) bits.push("Mac");
    if (classified.some((c) => c.family === "linux")) bits.push("Linux");

    renderDownloadButtons(classified);

    versionLine.textContent = version
      ? bits.length
        ? `Latest: v${version} • ${bits.join(" · ")}`
        : `Latest: v${version}`
      : "Latest public build";

    if (caveat) caveat.hidden = !hasMac;
  } catch (err) {
    console.warn(err);
    renderDownloadButtons([]);
    versionLine.textContent = "Open latest release on GitHub";
    if (caveat) caveat.hidden = true;
  }
}

wireDownload();
