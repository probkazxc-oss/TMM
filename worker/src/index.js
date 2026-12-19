const APP_ORIGIN = "https://sparkling-hill-1285.probkazxc.workers.dev";
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const PASSWORD_ITERATIONS = 600000;
const RATE_WINDOW_SECONDS = 15 * 60;
const RATE_MAX_ATTEMPTS = 10;

function json(data, status = 200, origin = APP_ORIGIN) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": origin,
      "access-control-allow-headers": "content-type, authorization",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "vary": "Origin"
    }
  });
}

function bytesToBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function randomToken(size = 32) {
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return bytesToBase64(new Uint8Array(digest));
}

async function hashPassword(password, salt, iterations = PASSWORD_ITERATIONS) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: base64ToBytes(salt), iterations },
    key,
    256
  );
  return bytesToBase64(new Uint8Array(bits));
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function readJson(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 4096) throw new Error("BODY_TOO_LARGE");
  return await request.json();
}

async function rateLimit(db, bucket) {
  const now = Math.floor(Date.now() / 1000);
  const key = await sha256(bucket);
  await db.prepare(`
    INSERT INTO auth_rate_limits (bucket_key, window_started_at, attempts)
    VALUES (?, ?, 1)
    ON CONFLICT(bucket_key) DO UPDATE SET
      attempts = CASE
        WHEN window_started_at <= ? THEN 1
        ELSE attempts + 1
      END,
      window_started_at = CASE
        WHEN window_started_at <= ? THEN excluded.window_started_at
        ELSE window_started_at
      END
  `).bind(key, now, now - RATE_WINDOW_SECONDS, now - RATE_WINDOW_SECONDS).run();
  const row = await db.prepare("SELECT attempts FROM auth_rate_limits WHERE bucket_key = ?").bind(key).first();
  return (row?.attempts || 0) <= RATE_MAX_ATTEMPTS;
}

async function currentUser(request, db) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token || token.length > 200) return null;
  const tokenHash = await sha256(token);
  const now = Math.floor(Date.now() / 1000);
  return await db.prepare(`
    SELECT users.id, users.username, users.display_name
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `).bind(tokenHash, now).first();
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("origin");
    if (origin && origin !== APP_ORIGIN) {
      return new Response("Forbidden", { status: 403 });
    }
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": APP_ORIGIN,
          "access-control-allow-headers": "content-type, authorization",
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-max-age": "86400",
          "vary": "Origin"
        }
      });
    }

    const url = new URL(request.url);
    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({ ok: true, service: "tmm-api" });
    }

    if (!env.DB) return json({ error: "DATABASE_NOT_CONFIGURED" }, 503);

    try {
      if (url.pathname === "/api/auth/register" && request.method === "POST") {
        const body = await readJson(request);
        const username = String(body.username || "").trim().toLowerCase();
        const password = String(body.password || "");
        const displayName = String(body.displayName || username).trim().slice(0, 40) || username;

        if (!/^[a-z0-9_]{3,24}$/.test(username)) return json({ error: "INVALID_USERNAME" }, 400);
        if (password.length < 10 || password.length > 128) return json({ error: "INVALID_PASSWORD" }, 400);
        if (typeof body.passwordConfirmation !== "string" || password !== body.passwordConfirmation) {
          return json({ error: "PASSWORDS_DO_NOT_MATCH" }, 400);
        }

        const ip = request.headers.get("cf-connecting-ip") || "unknown";
        if (!await rateLimit(env.DB, "register:" + ip)) return json({ error: "RATE_LIMITED" }, 429);

        const existing = await env.DB.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE").bind(username).first();
        if (existing) return json({ error: "USERNAME_TAKEN" }, 409);

        const id = crypto.randomUUID();
        const saltBytes = new Uint8Array(16);
        crypto.getRandomValues(saltBytes);
        const salt = bytesToBase64(saltBytes);
        const passwordHash = await hashPassword(password, salt);
        const now = Math.floor(Date.now() / 1000);

        await env.DB.prepare(`
          INSERT INTO users (id, username, display_name, password_salt, password_hash, password_iterations, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).bind(id, username, displayName, salt, passwordHash, PASSWORD_ITERATIONS, now).run();

        const token = randomToken();
        const tokenHash = await sha256(token);
        await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
          .bind(tokenHash, id, now, now + SESSION_TTL_SECONDS).run();

        return json({ ok: true, token, user: { id, username, displayName } }, 201);
      }

      if (url.pathname === "/api/auth/login" && request.method === "POST") {
        const body = await readJson(request);
        const username = String(body.username || "").trim().toLowerCase();
        const password = String(body.password || "");
        if (!/^[a-z0-9_]{3,24}$/.test(username) || password.length > 128) {
          return json({ error: "INVALID_CREDENTIALS" }, 400);
        }

        const ip = request.headers.get("cf-connecting-ip") || "unknown";
        if (!await rateLimit(env.DB, "login:" + ip + ":" + username)) return json({ error: "RATE_LIMITED" }, 429);

        const user = await env.DB.prepare(`
          SELECT id, username, display_name, password_salt, password_hash, password_iterations
          FROM users WHERE username = ? COLLATE NOCASE
        `).bind(username).first();

        if (!user) return json({ error: "INVALID_CREDENTIALS" }, 401);
        const candidate = await hashPassword(password, user.password_salt, user.password_iterations);
        if (!safeEqual(candidate, user.password_hash)) return json({ error: "INVALID_CREDENTIALS" }, 401);

        const now = Math.floor(Date.now() / 1000);
        const token = randomToken();
        const tokenHash = await sha256(token);
        await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
          .bind(tokenHash, user.id, now, now + SESSION_TTL_SECONDS).run();
        await env.DB.prepare("UPDATE users SET last_seen_at = ? WHERE id = ?").bind(now, user.id).run();

        return json({ ok: true, token, user: { id: user.id, username: user.username, displayName: user.display_name } });
      }

      if (url.pathname === "/api/auth/me" && request.method === "GET") {
        const user = await currentUser(request, env.DB);
        if (!user) return json({ error: "UNAUTHORIZED" }, 401);
        return json({ ok: true, user: { id: user.id, username: user.username, displayName: user.display_name } });
      }

      if (url.pathname === "/api/auth/logout" && request.method === "POST") {
        const authorization = request.headers.get("authorization") || "";
        const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
        if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
        return json({ ok: true });
      }

      return json({ error: "NOT_FOUND" }, 404);
    } catch (error) {
      if (error?.message === "BODY_TOO_LARGE") return json({ error: "BODY_TOO_LARGE" }, 413);
      if (error?.message?.includes("UNIQUE constraint failed")) return json({ error: "USERNAME_TAKEN" }, 409);
      return json({ error: "INTERNAL_ERROR" }, 500);
    }
  }
};
