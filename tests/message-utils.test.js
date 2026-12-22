const test = require("node:test");
const assert = require("node:assert/strict");

require("../message-utils.js");

const utils = globalThis.TMMMessageUtils;

test("escapes wildcard characters and bounds search input", () => {
  assert.equal(utils.escapeLikeTerm("  50%_done\\ready  "), "50\\%\\_done\\\\ready");
  assert.equal(utils.escapeLikeTerm("  a   b  "), "a b");
  assert.equal(utils.escapeLikeTerm("x".repeat(200)).length, 120);
});

test("copies a single text message without adding metadata", () => {
  assert.equal(
    utils.formatMessagesForClipboard([{ sender_id: "me", body: "Привет", message_type: "text" }]),
    "Привет"
  );
});

test("copies selected messages in chronological order with sender labels", () => {
  const messages = [
    { id: "2", sender_id: "peer", body: "Второе", created_at: "2026-12-22T10:02:00.000Z" },
    { id: "1", sender_id: "me", body: "Первое", created_at: "2026-12-22T10:01:00.000Z" }
  ];

  assert.equal(
    utils.formatMessagesForClipboard(messages, {
      currentUserId: "me",
      currentUserName: "Я",
      peerName: "Друг",
      formatTime: value => value.slice(11, 16)
    }),
    "Я · 10:01\nПервое\n\nДруг · 10:02\nВторое"
  );
});

test("copies attachment labels when a selected message has no text", () => {
  assert.equal(
    utils.formatMessagesForClipboard([{ message_type: "image", attachment: { file_name: "photo.jpg" } }]),
    "photo.jpg"
  );
  assert.equal(
    utils.formatMessagesForClipboard([{ message_type: "voice" }]),
    "Голосовое сообщение"
  );
});

test("returns an empty string when selection has no copyable content", () => {
  assert.equal(utils.formatMessagesForClipboard([]), "");
  assert.equal(utils.formatMessagesForClipboard([{ message_type: "unknown" }]), "");
});
