const RELEASES_API =
  "https://api.github.com/repos/advtage/advtage.github.io/releases/latest";
const RELEASES_LATEST =
  "https://github.com/advtage/advtage.github.io/releases/latest";
const RELEASES_PAGE =
  "https://github.com/advtage/advtage.github.io/releases";
const SIG_RE = /\.sig$/i;
const INSTALLER_VERSION_RE = /^Advtage_(\d+\.\d+\.\d+(?:[-+][^_]+)?)_/i;

function assetVersion(assets) {
  for (const asset of assets || []) {
    const match = INSTALLER_VERSION_RE.exec(asset.name || "");
    if (match) return match[1];
  }
  return "";
}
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
const MAC_INSTALL_NOTE =
  "Unsigned build. First launch: right-click → Open, or allow it in System Settings → Privacy & Security.";
const MAC_ADHOC_NOTE_BEFORE =
  "Ad-hoc signed, not notarized. If macOS says Advtage is damaged, drag it into Applications, run ";
const MAC_ADHOC_COMMAND = "xattr -cr /Applications/Advtage.app";
const MAC_ADHOC_NOTE_AFTER =
  " in Terminal, then open it again. You can also use Open Anyway in System Settings → Privacy & Security.";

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

function renderDownloadButtons(classified, body) {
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
      const note =
        family === "mac"
          ? `<p class="fine fine--caveat" id="mac-caveat">${macInstallNoteHtml(body)}</p>`
          : "";
      return `<section class="dl-section" data-os="${family}" aria-label="${label}">
  <h2 class="dl-section__title">${label}</h2>
  <div class="dl-section__btns">${buttons}</div>
  ${note}
</section>`;
    })
    .join("");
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

function FetchError(kind, resetText) {
  this.kind = kind;
  this.resetText = resetText || "";
}

async function wireDownload() {
  const versionLine = document.getElementById("version-line");
  try {
    const res = await fetch(RELEASES_API, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) {
      const rl = rateLimitInfo(res);
      throw rl ? new FetchError("rate", rl.resetText) : new FetchError("http");
    }
    const data = await res.json();
    const classified = classifyAssets(data.assets);
    const version =
      assetVersion(data.assets) ||
      (data.tag_name || "").replace(/^app-v/, "") ||
      data.name ||
      "";

    if (!classified.length) {
      renderDownloadButtons([]);
      const safeVersion = String(version).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
      versionLine.innerHTML = `<span class="state-msg">Latest: v${safeVersion} has no installers attached yet. <a href="${RELEASES_PAGE}">See all releases on GitHub</a>.</span>`;
      return;
    }

    const hasMac = classified.some((c) => c.family === "mac");
    const bits = [];
    if (classified.some((c) => c.family === "windows")) bits.push("Windows");
    if (hasMac) bits.push("Mac");
    if (classified.some((c) => c.family === "linux")) bits.push("Linux");

    renderDownloadButtons(classified, data.body);

    versionLine.textContent = version
      ? bits.length
        ? `Latest: v${version} • ${bits.join(" · ")}`
        : `Latest: v${version}`
      : "Latest public build";
  } catch (err) {
    console.warn(err);
    renderDownloadButtons([]);
    if (err && err.kind === "rate") {
      versionLine.innerHTML = `<span class="state-msg">GitHub's limit on API requests from your network has been reached${err.resetText ? `; it resets at ${err.resetText}` : ""}, so the installer list can't load right now. <a href="${RELEASES_LATEST}">Open the latest release on GitHub</a> to download directly.</span>`;
    } else {
      versionLine.innerHTML = `<span class="state-msg">Couldn't reach GitHub to list the installers. Check your connection and reload, or <a href="${RELEASES_LATEST}">open the latest release on GitHub</a>.</span>`;
    }
  }
}

wireDownload();
