(function installTmmChatPreferences(root) {
  "use strict";
  const allowedWallpapers = new Set(["none", "neon", "forest", "space", "secret", "gold"]);
  const storagePrefix = "tmm-chat-wallpaper-v1";
  function normalizeWallpaper(value) {
    return allowedWallpapers.has(value) ? value : "none";
  }
  function storageKey(userId, conversationId) {
    return storagePrefix + ":" + encodeURIComponent(String(userId)) + ":" + encodeURIComponent(String(conversationId));
  }
  function getChatWallpaper(userId, conversationId) {
    if (!userId || !conversationId) return "none";
    try { return normalizeWallpaper(root.localStorage?.getItem(storageKey(userId, conversationId))); }
    catch (error) { return "none"; }
  }
  function setChatWallpaper(userId, conversationId, value) {
    if (!userId || !conversationId) return false;
    try {
      if (!root.localStorage) return false;
      root.localStorage.setItem(storageKey(userId, conversationId), normalizeWallpaper(value));
      return true;
    } catch (error) { return false; }
  }
  root.TMMChatPreferences = Object.freeze({ normalizeWallpaper, getChatWallpaper, setChatWallpaper });
})(typeof window !== "undefined" ? window : globalThis);
