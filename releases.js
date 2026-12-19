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

const MAC_NOTE_LINK =
  '<a class="fine__link" href="mac-note.html">See note</a>';

document.getElementById("year").textContent = String(new Date().getFullYear());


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
