const test = require("node:test");
const assert = require("node:assert/strict");
require("../chat-preferences.js");
const preferences = globalThis.TMMChatPreferences;
function withLocalStorage(run, initial = {}) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map(Object.entries(initial));
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    values
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  try { run(storage); }
  finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
}
test("chat wallpaper defaults to none without a saved preference", () => {
  withLocalStorage(() => {
    assert.equal(preferences.getChatWallpaper("user-a", "chat-a"), "none");
    assert.equal(preferences.getChatWallpaper("", "chat-a"), "none");
  });
});
test("chat wallpaper is stored independently per account and conversation", () => {
  withLocalStorage(storage => {
    assert.equal(preferences.setChatWallpaper("user-a", "chat-a", "gold"), true);
    assert.equal(preferences.setChatWallpaper("user-a", "chat-b", "forest"), true);
    assert.equal(preferences.setChatWallpaper("user-b", "chat-a", "neon"), true);
    assert.equal(preferences.getChatWallpaper("user-a", "chat-a"), "gold");
    assert.equal(preferences.getChatWallpaper("user-a", "chat-b"), "forest");
    assert.equal(preferences.getChatWallpaper("user-b", "chat-a"), "neon");
    assert.equal(storage.values.size, 3);
  });
});
test("unsupported wallpaper values normalize to none", () => {
  withLocalStorage(() => {
    assert.equal(preferences.setChatWallpaper("user-a", "chat-a", "remote-url"), true);
    assert.equal(preferences.getChatWallpaper("user-a", "chat-a"), "none");
    assert.equal(preferences.normalizeWallpaper("javascript:alert(1)"), "none");
  });
});
test("empty identifiers and unavailable storage fail safely", () => {
  withLocalStorage(() => assert.equal(preferences.setChatWallpaper("", "chat-a", "gold"), false));
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() { throw new Error("storage disabled"); }
  });
  try {
    assert.equal(preferences.getChatWallpaper("user-a", "chat-a"), "none");
    assert.equal(preferences.setChatWallpaper("user-a", "chat-a", "gold"), false);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
});
