(function installTMMVoiceUtils(root) {
  "use strict";
  const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
  const MAX_DURATION_SECONDS = 5 * 60;
  const SUPPORTED_MIME_TYPES = Object.freeze(["audio/webm;codecs=opus", "audio/webm"]);
  function selectRecorderMimeType(isSupported) {
    if (typeof isSupported !== "function") return "";
    return SUPPORTED_MIME_TYPES.find(type => {
      try { return isSupported(type); } catch { return false; }
    }) || "";
  }
  function normalizeAudioMimeType(value) {
    const mime = String(value || "").split(";")[0].trim().toLowerCase();
    return mime === "audio/webm" ? mime : "";
  }
  function formatDuration(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const minutes = Math.floor(total / 60);
    return minutes + ":" + String(total % 60).padStart(2, "0");
  }
  function isValidAudioBlob(blob) {
    return !!blob && typeof blob.size === "number" && blob.size > 0 && blob.size <= MAX_AUDIO_BYTES &&
      normalizeAudioMimeType(blob.type) === "audio/webm";
  }
  root.TMMVoiceUtils = Object.freeze({
    MAX_AUDIO_BYTES,
    MAX_DURATION_SECONDS,
    SUPPORTED_MIME_TYPES,
    selectRecorderMimeType,
    normalizeAudioMimeType,
    formatDuration,
    isValidAudioBlob
  });
})(typeof window !== "undefined" ? window : globalThis);
