const SUPABASE_URL = "https://wojharzjgqqafxbgjxpu.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_qFgCeJa6Gs9Rar--j3vXng_QUCgi6MG";
const sb = window.supabase?.createClient ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY) : null;

const screens = [...document.querySelectorAll("[data-screen]")];
const navItems = [...document.querySelectorAll(".nav-item")];
const authScreen = document.getElementById("auth-screen");
const bottomNav = document.querySelector(".bottom-nav");

function showScreen(name) {
  authScreen.classList.remove("active");
  screens.forEach(screen => screen.classList.toggle("active", screen.dataset.screen === name));
  navItems.forEach(item => item.classList.toggle("selected", item.dataset.go === name));
  bottomNav.classList.add("visible");
  window.scrollTo({ top: 0, behavior: "auto" });
}

function showAuthScreen() {
  screens.forEach(screen => screen.classList.remove("active"));
  authScreen.classList.add("active");
  bottomNav.classList.remove("visible");
  window.scrollTo({ top: 0, behavior: "auto" });
}

document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => showScreen(button.dataset.go));
});
document.getElementById("new-chat").addEventListener("click", () => showScreen("contacts"));
document.getElementById("preview-button").addEventListener("click", () => showScreen("chats"));

const authForm = document.getElementById("auth-form");
const authTitle = document.getElementById("auth-title");
const authSubtitle = document.getElementById("auth-subtitle");
const authSubmit = document.getElementById("auth-submit");
const displayNameField = document.getElementById("display-name-field");
const emailField = document.getElementById("email-field");
const confirmPasswordField = document.getElementById("confirm-password-field");
const passwordInput = document.getElementById("password");
const confirmPasswordInput = document.getElementById("confirm-password");
const usernameInput = document.getElementById("username");
const emailInput = document.getElementById("email");
const formMessage = document.getElementById("form-message");
const recoveryPanel = document.getElementById("recovery-panel");
const recoveryEmail = document.getElementById("recovery-email");
const recoveryComplete = document.getElementById("recovery-complete");
let authMode = "login";
let currentUser = null;
let currentProfile = null;

function setAuthMode(mode) {
  authMode = mode;
  const registering = mode === "register";
  document.querySelectorAll("[data-auth-mode]").forEach(tab => {
    tab.classList.toggle("selected", tab.dataset.authMode === mode);
  });
  authTitle.textContent = registering ? "Создай аккаунт" : "С возвращением";
  authSubtitle.textContent = registering
    ? "Придумай username и укажи почту для подтверждения и восстановления."
    : "Войди по своему username и паролю.";
  authSubmit.textContent = registering ? "Создать аккаунт" : "Войти";
  displayNameField.hidden = !registering;
  emailField.hidden = !registering;
  document.getElementById("forgot-password").hidden = registering;
  recoveryPanel.hidden = true;
  recoveryComplete.hidden = true;
  emailInput.required = registering;
  confirmPasswordField.hidden = !registering;
  confirmPasswordInput.required = registering;
  passwordInput.autocomplete = registering ? "new-password" : "current-password";
  formMessage.textContent = "";
}

document.querySelectorAll("[data-auth-mode]").forEach(tab => {
  tab.addEventListener("click", () => setAuthMode(tab.dataset.authMode));
});

function setBusy(busy) {
  authSubmit.disabled = busy;
  authSubmit.textContent = busy
    ? "Подожди..."
    : authMode === "register" ? "Создать аккаунт" : "Войти";
}

async function enterApp(user) {
  currentUser = user;
  const { data, error } = await sb
    .from("profiles")
    .select("id, username, display_name, avatar_path, created_at")
    .eq("id", user.id)
    .single();

  if (error || !data) {
    formMessage.textContent = "Аккаунт найден, но профиль пока не загрузился. Обнови страницу чуть позже.";
    showScreen("chats");
    return;
  }

  currentProfile = data;
  const profileCard = document.querySelector(".profile-card");
  profileCard.querySelector("h2").textContent = data.display_name;
  profileCard.querySelector(".muted").textContent = "@" + data.username;
  profileCard.querySelector(".avatar").textContent = (data.display_name || data.username || "Т").slice(0, 1).toUpperCase();
  showScreen("chats");
  await updatePresence();
}

async function updatePresence() {
  if (!sb || !currentUser || !navigator.onLine || document.visibilityState === "hidden") return;
  await sb.from("profiles")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("id", currentUser.id);
}

authForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!sb) {
    formMessage.textContent = "Интерфейс открыт, но модуль подключения не загрузился. Проверь интернет и обнови страницу.";
    return;
  }
  const username = usernameInput.value.trim();
  const password = passwordInput.value;

  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
    formMessage.textContent = "Username: 3–24 символа, латинские буквы, цифры или _.";
    return;
  }
  if (password.length < 8) {
    formMessage.textContent = "Пароль должен содержать минимум 8 символов.";
    return;
  }
  if (authMode === "register" && password !== confirmPasswordInput.value) {
    formMessage.textContent = "Пароли не совпадают. Проверь оба поля.";
    return;
  }

  setBusy(true);
  formMessage.textContent = "";

  try {
    if (authMode === "register") {
      const email = emailInput.value.trim();
      const displayName = document.getElementById("display-name").value.trim() || username;
      if (!email) throw new Error("Укажи электронную почту.");
      if (displayName.length > 32) throw new Error("Имя должно быть не длиннее 32 символов.");

      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { username: username.toLowerCase(), display_name: displayName } }
      });
      if (error) throw error;

      if (data.session) {
        await enterApp(data.user);
      } else {
        formMessage.textContent = "Аккаунт создан. Проверь почту и подтверди адрес, затем войди по username.";
      }
    } else {
      const response = await fetch(SUPABASE_URL + "/functions/v1/username-login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": SUPABASE_PUBLISHABLE_KEY
        },
        body: JSON.stringify({ username, password })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Не удалось войти.");

      const { data, error } = await sb.auth.setSession({
        access_token: result.access_token,
        refresh_token: result.refresh_token
      });
      if (error) throw error;
      await enterApp(data.user || data.session.user);
    }
  } catch (error) {
    const message = error?.message || "Что-то пошло не так. Попробуй ещё раз.";
    if (message.toLowerCase().includes("duplicate key") || message.toLowerCase().includes("profiles_username_lower_uidx")) {
      formMessage.textContent = "Этот username уже занят. Придумай другой.";
    } else if (message.toLowerCase().includes("already registered")) {
      formMessage.textContent = "Эта почта уже зарегистрирована.";
    } else {
      formMessage.textContent = message;
    }
  } finally {
    setBusy(false);
  }
});

document.getElementById("forgot-password").addEventListener("click", () => {
  recoveryPanel.hidden = !recoveryPanel.hidden;
  if (!recoveryPanel.hidden) recoveryEmail.focus();
});

document.getElementById("send-recovery").addEventListener("click", async () => {
  if (!sb) {
    formMessage.textContent = "Для восстановления пароля нужно подключение к интернету. Обнови страницу и попробуй ещё раз.";
    return;
  }
  const email = recoveryEmail.value.trim();
  if (!email) {
    formMessage.textContent = "Введи почту, привязанную к аккаунту.";
    return;
  }
  const button = document.getElementById("send-recovery");
  button.disabled = true;
  formMessage.textContent = "";
  try {
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin
    });
    if (error) throw error;
    formMessage.textContent = "Если аккаунт с этой почтой существует, письмо для восстановления уже отправлено.";
  } catch (error) {
    formMessage.textContent = error?.message || "Не удалось отправить письмо.";
  } finally {
    button.disabled = false;
  }
});

document.getElementById("update-password").addEventListener("click", async () => {
  if (!sb) return;
  const nextPassword = document.getElementById("new-password").value;
  const repeatedPassword = document.getElementById("repeat-new-password").value;
  if (nextPassword.length < 8) {
    formMessage.textContent = "Новый пароль должен содержать минимум 8 символов.";
    return;
  }
  if (nextPassword !== repeatedPassword) {
    formMessage.textContent = "Пароли не совпадают.";
    return;
  }
  const button = document.getElementById("update-password");
  button.disabled = true;
  const { error } = await sb.auth.updateUser({ password: nextPassword });
  button.disabled = false;
  if (error) {
    formMessage.textContent = error.message || "Не удалось обновить пароль.";
    return;
  }
  await sb.auth.signOut();
  currentUser = null;
  currentProfile = null;
  recoveryComplete.hidden = true;
  setAuthMode("login");
  showAuthScreen();
  formMessage.textContent = "Пароль обновлён. Теперь войди с новым паролем.";
});

if (sb) {
  sb.auth.onAuthStateChange(event => {
    if (event === "PASSWORD_RECOVERY") {
      showAuthScreen();
      recoveryPanel.hidden = true;
      recoveryComplete.hidden = false;
      formMessage.textContent = "Придумай новый пароль для аккаунта.";
      document.getElementById("new-password").focus();
    }
  });
}

document.getElementById("sign-out").addEventListener("click", async () => {
  if (sb) await sb.auth.signOut();
  currentUser = null;
  currentProfile = null;
  setAuthMode("login");
  showAuthScreen();
});

const connection = document.querySelector(".connection");
const connectionLabel = document.getElementById("connection-label");
function updateConnection() {
  const online = navigator.onLine;
  connection.classList.toggle("online", online);
  connectionLabel.textContent = online ? "Есть подключение" : "Нет сети";
}
window.addEventListener("online", updateConnection);
window.addEventListener("offline", updateConnection);
document.addEventListener("visibilitychange", updatePresence);
updateConnection();
window.setInterval(updatePresence, 60000);

async function restoreSession() {
  if (!sb) {
    showAuthScreen();
    return;
  }
  const { data, error } = await sb.auth.getSession();
  if (!error && data.session?.user) {
    await enterApp(data.session.user);
  } else {
    showAuthScreen();
  }
}
restoreSession();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
