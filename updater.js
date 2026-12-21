(() => {
  const META_URL = "https://wojharzjgqqafxbgjxpu.supabase.co/storage/v1/object/public/tmm-releases/latest.json";
  const NOTICE_KEY = "tmm-update-notified-version-v1";
  const statusEl = document.getElementById("tmm-update-status");
  const changelogEl = document.getElementById("tmm-update-changelog");
  const checkButton = document.getElementById("tmm-check-updates");
  const installButton = document.getElementById("tmm-install-update");
  const progressWrap = document.getElementById("tmm-update-progress-wrap");
  const progressBar = document.getElementById("tmm-update-progress-bar");
  const progressLabel = document.getElementById("tmm-update-progress-label");
  let update = null;
  let installPermissionPending = false;
  let progressListener = null;
  let checkInFlight = false;

  function status(message, error = false) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.classList.toggle("error", error);
  }

  function showNotice(version) {
    try { if (localStorage.getItem(NOTICE_KEY) === version) return; localStorage.setItem(NOTICE_KEY, version); } catch {}
    const notice = document.createElement("div");
    notice.className = "tmm-update-notice";
    const copy = document.createElement("div");
    const title = document.createElement("b");
    title.textContent = "Доступно обновление TMM";
    const subtitle = document.createElement("small");
    subtitle.textContent = "Новая версия " + version;
    copy.append(title, subtitle);
    const open = document.createElement("button");
    open.type = "button";
    open.textContent = "Подробнее";
    open.addEventListener("click", () => {
      notice.remove();
      document.querySelector('.nav-item[data-go="profile"]')?.click();
      document.getElementById("tmm-update-panel")?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    notice.append(copy, open);
    document.body.append(notice);
    window.setTimeout(() => notice.remove(), 12000);
  }

  async function checkForUpdates(options = {}) {
    const silent = options.silent !== false;
    if (checkInFlight) return;
    if (!window.TMMUpdater?.getAppInfo) {
      status("Проверка обновлений доступна в установленной Android-версии.");
      if (checkButton) checkButton.disabled = false;
      return;
    }
    checkInFlight = true;
    if (checkButton) checkButton.disabled = true;
    if (!silent) status("Проверяем наличие обновлений…");
    try {
      const [app, response] = await Promise.all([
        window.TMMUpdater.getAppInfo(),
        fetch(META_URL + "?t=" + Date.now(), { cache: "no-store" })
      ]);
      if (!response.ok) throw new Error("Сервер обновлений недоступен (HTTP " + response.status + ").");
      const metadata = await response.json();
      if (!Number.isSafeInteger(Number(metadata.versionCode)) ||
          !/^\d+\.\d+\.\d+$/.test(String(metadata.version || "")) ||
          !/^[a-f0-9]{64}$/i.test(String(metadata.sha256 || "")) ||
          typeof metadata.url !== "string" ||
          !metadata.url.startsWith("https://wojharzjgqqafxbgjxpu.supabase.co/")) {
        throw new Error("Информация об обновлении повреждена или неполная.");
      }
      update = Number(metadata.versionCode) > Number(app.versionCode) ? metadata : null;
      if (!update) {
        status("Установлена последняя версия · " + app.versionName);
        if (installButton) installButton.hidden = true;
        if (changelogEl) changelogEl.textContent = "";
        return;
      }
      status("Доступна версия " + metadata.version + " (установлена " + app.versionName + ").");
      if (changelogEl) changelogEl.textContent = String(metadata.changelog || "Исправления ошибок и улучшения стабильности.");
      if (installButton) {
        installButton.hidden = false;
        installButton.textContent = "Скачать и установить";
      }
      showNotice(metadata.version);
    } catch (error) {
      status(error?.message || "Не удалось проверить обновления.", true);
    } finally {
      checkInFlight = false;
      if (checkButton) checkButton.disabled = false;
    }
  }

  async function beginInstall() {
    if (installPermissionPending) {
      try {
        await window.TMMUpdater.installDownloaded();
        status("Установщик Android открыт. Подтверди установку.");
      } catch (error) {
        status(error?.message || "Не удалось продолжить установку.", true);
      }
      return;
    }
    if (!update || !window.TMMUpdater?.downloadAndInstall) return;
    installButton.disabled = true;
    installButton.textContent = "Загрузка…";
    progressWrap.hidden = false;
    progressBar.style.width = "0%";
    progressLabel.textContent = "Подготовка загрузки…";
    status("Скачиваем обновление и проверяем контрольную сумму…");
    try {
      if (progressListener) await progressListener.remove();
      progressListener = await window.TMMUpdater.addListener("downloadProgress", event => {
        const percent = Math.max(0, Math.min(100, Number(event.percent) || 0));
        progressBar.style.width = percent + "%";
        progressLabel.textContent = percent ? "Загружено " + percent + "%" : "Загрузка…";
      });
      const result = await window.TMMUpdater.downloadAndInstall({ url: update.url, sha256: update.sha256 });
      if (!result.verified) throw new Error("Проверка APK не завершилась.");
      if (result.needsPermission) {
        installPermissionPending = true;
        installButton.disabled = false;
        installButton.textContent = "Продолжить установку";
        status("APK проверен. Разреши TMM устанавливать приложения в настройках Android, затем вернись сюда.");
      } else {
        progressBar.style.width = "100%";
        progressLabel.textContent = "Загрузка завершена";
        status("APK проверен. Открываем системный установщик Android…");
        installButton.hidden = true;
      }
    } catch (error) {
      status(error?.message || "Не удалось загрузить обновление.", true);
      installButton.disabled = false;
      installButton.textContent = "Повторить загрузку";
    }
  }

  checkButton?.addEventListener("click", () => checkForUpdates({ silent: false }));
  installButton?.addEventListener("click", beginInstall);

  // Automatic update check runs once per app session, never on screen/account changes.
  function checkOnceOnAppStart() {
    const sessionKey = "tmm-update-checked-this-launch-v1";
    try {
      if (sessionStorage.getItem(sessionKey) === "1") return;
      sessionStorage.setItem(sessionKey, "1");
    } catch {}
    checkForUpdates({ silent: true });
  }

  checkOnceOnAppStart();
})();
