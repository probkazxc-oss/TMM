const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const root = join(__dirname, "..");
const read = path => readFileSync(join(root, path), "utf8");
const app = read("app.js");
const html = read("index.html");
const builder = read("scripts/copy-web.mjs");
const serviceWorker = read("sw.js");
const packageJson = JSON.parse(read("package.json"));

test("Supabase SDK is packaged locally, not fetched from a CDN", () => {
  assert.equal(packageJson.dependencies["@supabase/supabase-js"], "2.120.1");
  assert.match(builder, /@supabase\/supabase-js/);
  assert.match(builder, /www\/supabase-client\.js/);
  assert.match(html, /src="\/supabase-client\.js"/);
  assert.doesNotMatch(html, /cdn\.jsdelivr\.net\/npm\/@supabase/);
  assert.match(serviceWorker, /"\/supabase-client\.js"/);
});

test("cached chat history is revealed before the remote message query", () => {
  const start = app.indexOf("async function openConversation(");
  const end = app.indexOf("\nasync function ", start + 1);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const openChat = app.slice(start, end);
  const cacheRender = openChat.indexOf("cachedMessages.slice(-50)");
  const reveal = openChat.indexOf("revealChatAtLatest();", cacheRender);
  const networkQuery = openChat.indexOf('client.from("messages")', cacheRender);
  assert.ok(cacheRender >= 0, "cached messages should render first");
  assert.ok(reveal > cacheRender, "cached messages should be shown immediately");
  assert.ok(networkQuery > reveal, "network query must not gate cached rendering");
});

test("cached chat list, including an empty result, is rendered offline", () => {
  assert.match(app, /if\(Array\.isArray\(cached\)\)renderChatRows/);
});

test("startup network tasks run in parallel after the cached interface is shown", () => {
  const enterStart = app.indexOf("async function enterApp(");
  const enterEnd = app.indexOf("\nlet resumeRefreshPromise", enterStart);
  const enter = app.slice(enterStart, enterEnd);
  assert.ok(enter.indexOf("await refreshChats({cacheOnly:true})") >= 0);
  assert.ok(enter.indexOf("Promise.allSettled") > enter.indexOf("await refreshChats({cacheOnly:true})"));
  assert.doesNotMatch(enter, /await refreshOwnProfile\(sb,user\)/);
});

test("message text is rendered before attachment and receipt hydration completes", () => {
  const start = app.indexOf("async function openConversation(");
  const end = app.indexOf("\nasync function ", start + 1);
  const openChat = app.slice(start, end);
  const primaryQuery = openChat.indexOf('client.from("messages")');
  const renderFirstBatch = openChat.indexOf("const initialMessages=messages.map");
  const secondaryQueries = openChat.indexOf("const [attachmentsResult,receiptsResult]", renderFirstBatch);
  assert.ok(renderFirstBatch > primaryQuery, "first query must return before initial messages render");
  assert.ok(secondaryQueries > renderFirstBatch, "attachment/receipt hydration must follow initial render");
  assert.match(app, /messageList\.querySelector\("\.history-loading,\.history-empty"\)\?\.remove\(\)/);
});

test("chat-list refresh also persists its existing recent-message batch per conversation", () => {
  const start = app.indexOf("async function refreshChatsNow(");
  const end = app.indexOf("\nlet chatRefreshInFlight", start);
  const refresh = app.slice(start, end);
  assert.match(refresh, /const messagesByConversation=new Map\(\)/);
  assert.match(refresh, /messagesByConversation\.get\(message\.conversation_id\)\.push\(message\)/);
  assert.match(refresh, /mergeAndWriteMessagesCache\(conversationId,batch\)/);
  assert.match(refresh, /\.limit\(100\)/);
});
