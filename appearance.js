(function installTMMAppearance(root) {
  "use strict";
  const STYLE_KEY = "tmm-app-style-v1";
  const THEME_KEY = "tmm-theme";
  const STYLES = Object.freeze({
    classic: Object.freeze({
      label: "Классический",
      themes: Object.freeze([
        Object.freeze({ value: "dark", label: "Тёмная" }),
        Object.freeze({ value: "light", label: "Светлая" })
      ])
    }),
    military: Object.freeze({
      label: "Военный",
      themes: Object.freeze([
        Object.freeze({ value: "field", label: "Полевая" }),
        Object.freeze({ value: "night", label: "Ночная операция" }),
        Object.freeze({ value: "desert", label: "Пустыня" })
      ])
    })
  });
  function normalizeStyle(style) {
    return Object.prototype.hasOwnProperty.call(STYLES, style) ? style : "classic";
  }
  function normalizeTheme(style, theme) {
    const definition = STYLES[normalizeStyle(style)];
    return definition.themes.some(item => item.value === theme) ? theme : definition.themes[0].value;
  }
  function normalizePreferences(style, theme) {
    const normalizedStyle = normalizeStyle(style);
    return Object.freeze({ style: normalizedStyle, theme: normalizeTheme(normalizedStyle, theme) });
  }
  function getThemes(style) {
    return STYLES[normalizeStyle(style)].themes.map(item => ({ ...item }));
  }
  function getStyles() {
    return Object.entries(STYLES).map(([value, definition]) => ({ value, label: definition.label }));
  }
  function apply(style, theme, body) {
    const preferences = normalizePreferences(style, theme);
    if (body?.dataset) {
      body.dataset.style = preferences.style;
      body.dataset.theme = preferences.theme;
    }
    return preferences;
  }
  root.TMMAppearance = Object.freeze({
    styleKey: STYLE_KEY,
    themeKey: THEME_KEY,
    getStyles,
    getThemes,
    normalizeStyle,
    normalizeTheme,
    normalizePreferences,
    apply
  });
})(typeof window !== "undefined" ? window : globalThis);
