const test = require("node:test");
const assert = require("node:assert/strict");
require("../network-preferences.js");
const preferences = globalThis.TMMNetworkPreferences;

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    values
  };
}

test("data saver defaults off and persists per device", () => {
  const storage = memoryStorage();
  assert.equal(preferences.getDataSaver(storage), false);
  assert.equal(preferences.setDataSaver(true, storage), true);
  assert.equal(preferences.getDataSaver(storage), true);
  assert.equal(preferences.setDataSaver(false, storage), true);
  assert.equal(preferences.getDataSaver(storage), false);
});

test("data saver does not block cached media and defers uncached media", () => {
  assert.equal(preferences.shouldAutoLoadMedia({ dataSaver: true, cached: true }), true);
  assert.equal(preferences.shouldAutoLoadMedia({ dataSaver: true, cached: false }), false);
  assert.equal(preferences.shouldAutoLoadMedia({ dataSaver: false, cached: false }), true);
});

test("storage failures fail safely", () => {
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.equal(preferences.getDataSaver(broken), false);
  assert.equal(preferences.setDataSaver(true, broken), false);
});
