const screens = [...document.querySelectorAll("[data-screen]")];
const navItems = [...document.querySelectorAll(".nav-item")];
function showScreen(name){
  screens.forEach(screen => screen.classList.toggle("active", screen.dataset.screen === name));
  navItems.forEach(item => item.classList.toggle("selected", item.dataset.go === name));
  window.scrollTo({top:0,behavior:"auto"});
}
document.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", () => showScreen(button.dataset.go)));
document.getElementById("new-chat").addEventListener("click", () => showScreen("contacts"));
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