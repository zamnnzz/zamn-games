(() => {
  const STORAGE_KEY = "zamn_site_version";
  const RELOAD_KEY = "zamn_version_reload_guard";
  let observedVersion;
  let checkedAt = -Infinity;
  let checking = false;

  function canRefresh() {
    return !document.body.classList.contains("player-open") &&
      !document.activeElement?.matches("input, textarea, select, [contenteditable]") &&
      !document.querySelector('dialog[open], .z-modal:not([hidden]), .support-overlay:not([hidden]), #codeModal:not([hidden])');
  }

  async function checkForUpdate() {
    if (document.hidden || checking || Date.now() - checkedAt < 30000) return;
    checkedAt = Date.now();
    checking = true;
    try {
      const res = await fetch("/version.json", { cache: "no-store" });

      if (!res.ok) return;

      const data = await res.json();
      const latest = String(data.version || "").trim();
      if (!latest) return;

      localStorage.setItem(STORAGE_KEY, latest);
      if (!observedVersion || observedVersion === latest) {
        observedVersion = latest;
        return;
      }

      if (document.hidden || !canRefresh()) return;
      observedVersion = latest;
      if (sessionStorage.getItem(RELOAD_KEY) === latest) return;
      const url = new URL(location.href);
      if (url.searchParams.get("v") === latest) return;
      sessionStorage.setItem(RELOAD_KEY, latest);
      url.searchParams.set("v", latest);
      location.replace(url.href);
    } catch (_) {
      // Leave the current page open if the version file is unavailable.
    } finally {
      checking = false;
    }
  }

  window.addEventListener("pageshow", checkForUpdate);
  window.addEventListener("focus", checkForUpdate);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkForUpdate();
  });

  // فحص دوري خفيف كل دقيقتين أثناء بقاء الصفحة مفتوحة.
  setInterval(checkForUpdate, 120000);

  checkForUpdate();
})();
