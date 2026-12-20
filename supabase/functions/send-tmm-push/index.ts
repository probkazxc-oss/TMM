import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-tmm-webhook-secret",
};

let cachedAccessToken = "";
let cachedAccessTokenExpiry = 0;

function base64Url(value: string | Uint8Array): string {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function getFcmAccessToken(serviceAccount: Record<string, string>): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedAccessToken && cachedAccessTokenExpiry > now + 60) return cachedAccessToken;

  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64Url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = header + "." + claims;
  const pem = serviceAccount.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const keyBytes = Uint8Array.from(atob(pem), (char) => char.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "pkcs8",
    keyBytes,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned),
  ));
  const assertion = unsigned + "." + base64Url(signature);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) {
    throw new Error("Google OAuth token request failed: " + JSON.stringify(result));
  }
  cachedAccessToken = result.access_token;
  cachedAccessTokenExpiry = now + Number(result.expires_in || 3600);
  return cachedAccessToken;
}

function supabaseHeaders(serviceKey: string) {
  return {
    apikey: serviceKey,
    Authorization: "Bearer " + serviceKey,
    "Content-Type": "application/json",
  };
}

async function rest(
  baseUrl: string,
  serviceKey: string,
  path: string,
  method = "GET",
): Promise<Response> {
  return fetch(baseUrl + "/rest/v1/" + path, {
    method,
    headers: supabaseHeaders(serviceKey),
  });
}

