const screens = [...document.querySelectorAll("[data-screen]")];
const navItems = [...document.querySelectorAll(".nav-item")];
const authScreen = document.getElementById("auth-screen");
const bottomNav = document.querySelector(".bottom-nav");

function showScreen(name){
  authScreen.classList.remove("active");
  screens.forEach(screen => screen.classList.toggle("active", screen.dataset.screen === name));
  navItems.forEach(item => item.classList.toggle("selected", item.dataset.go === name));
  bottomNav.classList.add("visible");
  window.scrollTo({top:0,behavior:"auto"});
}
document.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", () => showScreen(button.dataset.go)));
document.getElementById("new-chat").addEventListener("click", () => showScreen("contacts"));
document.getElementById("preview-button").addEventListener("click", () => showScreen("chats"));

const authForm = document.getElementById("auth-form");
const authTitle = document.getElementById("auth-title");
const authSubtitle = document.getElementById("auth-subtitle");
const authSubmit = document.getElementById("auth-submit");
const displayNameField = document.getElementById("display-name-field");
const confirmPasswordField = document.getElementById("confirm-password-field");
const passwordInput = document.getElementById("password");
const confirmPasswordInput = document.getElementById("confirm-password");
const formMessage = document.getElementById("form-message");
let authMode = "login";

function setAuthMode(mode){
  authMode = mode;
  const registering = mode === "register";
  document.querySelectorAll("[data-auth-mode]").forEach(tab => tab.classList.toggle("selected", tab.dataset.authMode === mode));
  authTitle.textContent = registering ? "Создай аккаунт" : "С возвращением";
  authSubtitle.textContent = registering ? "Для начала понадобится только username и пароль." : "Войди, чтобы продолжить общение.";
  authSubmit.textContent = registering ? "Создать аккаунт" : "Войти";
  displayNameField.hidden = !registering;
  confirmPasswordField.hidden = !registering;
  confirmPasswordInput.required = registering;
  passwordInput.autocomplete = registering ? "new-password" : "current-password";
  formMessage.textContent = "";
}
document.querySelectorAll("[data-auth-mode]").forEach(tab => tab.addEventListener("click", () => setAuthMode(tab.dataset.authMode)));

authForm.addEventListener("submit", event => {
  event.preventDefault();
  const username = document.getElementById("username").value.trim();
  const password = passwordInput.value;
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)){
    formMessage.textContent = "Username: 3–24 символа, латинские буквы, цифры или _.";
    return;
  }
  if (password.length < 8){
    formMessage.textContent = "Пароль должен содержать минимум 8 символов.";
    return;
  }
  if (authMode === "register" && password !== confirmPasswordInput.value){
    formMessage.textContent = "Пароли не совпадают. Проверь оба поля.";
    return;
  }
  formMessage.textContent = "Интерфейс готов. Реальная авторизация появится после подключения защищённого сервера.";
});

const connection = document.querySelector(".connection");
const connectionLabel = document.getElementById("connection-label");
function updateConnection(){
  const online = navigator.onLine;
  connection.classList.toggle("online", online);
  connectionLabel.textContent = online ? "Есть подключение" : "Нет сети";
}
window.addEventListener("online", updateConnection);
window.addEventListener("offline", updateConnection);
updateConnection();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}