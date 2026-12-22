const test = require("node:test");
const assert = require("node:assert/strict");
require("../appearance.js");
const appearance = globalThis.TMMAppearance;

test("classic style retains the existing dark and light themes", () => {
  assert.deepEqual(appearance.getThemes("classic").map(item => item.value), ["dark", "light"]);
  assert.deepEqual(appearance.normalizePreferences("classic", "light"), { style: "classic", theme: "light" });
});

test("military style exposes only its matching military themes", () => {
  assert.deepEqual(appearance.getThemes("military").map(item => item.value), ["field", "night", "desert"]);
  assert.deepEqual(appearance.normalizePreferences("military", "light"), { style: "military", theme: "field" });
});

test("switching styles normalizes incompatible themes without changing valid themes", () => {
  assert.deepEqual(appearance.normalizePreferences("military", "night"), { style: "military", theme: "night" });
  assert.deepEqual(appearance.normalizePreferences("classic", "night"), { style: "classic", theme: "dark" });
  assert.deepEqual(appearance.normalizePreferences("unknown", "unknown"), { style: "classic", theme: "dark" });
});

test("appearance application updates only style and theme datasets", () => {
  const body = { dataset: {} };
  const result = appearance.apply("military", "desert", body);
  assert.deepEqual(result, { style: "military", theme: "desert" });
  assert.deepEqual(body.dataset, { style: "military", theme: "desert" });
});