async function exactCount(
  baseUrl: string,
  serviceKey: string,
  query: string,
): Promise<number> {
  const response = await fetch(baseUrl + "/rest/v1/" + query, {
    method: "HEAD",
    headers: { ...supabaseHeaders(serviceKey), Prefer: "count=exact" },
  });
  if (!response.ok) throw new Error("Supabase count query failed: " + await response.text());
  const range = response.headers.get("content-range") || "";
  const total = range.split("/").pop();
  return total && total !== "*" ? Number(total) : 0;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: corsHeaders });
  }

  const suppliedApiKey = request.headers.get("apikey") || "";
  const authorization = request.headers.get("authorization") || "";
  const bearerKey = authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : "";
  let configuredSecretKeys: Record<string, string> = {};
  try {
    configuredSecretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
  } catch {
    configuredSecretKeys = {};
  }
  const acceptedKeys = [
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
    ...Object.values(configuredSecretKeys),
  ].filter(Boolean);
  if (![suppliedApiKey, bearerKey].some((key) => key && acceptedKeys.includes(key))) {
    return new Response("Unauthorized", { status: 401, headers: corsHeaders });
  }

  try {
    const payload = await request.json();
    const message = payload?.record;
    if (payload?.type !== "INSERT" || payload?.table !== "messages" || !message?.id ||
        !message?.conversation_id || !message?.sender_id) {
      return Response.json({ ok: true, skipped: "not a message insert" }, { headers: corsHeaders });
    }

    const baseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const serviceAccountRaw = Deno.env.get("FCM_SERVICE_ACCOUNT_JSON") || "";
    if (!baseUrl || !serviceKey || !serviceAccountRaw) {
      throw new Error("Missing Supabase or FCM Edge Function secrets");
    }
    const serviceAccount = JSON.parse(serviceAccountRaw);
    const conversationResponse = await rest(
      baseUrl, serviceKey,
      "conversations?id=eq." + encodeURIComponent(message.conversation_id) +
      "&select=id,participant_a,participant_b&limit=1",
    );
    const conversations = await conversationResponse.json();
    if (!conversationResponse.ok) throw new Error("Conversation lookup failed");
    const conversation = conversations?.[0];
    if (!conversation) return Response.json({ ok: true, skipped: "conversation missing" }, { headers: corsHeaders });

    const recipientId = conversation.participant_a === message.sender_id
      ? conversation.participant_b
      : conversation.participant_b === message.sender_id
        ? conversation.participant_a
        : null;
    if (!recipientId) return Response.json({ ok: true, skipped: "sender is not a participant" }, { headers: corsHeaders });

    const settingsResponse = await rest(
      baseUrl, serviceKey,
      "conversation_settings?conversation_id=eq." + encodeURIComponent(message.conversation_id) +
      "&user_id=eq." + encodeURIComponent(recipientId) +
      "&select=notifications_enabled,sound_enabled,vibration_enabled,show_message_preview&limit=1",
    );
    const settings = await settingsResponse.json();
    if (!settingsResponse.ok) throw new Error("Notification settings lookup failed");
    const chatSettings = settings?.[0] || {};
    if (chatSettings.notifications_enabled === false) {
      return Response.json({ ok: true, skipped: "notifications disabled for conversation" }, { headers: corsHeaders });
    }

    const [profileResponse, devicesResponse, incomingCount, readCount] = await Promise.all([
      rest(baseUrl, serviceKey, "profiles?id=eq." + encodeURIComponent(message.sender_id) + "&select=username,display_name&limit=1"),
      rest(baseUrl, serviceKey, "push_devices?user_id=eq." + encodeURIComponent(recipientId) + "&select=fcm_token,device_id"),
      exactCount(baseUrl, serviceKey,
        "messages?conversation_id=eq." + encodeURIComponent(message.conversation_id) +
        "&sender_id=neq." + encodeURIComponent(recipientId) + "&select=id"),
      exactCount(baseUrl, serviceKey,
        "message_receipts?conversation_id=eq." + encodeURIComponent(message.conversation_id) +
        "&user_id=eq." + encodeURIComponent(recipientId) + "&read_at=not.is.null&select=id"),
    ]);
    const [profiles, devices] = await Promise.all([profileResponse.json(), devicesResponse.json()]);
    if (!profileResponse.ok || !devicesResponse.ok) throw new Error("Profile or device lookup failed");
    if (!devices?.length) return Response.json({ ok: true, sent: 0, skipped: "no registered devices" }, { headers: corsHeaders });

    const unreadCount = Math.max(0, incomingCount - readCount);
    if (unreadCount === 0) {
      return Response.json({ ok: true, skipped: "message already read" }, { headers: corsHeaders });
    }
    const senderName = profiles?.[0]?.display_name || profiles?.[0]?.username || "Новое сообщение";
    const pluralMessages = (count: number) => {
      const mod10 = count % 10;
      const mod100 = count % 100;
      if (mod10 === 1 && mod100 !== 11) return "новое сообщение";
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "новых сообщения";
      return "новых сообщений";
    };
    let body = "";
    if (chatSettings.show_message_preview === false) {
      body = "Новое сообщение";
    } else if (unreadCount > 5) {
      body = unreadCount + " " + pluralMessages(unreadCount);
    } else {
      const recentResponse = await rest(
        baseUrl, serviceKey,
        "messages?conversation_id=eq." + encodeURIComponent(message.conversation_id) +
        "&sender_id=neq." + encodeURIComponent(recipientId) +
        "&select=id,body,message_type,created_at&order=created_at.desc&limit=5",
      );
      const recentMessages = await recentResponse.json();
      if (!recentResponse.ok) throw new Error("Unread message preview lookup failed");
      const recentIds = (recentMessages || []).map((item: { id: string }) => item.id);
      let readIds = new Set<string>();
      if (recentIds.length) {
        const receiptsResponse = await rest(
          baseUrl, serviceKey,
          "message_receipts?user_id=eq." + encodeURIComponent(recipientId) +
          "&message_id=in.(" + recentIds.join(",") + ")&read_at=not.is.null&select=message_id",
        );
        const receipts = await receiptsResponse.json();
        if (!receiptsResponse.ok) throw new Error("Message preview receipts lookup failed");
        readIds = new Set((receipts || []).map((item: { message_id: string }) => item.message_id));
      }
      const previews = (recentMessages || [])
        .filter((item: { id: string }) => !readIds.has(item.id))
        .reverse()
        .map((item: { body?: string | null; message_type?: string }) => {
          if (item.message_type === "image") return "Отправил фотографию";
          const value = typeof item.body === "string"
            ? item.body.replace(/[\s\u0000-\u001f]+/g, " ").trim()
            : "";
          return value ? value.slice(0, 140) : "Новое сообщение";
        });
      body = previews.length ? previews.join("\n") : "Новое сообщение";
    }
    const accessToken = await getFcmAccessToken(serviceAccount);
    const endpoint = "https://fcm.googleapis.com/v1/projects/" +
      encodeURIComponent(serviceAccount.project_id) + "/messages:send";

    const results = await Promise.all(devices.map(async (device: { fcm_token: string; device_id: string }) => {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + accessToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: {
            token: device.fcm_token,
            notification: { title: senderName, body },
            data: {
              conversationId: String(message.conversation_id),
              userId: String(recipientId),
              senderId: String(message.sender_id),
            },
            android: {
              priority: "HIGH",
              notification: {
                channel_id: chatSettings.sound_enabled === false
                  ? (chatSettings.vibration_enabled === false ? "tmm_silent" : "tmm_vibrate_only")
                  : (chatSettings.vibration_enabled === false ? "tmm_sound_only" : "tmm_messages"),
                tag: "tmm-" + message.conversation_id,
              },
            },
          },
        }),
      });
      if (!response.ok) {
        const errorBody = await response.text();
        if (response.status === 404 || errorBody.includes("UNREGISTERED")) {
          const deletePath = "push_devices?user_id=eq." + encodeURIComponent(recipientId) +
            "&device_id=eq." + encodeURIComponent(device.device_id);
          await rest(baseUrl, serviceKey, deletePath, "DELETE");
        }
        return { ok: false, status: response.status, error: errorBody.slice(0, 300) };
      }
      return { ok: true };
    }));

    return Response.json({
      ok: true,
      sent: results.filter((result) => result.ok).length,
      failed: results.filter((result) => !result.ok).length,
      unreadCount,
    }, { headers: corsHeaders });
  } catch (error) {
    console.error("send-tmm-push failed:", error);
    return Response.json({ error: "Push delivery failed" }, { status: 500, headers: corsHeaders });
  }
});
