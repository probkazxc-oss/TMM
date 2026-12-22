(function installTmmMessageUtils(root) {
  "use strict";

  function escapeLikeTerm(value) {
    const term = String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
    return term.replace(/[\\%_]/g, "\\$&");
  }

  function messageText(message) {
    if (typeof message?.body === "string" && message.body.trim()) return message.body;
    if (message?.message_type === "image") return message.attachment?.file_name || "Фотография";
    if (message?.message_type === "file") return message.attachment?.file_name || "Файл";
    if (message?.message_type === "video") return message.attachment?.file_name || "Видео";
    if (message?.message_type === "voice") return "Голосовое сообщение";
    return "";
  }

  function formatMessagesForClipboard(messages, options = {}) {
    const rows = (Array.isArray(messages) ? messages : [])
      .filter(message => message && messageText(message))
      .slice()
      .sort((a, b) => {
        const time = new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
        return time || String(a.id || a.client_message_id || "").localeCompare(String(b.id || b.client_message_id || ""));
      });

    if (!rows.length) return "";
    if (rows.length === 1) return messageText(rows[0]);

    const currentUserId = options.currentUserId || "";
    const ownName = options.currentUserName || "Вы";
    const peerName = options.peerName || "Собеседник";
    const formatTime = typeof options.formatTime === "function"
      ? options.formatTime
      : value => {
          const date = new Date(value);
          return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
        };

    return rows.map(message => {
      const author = message.sender_id === currentUserId ? ownName : peerName;
      const time = formatTime(message.created_at);
      const heading = [author, time].filter(Boolean).join(" · ");
      return heading + "\n" + messageText(message);
    }).join("\n\n");
  }

  root.TMMMessageUtils = Object.freeze({
    escapeLikeTerm,
    messageText,
    formatMessagesForClipboard
  });
})(typeof window !== "undefined" ? window : globalThis);
