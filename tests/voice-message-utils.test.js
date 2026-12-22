const test = require("node:test");
const assert = require("node:assert/strict");
require("../voice-message-utils.js");
const voice = globalThis.TMMVoiceUtils;

test("recorder selects the first supported compact Opus format", () => {
  assert.equal(voice.selectRecorderMimeType(type => type === "audio/webm"), "audio/webm");
  assert.equal(voice.selectRecorderMimeType(() => false), "");
  assert.equal(voice.selectRecorderMimeType(null), "");
});

test("audio MIME type is normalized before Storage upload", () => {
  assert.equal(voice.normalizeAudioMimeType("audio/webm;codecs=opus"), "audio/webm");
  assert.equal(voice.normalizeAudioMimeType("audio/webm"), "audio/webm");
  assert.equal(voice.normalizeAudioMimeType("audio/mp4"), "");
  assert.equal(voice.normalizeAudioMimeType("application/octet-stream"), "");
});

test("voice duration is formatted without hours or invalid values", () => {
  assert.equal(voice.formatDuration(0), "0:00");
  assert.equal(voice.formatDuration(9), "0:09");
  assert.equal(voice.formatDuration(65), "1:05");
  assert.equal(voice.formatDuration(600), "10:00");
  assert.equal(voice.formatDuration(-2), "0:00");
});

test("voice recordings are limited to supported MIME and 20 MB", () => {
  assert.equal(voice.isValidAudioBlob({ type: "audio/webm;codecs=opus", size: 1024 }), true);
  assert.equal(voice.isValidAudioBlob({ type: "audio/mp4", size: 1024 }), false);
  assert.equal(voice.isValidAudioBlob({ type: "audio/webm", size: voice.MAX_AUDIO_BYTES + 1 }), false);
  assert.equal(voice.isValidAudioBlob({ type: "audio/webm", size: 0 }), false);
});
