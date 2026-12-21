// The displayed version is generated from package.json during the Android build.
(async () => {
  try {
    const response = await fetch("/app-version.json", { cache: "no-store" });
    if (!response.ok) return;
    const metadata = await response.json();
    const version = String(metadata.version || "").trim();
    if (version.split(".").length !== 3) return;
    document.querySelectorAll("[data-app-version]").forEach((element) => {
      element.textContent = version;
    });
    window.TMM_APP_VERSION = version;
  } catch (error) {
    console.warn("TMM app version metadata unavailable:", error);
  }
})();
