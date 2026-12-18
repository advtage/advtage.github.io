// Release tags use app-v0.1.<run number>, but the installers carry the real
// app version (for example Advtage_0.5.0_x64-setup.exe). Rewrite the GitHub
// releases response so the releases page shows the version of the installers.
(function () {
  const RELEASES_API_PREFIX =
    "https://api.github.com/repos/advtage/advtage.github.io/releases";
  const INSTALLER_VERSION_RE = /^Advtage_(\d+\.\d+\.\d+(?:[-+][^_]+)?)_/i;
  const originalFetch = window.fetch.bind(window);

  function assetVersion(assets) {
    for (const asset of assets || []) {
      const match = INSTALLER_VERSION_RE.exec(asset.name || "");
      if (match) return match[1];
    }
    return "";
  }

  function patchRelease(release) {
    const version = assetVersion(release.assets);
    if (!version) return release;
    return { ...release, tag_name: `app-v${version}`, name: `Advtage v${version}` };
  }

  window.fetch = function (input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || "";
    return originalFetch(input, init).then(async (response) => {
      if (!url.startsWith(RELEASES_API_PREFIX)) return response;
      try {
        const data = await response.clone().json();
        const body = Array.isArray(data) ? data.map(patchRelease) : patchRelease(data);
        return new Response(JSON.stringify(body), {
          status: response.status,
          statusText: response.statusText,
          headers: { "Content-Type": "application/json" },
        });
      } catch (err) {
        return response;
      }
    });
  };
})();
