import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";

let listenersReady = false;
let registrationStarted = false;

async function ensureListeners() {
  if (listenersReady) return;
  listenersReady = true;

  await PushNotifications.addListener("registration", token => {
    console.info("[TMM] FCM registration succeeded");
    window.tmmPushTokenHandler?.(token.value);
  });

  await PushNotifications.addListener("registrationError", error => {
    console.warn("[TMM] FCM registration failed:", error?.error || error);
  });

  await PushNotifications.addListener("pushNotificationReceived", notification => {
    window.dispatchEvent(new CustomEvent("tmm-native-push-received", { detail: notification }));
  });

  await PushNotifications.addListener("pushNotificationActionPerformed", action => {
    const data = action?.notification?.data || {};
    window.dispatchEvent(new CustomEvent("tmm-native-push-open", { detail: data }));
  });
}

async function register() {
  if (!Capacitor.isNativePlatform() || registrationStarted) return;
  registrationStarted = true;
  try {
    await ensureListeners();
    let permission = await PushNotifications.checkPermissions();
    if (permission.receive !== "granted") {
      if (permission.receive === "prompt" || permission.receive === "prompt-with-rationale") {
        permission = await PushNotifications.requestPermissions();
      }
    }
    if (permission.receive !== "granted") {
      console.info("[TMM] Notification permission was not granted");
      registrationStarted = false;
      return;
    }

    await PushNotifications.createChannel({
      id: "tmm_messages",
      name: "Сообщения",
      description: "Новые сообщения в ТММ",
      importance: 5,
      visibility: 1,
      sound: "default",
      vibration: true,
      lights: true,
    }).catch(error => console.warn("[TMM] Notification channel setup:", error));

    await PushNotifications.register();
  } catch (error) {
    registrationStarted = false;
    console.warn("[TMM] Native push initialization failed:", error);
  }
}

window.TMMPush = { register };
window.dispatchEvent(new Event("tmm-push-ready"));
