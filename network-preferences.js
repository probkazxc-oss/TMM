(function installTMMNetworkPreferences(root) {
  "use strict";
  const DATA_SAVER_KEY = "tmm-data-saver-v1";
  function getDataSaver(storage = root.localStorage) {
    try { return storage?.getItem(DATA_SAVER_KEY) === "true"; }
    catch { return false; }
  }
  function setDataSaver(enabled, storage = root.localStorage) {
    try {
      if (!storage?.setItem) return false;
      storage.setItem(DATA_SAVER_KEY, enabled ? "true" : "false");
      return true;
    } catch { return false; }
  }
  function shouldAutoLoadMedia({ dataSaver, cached } = {}) {
    return !!cached || !dataSaver;
  }
  root.TMMNetworkPreferences = Object.freeze({
    dataSaverKey: DATA_SAVER_KEY,
    getDataSaver,
    setDataSaver,
    shouldAutoLoadMedia
  });
})(typeof window !== "undefined" ? window : globalThis);
