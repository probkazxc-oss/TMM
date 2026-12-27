const SUPABASE_URL = "https://wojharzjgqqafxbgjxpu.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_qFgCeJa6Gs9Rar--j3vXng_QUCgi6MG";
const ACCOUNT_LIMIT=3,ACCOUNT_RECORDS_KEY="tmm-account-records-v1",ACTIVE_ACCOUNT_KEY="tmm-active-account-v1";
const createAuthClient=storageKey=>window.supabase?.createClient?window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{storageKey,persistSession:true,autoRefreshToken:true}}):null;
const accountClients=[createAuthClient("sb-wojharzjgqqafxbgjxpu-auth-token"),createAuthClient("tmm-auth-account-2"),createAuthClient("tmm-auth-account-3")];
let sb=accountClients[0],activeSlot=0,pendingSlot=0,addingAccount=false;
function readAccountRecords(){try{return JSON.parse(localStorage.getItem(ACCOUNT_RECORDS_KEY)||"{}")}catch{return {}}}
function writeAccountRecords(records){try{localStorage.setItem(ACCOUNT_RECORDS_KEY,JSON.stringify(records))}catch{}}
function saveAccountRecord(slot,user,profile){const records=readAccountRecords();records[slot]={userId:user.id,username:profile.username,displayName:profile.display_name||profile.username,avatarPath:profile.avatar_path||null,bio:profile.bio||""};writeAccountRecords(records);try{localStorage.setItem(ACTIVE_ACCOUNT_KEY,String(slot))}catch{}}
function accountInitial(record){return(record.displayName||record.username||"Т").slice(0,1).toUpperCase()}

const screens = [...document.querySelectorAll("[data-screen]")];
const navItems = [...document.querySelectorAll(".nav-item")];
const authScreen = document.getElementById("auth-screen");
const startupScreen=document.createElement("div");
startupScreen.id="tmm-startup-screen";
startupScreen.textContent="Загружаем ТММ…";
startupScreen.style.cssText="position:fixed;inset:0;z-index:2000;display:flex;align-items:center;justify-content:center;background:#111014;color:#f7f4fb;font:600 18px system-ui";
document.body.append(startupScreen);
authScreen.classList.remove("active");
const bottomNav = document.querySelector(".bottom-nav");
let activeScreen = "chats";
let lastSectionBeforeConversation = "chats";
let conversationBackEntry=false;
function pushBackEntry() {
  try { window.history.pushState({ tmmBack: true }, "", window.location.href); } catch {}
}

function hideStartupScreen(){startupScreen.remove();}
function showScreen(name) {
  hideStartupScreen();
  if (name === "conversation" && activeScreen !== "conversation") {
    lastSectionBeforeConversation = activeScreen;
  }
  activeScreen = name;
  window.dispatchEvent(new CustomEvent("tmm:screen-change", { detail: { screen: name } }));
  view.classList.toggle("conversation-open", name === "conversation");
  authScreen.classList.remove("active");
  screens.forEach(screen => screen.classList.toggle("active", screen.dataset.screen === name));
  navItems.forEach(item => item.classList.toggle("selected", item.dataset.go === name));
  bottomNav.classList.toggle("visible", name !== "conversation");
  navItems.forEach(item => item.classList.toggle("selected", item.dataset.go === (name === "conversation" ? "chats" : name)));
  window.scrollTo({ top: 0, behavior: "auto" });
}

function showAuthScreen() {
  hideStartupScreen();
  activeScreen = "auth";
  view.classList.remove("conversation-open");
  screens.forEach(screen => screen.classList.remove("active"));
  authScreen.classList.add("active");
  bottomNav.classList.remove("visible");
  window.scrollTo({ top: 0, behavior: "auto" });
}

document.querySelector(".brand")?.addEventListener("click", event => {
  event.preventDefault();
  if (currentUser) showScreen("chats");
});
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

const PUSH_DEVICE_ID_KEY = "tmm-push-device-id-v1";
function getPushDeviceId(){
  let id="";
  try{id=localStorage.getItem(PUSH_DEVICE_ID_KEY)||"";}catch{}
  if(!id){
    id=globalThis.crypto?.randomUUID?.()||("tmm-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2));
    try{localStorage.setItem(PUSH_DEVICE_ID_KEY,id);}catch{}
  }
  return id;
}
async function saveNativePushToken(token){
  if(!token)return;
  const deviceId=getPushDeviceId();
  for(let slot=0;slot<accountClients.length;slot++){
    const client=accountClients[slot];
    if(!client)continue;
    try{
      const {data,error}=await client.auth.getSession();
      const user=data?.session?.user;
      if(error||!user)continue;
      const result=await client.from("push_devices").upsert({
        user_id:user.id,
        device_id:deviceId,
        platform:"android",
        fcm_token:token,
        updated_at:new Date().toISOString()
      },{onConflict:"user_id,device_id"});
      if(result.error)console.warn("TMM push token save failed for account slot",slot,result.error.message);
    }catch(error){console.warn("TMM push token registration failed:",error?.message||error);}
  }
}
async function removeNativePushDevice(user,client){
  if(!user||!client||!navigator.onLine)return;
  const {error}=await client.from("push_devices").delete()
    .eq("user_id",user.id).eq("device_id",getPushDeviceId());
  if(error)console.warn("TMM push device cleanup failed:",error.message);
}
function startNativePushRegistration(){
  // Do not register before an account session is ready: FCM may return
  // immediately and the token would otherwise be lost before login.
  if(!currentUser)return;
  if(window.TMMPush?.register)window.TMMPush.register();
}
window.tmmPushTokenHandler=saveNativePushToken;
window.addEventListener("tmm-push-ready",startNativePushRegistration);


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
document.querySelector(".auth-tabs")?.addEventListener("click", event => {
  const tab=event.target.closest("[data-auth-mode]");
  if(!tab||tab.hidden||tab.disabled)return;
  setAuthMode(tab.dataset.authMode);
});

function setBusy(busy) {
  authSubmit.disabled = busy;
  authSubmit.textContent = busy
    ? "Подожди..."
    : authMode === "register" ? "Создать аккаунт" : "Войти";
}

const TMM_APPEARANCE=window.TMMAppearance;
const TMM_NETWORK=window.TMMNetworkPreferences;
const TMM_THEME_KEY=TMM_APPEARANCE?.themeKey||"tmm-theme";
const TMM_STYLE_KEY=TMM_APPEARANCE?.styleKey||"tmm-app-style-v1";
function renderAppearanceControls(preferences){
  const stylePicker=document.getElementById("tmm-style");
  const themePicker=document.getElementById("tmm-theme");
  if(stylePicker)stylePicker.value=preferences.style;
  if(themePicker){
    const themes=TMM_APPEARANCE?.getThemes(preferences.style)||[{value:"dark",label:"Тёмная"},{value:"light",label:"Светлая"}];
    themePicker.replaceChildren(...themes.map(item=>{
      const option=document.createElement("option");option.value=item.value;option.textContent=item.label;return option;
    }));
    themePicker.value=preferences.theme;
  }
}
function applyTmmTheme(theme){
  const style=document.body.dataset.style||localStorage.getItem(TMM_STYLE_KEY)||"classic";
  const preferences=TMM_APPEARANCE?.apply(style,theme,document.body)||{style:"classic",theme:theme==="light"?"light":"dark"};
  document.body.dataset.style=preferences.style;
  document.body.dataset.theme=preferences.theme;
  renderAppearanceControls(preferences);
  try{localStorage.setItem(TMM_STYLE_KEY,preferences.style);localStorage.setItem(TMM_THEME_KEY,preferences.theme)}catch{}
}
function applyTmmStyle(style){
  const currentTheme=document.body.dataset.theme||localStorage.getItem(TMM_THEME_KEY)||"dark";
  const preferences=TMM_APPEARANCE?.apply(style,currentTheme,document.body)||{style:"classic",theme:"dark"};
  document.body.dataset.style=preferences.style;
  document.body.dataset.theme=preferences.theme;
  renderAppearanceControls(preferences);
  try{localStorage.setItem(TMM_STYLE_KEY,preferences.style);localStorage.setItem(TMM_THEME_KEY,preferences.theme)}catch{}
}
applyTmmStyle(localStorage.getItem(TMM_STYLE_KEY)||"classic");
applyTmmTheme(localStorage.getItem(TMM_THEME_KEY)||"dark");
const dataSaverToggle=document.getElementById("tmm-data-saver");
if(dataSaverToggle)dataSaverToggle.checked=!!TMM_NETWORK?.getDataSaver();
dataSaverToggle?.addEventListener("change",()=>{
  const saved=TMM_NETWORK?.setDataSaver(dataSaverToggle.checked);
  if(!saved){dataSaverToggle.checked=!!TMM_NETWORK?.getDataSaver();window.alert("Не удалось сохранить режим экономии трафика на этом устройстве.");}
});
document.getElementById("tmm-style")?.addEventListener("change",event=>applyTmmStyle(event.target.value));
const TMM_WALLPAPER_KEY="tmm-wallpaper-v1";
const TMM_WALLPAPERS=new Set(["none","neon","forest","space","secret","gold"]);
function applyTmmWallpaper(wallpaper){
  const value=TMM_WALLPAPERS.has(wallpaper)?wallpaper:"none";
  document.body.dataset.wallpaper=value;
  document.querySelectorAll("[data-wallpaper-choice]").forEach(button=>{
    const selected=button.dataset.wallpaperChoice===value;
    button.classList.toggle("selected",selected);
    button.setAttribute("aria-pressed",String(selected));
  });
  try{localStorage.setItem(TMM_WALLPAPER_KEY,value)}catch{}
}
applyTmmWallpaper(localStorage.getItem(TMM_WALLPAPER_KEY)||"none");
function applyTmmChatWallpaper(conversationId, wallpaper, persist = false) {
  if (!conversationId || !currentUser?.id) return false;
  const preferences = window.TMMChatPreferences;
  const value = preferences?.normalizeWallpaper(wallpaper) || "none";
  if (persist && !preferences?.setChatWallpaper(currentUser.id, conversationId, value)) {
    const previous = preferences?.getChatWallpaper(currentUser.id, conversationId) || "none";
    const screen = document.querySelector('.conversation-screen[data-screen="conversation"]');
    if (screen) {
      if (previous === "none") delete screen.dataset.chatWallpaper;
      else screen.dataset.chatWallpaper = previous;
    }
    const picker = document.getElementById("chat-wallpaper-select");
    if (picker) picker.value = previous;
    window.alert("Не удалось сохранить фон на этом устройстве. Проверь доступ к локальному хранилищу.");
    return false;
  }
  const screen = document.querySelector('.conversation-screen[data-screen="conversation"]');
  if (screen) {
    if (value === "none") delete screen.dataset.chatWallpaper;
    else screen.dataset.chatWallpaper = value;
  }
  const picker = document.getElementById("chat-wallpaper-select");
  if (picker) picker.value = value;
  return true;
}
document.getElementById("wallpaper-picker")?.addEventListener("click",event=>{
  const choice=event.target.closest("[data-wallpaper-choice]");
  if(choice)applyTmmWallpaper(choice.dataset.wallpaperChoice);
});

function renderPrivacySettings(profile=currentProfile){
  const username=document.getElementById("settings-username");
  if(username)username.textContent="@"+(profile?.username||"—");
  const online=document.getElementById("privacy-online");
  const lastSeen=document.getElementById("privacy-last-seen");
  if(online)online.checked=profile?.show_online_status!==false;
  if(lastSeen)lastSeen.checked=profile?.show_last_seen!==false;
}
document.getElementById("tmm-theme")?.addEventListener("change",event=>applyTmmTheme(event.target.value));
async function savePrivacySetting(column,value){
  if(!currentUser||!sb||!navigator.onLine){
    window.alert("Для изменения конфиденциальности нужно подключение к интернету.");
    renderPrivacySettings();
    return;
  }
  const client=sb,userId=currentUser.id;
  const {data,error}=await client.from("profiles").update({[column]:value}).eq("id",userId).select("id").maybeSingle();
  if(error||!data){
    console.warn("TMM privacy setting update failed:",error?.message||"profile row was not updated");
    window.alert("Не удалось сохранить настройку. Проверь подключение и попробуй ещё раз.");
    renderPrivacySettings();
    return;
  }
  if(currentProfile)currentProfile[column]=value;
}
document.getElementById("privacy-online")?.addEventListener("change",event=>savePrivacySetting("show_online_status",event.target.checked));
document.getElementById("privacy-last-seen")?.addEventListener("change",event=>savePrivacySetting("show_last_seen",event.target.checked));

const profileEditor=document.getElementById("profile-editor");
const profileEditorStatus=document.getElementById("profile-editor-status");
function setProfileEditorStatus(message,isError=false){
  if(!profileEditorStatus)return;
  profileEditorStatus.textContent=message;
  profileEditorStatus.classList.toggle("error",isError);
}
document.getElementById("edit-profile-button")?.addEventListener("click",()=>{
  if(!currentUser)return;
  renderOwnProfile(currentProfile||{});
  profileEditor.hidden=!profileEditor.hidden;
  setProfileEditorStatus("");
  if(!profileEditor.hidden)document.getElementById("profile-display-name")?.focus();
});
document.getElementById("cancel-profile-edit")?.addEventListener("click",()=>{
  profileEditor.hidden=true;
  setProfileEditorStatus("");
});
document.getElementById("save-profile-button")?.addEventListener("click",async()=>{
  if(!currentUser||!sb||!navigator.onLine){setProfileEditorStatus("Для сохранения нужен интернет.",true);return;}
  const display_name=document.getElementById("profile-display-name").value.trim();
  const bio=document.getElementById("profile-bio").value.trim();
  if(!display_name){setProfileEditorStatus("Имя не может быть пустым.",true);return;}
  if(display_name.length>32){setProfileEditorStatus("Имя должно быть не длиннее 32 символов.",true);return;}
  if(bio.length>160){setProfileEditorStatus("Описание должно быть не длиннее 160 символов.",true);return;}
  const client=sb,userId=currentUser.id,button=document.getElementById("save-profile-button");
  button.disabled=true;setProfileEditorStatus("Сохраняем…");
  try{
    const {data,error}=await client.from("profiles").update({display_name,bio})
      .eq("id",userId)
      .select("id,username,display_name,avatar_path,bio,created_at,show_last_seen,show_online_status")
      .maybeSingle();
    if(error||!data)throw error||new Error("Профиль не был обновлён.");
    if(client!==sb||currentUser?.id!==userId)return;
    currentProfile={...currentProfile,...data};
    saveAccountRecord(activeSlot,currentUser,currentProfile);
    renderOwnProfile(currentProfile);renderPrivacySettings(currentProfile);renderAccountManager();
    setProfileEditorStatus("Изменения сохранены.");
  }catch(error){
    setProfileEditorStatus(error?.message||"Не удалось сохранить профиль.",true);
  }finally{button.disabled=false;}
});
document.getElementById("choose-avatar-button")?.addEventListener("click",()=>{
  document.getElementById("avatar-file-input")?.click();
});
async function compressAvatarImage(file){
  if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("Выбери изображение JPG, PNG или WebP.");
  if(file.size>5*1024*1024)throw new Error("Файл слишком большой. Максимум 5 МБ.");
  if(!("createImageBitmap" in window))return file;
  const bitmap=await createImageBitmap(file);
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
  const context=canvas.getContext("2d");
  const scale=Math.max(512/bitmap.width,512/bitmap.height);
  const width=bitmap.width*scale,height=bitmap.height*scale;
  context.drawImage(bitmap,(512-width)/2,(512-height)/2,width,height);
  bitmap.close?.();
  return await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",0.82))||file;
}
async function uploadProfileAvatar(file){
  if(!currentUser||!sb||!navigator.onLine)throw new Error("Для загрузки аватарки нужен интернет.");
  const client=sb,userId=currentUser.id,oldPath=currentProfile?.avatar_path||null;
  const blob=await compressAvatarImage(file);
  const extension=blob.type==="image/webp"?"webp":blob.type==="image/png"?"png":"jpg";
  const path=`${userId}/${Date.now()}-${crypto.randomUUID().slice(0,8)}.${extension}`;
  const {error:uploadError}=await client.storage.from("avatars").upload(path,blob,{
    cacheControl:"3600",contentType:blob.type||file.type,upsert:false
  });
  if(uploadError)throw uploadError;
  if(client!==sb||currentUser?.id!==userId){
    await client.storage.from("avatars").remove([path]);
    return;
  }
  const {data,error}=await client.from("profiles").update({avatar_path:path})
    .eq("id",userId).select("avatar_path").maybeSingle();
  if(error||!data){
    await client.storage.from("avatars").remove([path]);
    throw error||new Error("Не удалось сохранить ссылку на аватарку.");
  }
  if(client!==sb||currentUser?.id!==userId){
    if(oldPath&&oldPath.startsWith(userId+"/"))await client.storage.from("avatars").remove([oldPath]);
    return;
  }
  currentProfile={...currentProfile,avatar_path:path};
  saveAccountRecord(activeSlot,currentUser,currentProfile);
  renderOwnProfile(currentProfile);renderAccountManager();refreshChats();
  if(oldPath&&oldPath.startsWith(userId+"/"))await client.storage.from("avatars").remove([oldPath]);
}
document.getElementById("avatar-file-input")?.addEventListener("change",async event=>{
  const file=event.target.files?.[0];if(!file)return;
  const button=document.getElementById("choose-avatar-button");
  button.disabled=true;setProfileEditorStatus("Обрабатываем фотографию…");
  try{await uploadProfileAvatar(file);setProfileEditorStatus("Аватарка обновлена.");}
  catch(error){setProfileEditorStatus(error?.message||"Не удалось загрузить аватарку.",true);}
  finally{button.disabled=false;event.target.value="";}
});
document.getElementById("remove-avatar-button")?.addEventListener("click",async()=>{
  if(!currentUser||!sb||!navigator.onLine){setProfileEditorStatus("Для удаления аватарки нужен интернет.",true);return;}
  const client=sb,userId=currentUser.id,oldPath=currentProfile?.avatar_path;
  if(!oldPath)return;
  const button=document.getElementById("remove-avatar-button");button.disabled=true;
  try{
    const {data,error}=await client.from("profiles").update({avatar_path:null})
      .eq("id",userId).select("avatar_path").maybeSingle();
    if(error||!data)throw error||new Error("Не удалось убрать аватарку.");
    if(client!==sb||currentUser?.id!==userId){
      if(oldPath.startsWith(userId+"/"))await client.storage.from("avatars").remove([oldPath]);
      return;
    }
    currentProfile={...currentProfile,avatar_path:null};
    saveAccountRecord(activeSlot,currentUser,currentProfile);
    renderOwnProfile(currentProfile);renderAccountManager();refreshChats();
    if(oldPath.startsWith(userId+"/"))await client.storage.from("avatars").remove([oldPath]);
    setProfileEditorStatus("Аватарка удалена.");
  }catch(error){setProfileEditorStatus(error?.message||"Не удалось удалить аватарку.",true);}
  finally{button.disabled=false;}
});

async function enterApp(user) {
  currentUser=user;
  startNativePushRegistration();
  currentProfile=null;
  const meta=user.user_metadata||{};
  const records=readAccountRecords();
  const saved=records[activeSlot];
  const cachedProfile=saved?.userId===user.id
    ?{id:user.id,username:saved.username,display_name:saved.displayName||saved.username,avatar_path:saved.avatarPath||null,bio:saved.bio||""}
    :{id:user.id,username:meta.username||"",display_name:meta.display_name||meta.username||"",avatar_path:null,bio:meta.bio||""};
  if(cachedProfile.username)saveAccountRecord(activeSlot,user,cachedProfile);
  currentProfile=cachedProfile;
  renderOwnProfile(cachedProfile);
  renderPrivacySettings(cachedProfile);
  showScreen("chats");
  renderAccountManager();
  await refreshChats({cacheOnly:true});
  if(navigator.onLine){
    // Cached chats are already visible. Network work must not serialize startup.
    const startupTasks=[
      ["profile",()=>refreshOwnProfile(sb,user)],
      ["presence",()=>updatePresence()],
      ["chat list",()=>refreshChats()],
      ["realtime",()=>setupInboxRealtime()],
      ["pending messages",()=>flushPendingMessages()]
    ];
    void Promise.allSettled(startupTasks.map(([,run])=>Promise.resolve().then(run)))
      .then(results=>results.forEach((result,index)=>{
        if(result.status==="rejected"){
          console.warn("TMM background startup task failed:",startupTasks[index][0],result.reason?.message||result.reason);
        }
      }));
  }else{
    formMessage.textContent="Нет подключения. Показаны сохранённые данные аккаунта.";
  }
}

let resumeRefreshPromise=null;
let lastResumeRefreshAt=0;

async function refreshOwnProfile(client=sb,user=currentUser){
  if(!client||!user||!navigator.onLine)return false;
  const slot=activeSlot;
  let profileResult=await client.from("profiles")
    .select("id,username,display_name,avatar_path,bio,created_at,show_last_seen,show_online_status")
    .eq("id",user.id).maybeSingle();
  if(profileResult.error||!profileResult.data){
    console.warn("TMM profile load failed:",profileResult.error?.message||"profile row missing");
    profileResult=await client.from("profile_directory")
      .select("id,username,display_name,avatar_path,bio,status")
      .eq("id",user.id).maybeSingle();
  }
  if(client!==sb||currentUser?.id!==user.id)return false;
  if(!profileResult.data){
    console.warn("TMM profile refresh failed:",profileResult.error?.message||"profile row missing");
    return false;
  }
  const base=currentProfile?.id===user.id?currentProfile:{id:user.id};
  currentProfile={...base,...profileResult.data};
  saveAccountRecord(slot,user,currentProfile);
  renderOwnProfile(currentProfile);
  renderPrivacySettings(currentProfile);
  renderAccountManager();
  return true;
}

async function refreshAppDataAfterResume(){
  if(!currentUser||!sb||!navigator.onLine||document.visibilityState==="hidden")return;
  if(resumeRefreshPromise)return resumeRefreshPromise;
  if(Date.now()-lastResumeRefreshAt<4000)return;
  lastResumeRefreshAt=Date.now();
  const client=sb,user=currentUser;
  resumeRefreshPromise=(async()=>{
    try{
      await refreshOwnProfile(client,user);
      if(client!==sb||currentUser?.id!==user.id)return;
      await refreshChats();
      if(client!==sb||currentUser?.id!==user.id)return;
      if(activeConversation&&activePeer){
        await refreshActivePeerStatus(activePeer.id,activeConversation.id);
      }
      if(!inboxChannel)await setupInboxRealtime();
      await updatePresence();
    }catch(error){
      console.warn("TMM foreground data refresh failed:",error?.message||error);
    }finally{
      resumeRefreshPromise=null;
    }
  })();
  return resumeRefreshPromise;
}

let presencePaused=false;
const presenceQueues=new Map();
const presenceHeartbeatPromises=new Map();
const presenceReleasePromises=new Map();
const lastPresenceHeartbeatAt=new Map();
const lastPresenceReleaseAt=new Map();
function enqueuePresenceTask(userId,task){
  const previous=presenceQueues.get(userId)||Promise.resolve();
  const next=previous.catch(()=>{}).then(task);
  presenceQueues.set(userId,next);
  return next.finally(()=>{if(presenceQueues.get(userId)===next)presenceQueues.delete(userId);});
}
async function updatePresence() {
  const client=sb,user=currentUser;
  if(presencePaused||!client||!user||!navigator.onLine||document.visibilityState==="hidden")return;
  const pending=presenceHeartbeatPromises.get(user.id);
  if(pending)return pending;
  if(Date.now()-(lastPresenceHeartbeatAt.get(user.id)||0)<50000)return;
  const task=enqueuePresenceTask(user.id,async()=>{
    if(presencePaused||sb!==client||currentUser?.id!==user.id||!navigator.onLine||document.visibilityState==="hidden")return;
    const {error}=await client.from("profiles")
      .update({presence_status:"В сети",last_seen_at:new Date().toISOString()})
      .eq("id",user.id);
    if(error)console.warn("TMM presence heartbeat failed:",error.message);
    else{
      lastPresenceHeartbeatAt.set(user.id,Date.now());
      lastPresenceReleaseAt.delete(user.id);
    }
  });
  presenceHeartbeatPromises.set(user.id,task);
  try{return await task;}
  finally{if(presenceHeartbeatPromises.get(user.id)===task)presenceHeartbeatPromises.delete(user.id);}
}
async function releasePresence(user=currentUser,client=sb) {
  if(!client||!user)return false;
  const pending=presenceReleasePromises.get(user.id);
  if(pending)return pending;
  if(Date.now()-(lastPresenceReleaseAt.get(user.id)||0)<15000)return true;
  const task=enqueuePresenceTask(user.id,async()=>{
    const {error}=await client.from("profiles")
      .update({presence_status:"Не в сети",last_seen_at:new Date().toISOString()})
      .eq("id",user.id);
    if(error){
      console.warn("TMM presence release failed:",error.message);
      return false;
    }
    lastPresenceReleaseAt.set(user.id,Date.now());
    lastPresenceHeartbeatAt.delete(user.id);
    return true;
  });
  presenceReleasePromises.set(user.id,task);
  try{return await task;}
  finally{if(presenceReleasePromises.get(user.id)===task)presenceReleasePromises.delete(user.id);}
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

      const targetClient=accountClients[pendingSlot];
      const { data, error } = await targetClient.auth.signUp({
        email,
        password,
        options: { data: { username: username.toLowerCase(), display_name: displayName } }
      });
      if (error) throw error;

      if(data.session){
        presencePaused=true;
        if(currentUser){const released=await releasePresence(currentUser,sb);if(!released)throw new Error("Не удалось подтвердить выход с предыдущего аккаунта. Проверь соединение и повтори переключение.");}
        if(inboxChannel&&sb)await sb.removeChannel(inboxChannel);
        inboxChannel=null;
        if(inboxChannel&&sb)await sb.removeChannel(inboxChannel);
      inboxChannel=null;
      if(messageChannel&&sb)await sb.removeChannel(messageChannel);
        messageChannel=null;activeConversation=null;activePeer=null;loadedMessages=new Map();
        sb=targetClient;activeSlot=pendingSlot;addingAccount=false;presencePaused=false;
        await enterApp(data.user);
        const cancelAdd=document.getElementById("cancel-add-account");if(cancelAdd)cancelAdd.hidden=true;
        document.querySelectorAll("[data-auth-mode]").forEach(tab=>tab.hidden=false);
      }
      else{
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

      const targetClient=accountClients[pendingSlot];
      const { data, error } = await targetClient.auth.setSession({
        access_token: result.access_token,
        refresh_token: result.refresh_token
      });
      if(error)throw error;
      presencePaused=true;
      if(currentUser){const released=await releasePresence(currentUser,sb);if(!released)throw new Error("Не удалось подтвердить выход с предыдущего аккаунта. Проверь соединение и повтори переключение.");}
      if(inboxChannel&&sb)await sb.removeChannel(inboxChannel);
      inboxChannel=null;
      if(messageChannel&&sb)await sb.removeChannel(messageChannel);
      messageChannel=null;activeConversation=null;activePeer=null;loadedMessages=new Map();
      sb=targetClient;activeSlot=pendingSlot;addingAccount=false;presencePaused=false;
      await enterApp(data.user||data.session.user);
      const cancelAdd=document.getElementById("cancel-add-account");if(cancelAdd)cancelAdd.hidden=true;
      document.querySelectorAll("[data-auth-mode]").forEach(tab=>tab.hidden=false);
    }
  } catch (error) {
    presencePaused=false;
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
  presencePaused=true;
  if(currentUser&&!(await releasePresence(currentUser,sb))){
    presencePaused=false;
    formMessage.textContent="Не удалось подтвердить выход с аккаунта. Пароль уже обновлён, но сеанс оставлен активным. Проверь интернет.";
    return;
  }
  await removeNativePushDevice(currentUser,sb);
  await sb.auth.signOut();
  currentUser = null;
  currentProfile = null;
  presencePaused=false;
  recoveryComplete.hidden = true;
  setAuthMode("login");
  showAuthScreen();
  formMessage.textContent = "Пароль обновлён. Теперь войди с новым паролем.";
});

accountClients.forEach((client,slot)=>{
  if(!client)return;
  client.auth.onAuthStateChange(event=>{
    if(slot===activeSlot&&event==="PASSWORD_RECOVERY"){
      showAuthScreen();
      recoveryPanel.hidden = true;
      recoveryComplete.hidden = false;
      formMessage.textContent = "Придумай новый пароль для аккаунта.";
      document.getElementById("new-password").focus();
    }
  });
});

document.getElementById("sign-out").addEventListener("click",async()=>{
  const leavingSlot=activeSlot;
  presencePaused=true;
  if(currentUser&&!(await releasePresence(currentUser,sb))){
    presencePaused=false;
    window.alert("Не удалось подтвердить выход с аккаунта. Проверь интернет и повтори попытку.");
    return;
  }
  if(sb)await removeNativePushDevice(currentUser,sb);
  if(sb)await sb.auth.signOut();
  const records=readAccountRecords();delete records[leavingSlot];writeAccountRecords(records);
  currentUser=null;currentProfile=null;
  if(inboxChannel&&sb)await sb.removeChannel(inboxChannel);
  inboxChannel=null;
  if(messageChannel&&sb)await sb.removeChannel(messageChannel);
  messageChannel=null;activeConversation=null;
  const remaining=[];
  for(let i=0;i<ACCOUNT_LIMIT;i++){const result=await accountClients[i].auth.getSession();if(result.data.session?.user)remaining.push(i)}
  if(remaining.length)await activateAccount(remaining[0]);
  else{presencePaused=false;activeSlot=0;pendingSlot=0;sb=accountClients[0];setAuthMode("login");showAuthScreen()}
});


/* TMM messaging: contacts, one-to-one conversations and resilient text sending. */
const contactSearch = document.getElementById("username-search");
const contactResults = document.getElementById("contact-results");
const chatList = document.getElementById("chat-list");
const messageList = document.getElementById("message-list");
let pinChatToLatest=false;
function scrollMessageListToLatest(force=false){
  if(!messageList)return;
  const distance=messageList.scrollHeight-messageList.scrollTop-messageList.clientHeight;
  if(!force&&!pinChatToLatest&&distance>180)return;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(messageList.isConnected)messageList.scrollTop=messageList.scrollHeight;
  }));
}
function revealChatAtLatest(){
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(!messageList?.isConnected)return;
    messageList.scrollTop=messageList.scrollHeight;
    messageList.style.visibility="visible";
    pinChatToLatest=true;
  }));
}
messageList.addEventListener("wheel",event=>{if(event.deltaY<0)pinChatToLatest=false;},{passive:true});
let chatTouchY=null;
messageList.addEventListener("touchstart",event=>{chatTouchY=event.touches?.[0]?.clientY??null;},{passive:true});
messageList.addEventListener("touchmove",event=>{
  const y=event.touches?.[0]?.clientY;
  if(chatTouchY!==null&&y!==undefined&&y>chatTouchY+3)pinChatToLatest=false;
  chatTouchY=y??chatTouchY;
},{passive:true});
messageList.addEventListener("touchend",()=>{chatTouchY=null;},{passive:true});

let hasMoreMessages=false,olderMessagesLoading=false;
const olderMessagesButton=document.createElement("button");
olderMessagesButton.type="button";olderMessagesButton.className="load-older-messages";olderMessagesButton.textContent="Загрузить предыдущие сообщения";olderMessagesButton.hidden=true;
messageList.parentElement.insertBefore(olderMessagesButton,messageList);
const messageForm = document.getElementById("message-form");
const messageInput = document.getElementById("message-input");
const voiceRecordButton=document.getElementById("voice-record-button");
const voicePanel=document.getElementById("voice-message-panel");
const voiceStatus=document.getElementById("voice-message-status");
const voicePreview=document.getElementById("voice-message-preview");
const voiceCancelButton=document.getElementById("voice-message-cancel");
const voiceSendButton=document.getElementById("voice-message-send");
let voiceRecorder=null,voiceStream=null,voiceChunks=[],voiceStartedAt=0,voiceTimer=null;
let voiceBlob=null,voiceObjectUrl=null,voiceDuration=0,voiceConversationId=null,voiceDiscardOnStop=false;
function setVoiceComposerLocked(locked){
  messageInput.disabled=locked;
  document.getElementById("attach-photo").disabled=locked;
  document.getElementById("send-message").disabled=locked;
  voiceRecordButton.disabled=locked&&voiceRecorder?.state!=="recording";
}
function resetVoiceDraft(){
  if(voiceTimer){clearInterval(voiceTimer);voiceTimer=null;}
  if(voiceStream){voiceStream.getTracks().forEach(track=>{try{track.stop();}catch{}});voiceStream=null;}
  if(voiceObjectUrl){URL.revokeObjectURL(voiceObjectUrl);voiceObjectUrl=null;}
  voicePreview.pause();voicePreview.removeAttribute("src");voicePreview.load();voicePreview.hidden=true;
  voiceBlob=null;voiceDuration=0;voiceConversationId=null;voiceRecorder=null;voiceChunks=[];voiceDiscardOnStop=false;
  voicePanel.hidden=true;voiceSendButton.hidden=true;voiceCancelButton.hidden=false;
  voiceSendButton.disabled=false;voiceCancelButton.disabled=false;
  voiceRecordButton.textContent="🎙";voiceRecordButton.classList.remove("recording");
  voiceRecordButton.disabled=false;voiceRecordButton.setAttribute("aria-label","Записать голосовое сообщение");
  setVoiceComposerLocked(false);
}
function cancelVoiceDraft(){
  if(voiceRecorder?.state==="recording"){
    voiceDiscardOnStop=true;
    try{voiceRecorder.stop();}catch{}
    return;
  }
  resetVoiceDraft();
}
function stopVoiceRecording(){
  if(voiceRecorder?.state==="recording"){
    try{voiceRecorder.stop();}catch(error){console.warn("TMM voice recorder stop failed:",error?.message||error);}
  }
}
function updateVoiceRecordingTimer(){
  const elapsed=Math.max(0,Math.floor((Date.now()-voiceStartedAt)/1000));
  voiceStatus.textContent="Идёт запись · "+(window.TMMVoiceUtils?.formatDuration(elapsed)||elapsed+" сек.");
  if(elapsed>= (window.TMMVoiceUtils?.MAX_DURATION_SECONDS||300))stopVoiceRecording();
}
async function startVoiceRecording(){
  if(voiceRecorder||voiceBlob||!activeConversation||!currentUser)return;
  if(!window.MediaRecorder||!navigator.mediaDevices?.getUserMedia){
    window.alert("Запись голоса недоступна в этой версии Android WebView.");
    return;
  }
  const targetConversationId=activeConversation.id;
  voicePanel.hidden=false;voiceStatus.textContent="Запрашиваем доступ к микрофону…";
  voiceRecordButton.disabled=true;
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
    if(!currentUser||activeConversation?.id!==targetConversationId||activeScreen!=="conversation"||document.visibilityState==="hidden"){
      stream.getTracks().forEach(track=>track.stop());
      resetVoiceDraft();
      return;
    }
    const preferred=window.TMMVoiceUtils?.selectRecorderMimeType(type=>MediaRecorder.isTypeSupported?.(type))||"";
    const recorder=new MediaRecorder(stream,preferred?{mimeType:preferred,audioBitsPerSecond:24000}:{audioBitsPerSecond:24000});
    const mimeType=window.TMMVoiceUtils?.normalizeAudioMimeType(recorder.mimeType||preferred);
    if(!mimeType){
      stream.getTracks().forEach(track=>track.stop());
      throw new Error("Android не поддерживает подходящий формат голосовой записи.");
    }
    voiceRecorder=recorder;voiceStream=stream;voiceChunks=[];voiceStartedAt=Date.now();
    voiceConversationId=targetConversationId;voiceDiscardOnStop=false;
    recorder.addEventListener("dataavailable",event=>{if(event.data?.size)voiceChunks.push(event.data);});
    recorder.addEventListener("error",event=>{
      voiceDiscardOnStop=true;
      voiceStatus.textContent="Ошибка записи. Попробуй ещё раз.";
      console.warn("TMM voice recorder error:",event.error?.message||"unknown");
      stopVoiceRecording();
    });
    recorder.addEventListener("stop",()=>{
      if(voiceTimer){clearInterval(voiceTimer);voiceTimer=null;}
      if(voiceStream){voiceStream.getTracks().forEach(track=>{try{track.stop();}catch{}});voiceStream=null;}
      const duration=Math.max(1,Math.round((Date.now()-voiceStartedAt)/1000));
      const blob=new Blob(voiceChunks,{type:recorder.mimeType||mimeType});
      voiceRecorder=null;voiceChunks=[];
      voiceRecordButton.textContent="🎙";voiceRecordButton.classList.remove("recording");
      voiceRecordButton.setAttribute("aria-label","Записать голосовое сообщение");
      if(voiceDiscardOnStop){resetVoiceDraft();return;}
      if(!window.TMMVoiceUtils?.isValidAudioBlob(blob)){
        voiceBlob=null;voiceStatus.textContent="Запись не прошла проверку формата или превышает 20 МБ.";
        voiceSendButton.hidden=true;voiceCancelButton.hidden=false;voiceRecordButton.disabled=false;
        return;
      }
      voiceBlob=blob;voiceDuration=duration;
      voiceObjectUrl=URL.createObjectURL(blob);voicePreview.src=voiceObjectUrl;voicePreview.hidden=false;
      voiceStatus.textContent="Голосовое сообщение · "+window.TMMVoiceUtils.formatDuration(duration)+" · "+formatBytes(blob.size);
      voiceSendButton.hidden=false;voiceCancelButton.hidden=false;voiceRecordButton.disabled=true;
      setVoiceComposerLocked(true);
    });
    recorder.start(250);
    voiceRecordButton.disabled=false;voiceRecordButton.textContent="■";voiceRecordButton.classList.add("recording");
    voiceRecordButton.setAttribute("aria-label","Остановить запись");
    setVoiceComposerLocked(true);voiceRecordButton.disabled=false;
    updateVoiceRecordingTimer();voiceTimer=window.setInterval(updateVoiceRecordingTimer,250);
  }catch(error){
    resetVoiceDraft();
    window.alert(error?.message||"Не удалось начать запись голосового сообщения. Проверь разрешение на микрофон.");
  }
}
async function sendVoiceMessage(){
  if(!voiceBlob||!currentUser||!activeConversation||voiceConversationId!==activeConversation.id)return;
  if(!navigator.onLine){voiceStatus.textContent="Нет подключения. Запись сохранена на экране, отправка повторится вручную после восстановления сети.";return;}
  const client=sb,userId=currentUser.id,conversationId=activeConversation.id,blob=voiceBlob;
  const clientMessageId=crypto.randomUUID();
  const path=conversationId+"/"+userId+"/"+clientMessageId+".webm";
  const durationLabel=window.TMMVoiceUtils.formatDuration(voiceDuration);
  voiceSendButton.disabled=true;voiceCancelButton.disabled=true;voiceStatus.textContent="Отправляем голосовое сообщение…";
  let uploaded=false,message=null;
  try{
    const {error:uploadError}=await client.storage.from("chat-attachments").upload(path,blob,{contentType:"audio/webm",upsert:false});
    if(uploadError)throw uploadError;
    uploaded=true;
    if(client!==sb||currentUser?.id!==userId){
      await client.storage.from("chat-attachments").remove([path]);
      uploaded=false;
      return;
    }
    const reply=replyTarget?{reply_to_message_id:replyTarget.id,reply_to_body:replyTarget.message_type==="image"?"Фотография":(replyTarget.body||"Сообщение"),reply_to_sender_id:replyTarget.sender_id,reply_to_message_type:replyTarget.message_type}:{};
    const payload={client_message_id:clientMessageId,conversation_id:conversationId,sender_id:userId,body:"Голосовое сообщение · "+durationLabel,message_type:"file",created_at:new Date().toISOString(),...reply};
    const messageResult=await client.from("messages").insert(payload).select().single();
    if(messageResult.error)throw messageResult.error;
    message=messageResult.data;
    const attachmentResult=await client.from("message_attachments").insert({
      message_id:message.id,conversation_id:conversationId,uploader_id:userId,storage_path:path,
      file_name:"voice-"+clientMessageId+".webm",mime_type:"audio/webm",byte_size:blob.size
    }).select().single();
    if(attachmentResult.error){
      await client.from("messages").delete().eq("id",message.id).eq("sender_id",userId);
      await client.storage.from("chat-attachments").remove([path]);
      uploaded=false;
      throw attachmentResult.error;
    }
    if(client!==sb||currentUser?.id!==userId)return;
    const complete={...message,attachment:attachmentResult.data};
    try{
      if(activeConversation?.id===conversationId)addMessageToView(complete);
      void mergeAndWriteMessagesCache(conversationId,[complete]);
      void applyChatListMessageUpdate(message).catch(error=>console.warn("TMM voice chat preview update failed:",error?.message||error));
    }catch(error){console.warn("TMM voice message UI update failed:",error?.message||error);}
    clearReplyTarget();
    resetVoiceDraft();
  }catch(error){
    if(uploaded&&!message)await client.storage.from("chat-attachments").remove([path]);
    console.warn("TMM voice message send failed:",error?.message||error);
    voiceStatus.textContent="Не удалось отправить. Запись сохранена, нажми «Отправить голосовое» ещё раз.";
    voiceSendButton.disabled=false;voiceCancelButton.disabled=false;
  }
}
voiceRecordButton?.addEventListener("click",()=>{if(voiceRecorder?.state==="recording")stopVoiceRecording();else void startVoiceRecording();});
voiceCancelButton?.addEventListener("click",cancelVoiceDraft);
voiceSendButton?.addEventListener("click",()=>void sendVoiceMessage());
window.addEventListener("tmm:screen-change",event=>{if(event.detail?.screen!=="conversation"&&voiceRecorder?.state==="recording")stopVoiceRecording();});
window.addEventListener("online",()=>{if(voiceBlob)voiceStatus.textContent="Связь восстановлена. Голосовое можно отправить.";});
const tacticalMapOverlay=document.getElementById("tactical-map-overlay");
const tacticalMapCanvas=document.getElementById("tactical-map-canvas");
const tacticalMapStatus=document.getElementById("tactical-map-status");
const tacticalMapHint=document.getElementById("tactical-map-hint");
let tacticalMapInstance=null,tacticalMapMarkerMode=false,tacticalMapRouteMode=false,tacticalMapRouteDraft=[],tacticalMapOwnLocation=null;
function getConversationMapItems(){
  const markers=[],routes=[];
  for(const row of messageList.querySelectorAll(".message-row")){
    const message=row._tmmMessage,parsed=window.TMMMapUtils?.parseMapMessage(message?.body);
    if(!parsed)continue;
    const author=message.sender_id===currentUser?.id?"Вы":(activePeer?.display_name||"Собеседник");
    if(parsed.type==="route")routes.push({points:parsed.points,label:author});
    else markers.push({...parsed.points[0],label:(parsed.type==="location"?author+" · точка":parsed.label+" · "+author),kind:parsed.type});
  }
  return {markers,routes};
}
function refreshTacticalMapItems(){
  if(!tacticalMapInstance)return;
  const items=getConversationMapItems(),routes=[...items.routes],markers=[...items.markers];
  if(tacticalMapOwnLocation)markers.push({...tacticalMapOwnLocation,label:"Вы · здесь",kind:"location"});
  if(tacticalMapRouteDraft.length===1)markers.push({...tacticalMapRouteDraft[0],label:"Точка маршрута",kind:"marker"});
  if(tacticalMapRouteDraft.length>1)routes.push({points:tacticalMapRouteDraft,draft:true});
  tacticalMapInstance.setMarkers(markers);tacticalMapInstance.setRoutes(routes);
  tacticalMapStatus.textContent="Метки: "+items.markers.length+" · маршруты: "+items.routes.length;
}
function sendTacticalMapMessage(text){
  if(!activeConversation||!currentUser)return false;
  if(messageInput.disabled){window.alert("Сначала заверши запись голосового сообщения.");return false;}
  if(messageInput.value.trim()){window.alert("Сначала отправь или скопируй текущий черновик сообщения.");return false;}
  clearReplyTarget();messageInput.value=text;messageForm.requestSubmit();window.setTimeout(refreshTacticalMapItems,900);return true;
}
function getDeviceLocation(){
  return new Promise((resolve,reject)=>{
    if(!navigator.geolocation){reject(new Error("Геолокация недоступна на этом устройстве."));return;}
    navigator.geolocation.getCurrentPosition(
      position=>resolve({lat:position.coords.latitude,lon:position.coords.longitude}),
      error=>reject(new Error(error.code===1?"Нет разрешения на местоположение.":error.code===3?"Не удалось определить местоположение вовремя.":"Не удалось определить местоположение.")),
      {enableHighAccuracy:true,timeout:15000,maximumAge:60000}
    );
  });
}
function closeTacticalMap(){
  if(tacticalMapInstance){tacticalMapInstance.destroy();tacticalMapInstance=null;}
  tacticalMapOverlay.hidden=true;tacticalMapMarkerMode=false;tacticalMapRouteMode=false;tacticalMapRouteDraft=[];tacticalMapOwnLocation=null;
  document.getElementById("tactical-map-marker").classList.remove("active");
  document.getElementById("tactical-map-route").classList.remove("active");
  document.getElementById("tactical-map-send-route").hidden=true;
  document.getElementById("tactical-map-cancel-route").hidden=true;
}
function openTacticalMap(focusData=null){
  if(!activeConversation||!currentUser)return;
  if(voiceRecorder?.state==="recording")stopVoiceRecording();
  tacticalMapOverlay.hidden=false;tacticalMapMarkerMode=false;tacticalMapRouteMode=false;tacticalMapRouteDraft=[];tacticalMapOwnLocation=null;
  document.getElementById("tactical-map-marker").classList.remove("active");
  document.getElementById("tactical-map-route").classList.remove("active");
  document.getElementById("tactical-map-send-route").hidden=true;
  document.getElementById("tactical-map-cancel-route").hidden=true;
  const items=getConversationMapItems(),focusPoint=focusData?.points?.[0]||items.markers[items.markers.length-1]||null;
  let center=focusPoint||{lat:20,lon:0},zoom=focusPoint?14:2;
  try{
    const saved=JSON.parse(localStorage.getItem("tmm-map-center-v1")||"null");
    if(!focusPoint&&window.TMMMapUtils?.validPoint(saved)){center=saved;zoom=Number(saved.zoom)||11;}
  }catch{}
  requestAnimationFrame(()=>{
    if(tacticalMapInstance)tacticalMapInstance.destroy();
    tacticalMapInstance=new window.TMMTacticalMap(tacticalMapCanvas,{
      center,zoom,
      onMapClick:point=>{
        if(tacticalMapRouteMode){
          if(tacticalMapRouteDraft.length>=10){tacticalMapHint.textContent="Максимум 10 точек маршрута.";return;}
          tacticalMapRouteDraft.push(point);refreshTacticalMapItems();
          document.getElementById("tactical-map-send-route").hidden=tacticalMapRouteDraft.length<2;
          tacticalMapHint.textContent="Точек маршрута: "+tacticalMapRouteDraft.length+". Добавь ещё или отправь маршрут.";
        }else if(tacticalMapMarkerMode){
          const label=window.prompt("Название метки (до 32 символов):","Метка");if(label===null)return;
          if(!sendTacticalMapMessage(window.TMMMapUtils.formatMarkerMessage(point,label)))return;
          tacticalMapMarkerMode=false;document.getElementById("tactical-map-marker").classList.remove("active");
          tacticalMapHint.textContent="Метка отправлена в этот диалог.";
        }else tacticalMapHint.textContent="Координаты: "+window.TMMMapUtils.formatPoint(point);
      }
    });
    refreshTacticalMapItems();
    tacticalMapHint.textContent="Карта загружает только видимые участки и требует интернет. Нажми «Моё местоположение» для перехода к себе.";
  });
}
document.getElementById("chat-map-toggle")?.addEventListener("click",()=>openTacticalMap());
document.getElementById("tactical-map-close")?.addEventListener("click",closeTacticalMap);
document.getElementById("tactical-map-zoom-in")?.addEventListener("click",()=>tacticalMapInstance?.zoomBy(1));
document.getElementById("tactical-map-zoom-out")?.addEventListener("click",()=>tacticalMapInstance?.zoomBy(-1));
document.getElementById("tactical-map-center")?.addEventListener("click",async()=>{
  tacticalMapHint.textContent="Определяем местоположение…";
  try{
    const point=await getDeviceLocation();tacticalMapOwnLocation=point;tacticalMapInstance?.setView(point.lat,point.lon,15);refreshTacticalMapItems();
    try{localStorage.setItem("tmm-map-center-v1",JSON.stringify({...point,zoom:15}));}catch{}
    tacticalMapHint.textContent="Текущая точка показана только на этом устройстве.";
  }catch(error){tacticalMapHint.textContent=error.message;}
});
document.getElementById("tactical-map-share")?.addEventListener("click",async()=>{
  tacticalMapHint.textContent="Определяем местоположение…";
  try{
    const point=await getDeviceLocation();tacticalMapOwnLocation=point;tacticalMapInstance?.setView(point.lat,point.lon,15);refreshTacticalMapItems();
    try{localStorage.setItem("tmm-map-center-v1",JSON.stringify({...point,zoom:15}));}catch{}
    tacticalMapHint.textContent=sendTacticalMapMessage(window.TMMMapUtils.formatLocationMessage(point))?"Точка отправлена собеседнику.":"Не удалось отправить точку.";
  }catch(error){tacticalMapHint.textContent=error.message;}
});
document.getElementById("tactical-map-marker")?.addEventListener("click",()=>{
  tacticalMapMarkerMode=!tacticalMapMarkerMode;tacticalMapRouteMode=false;tacticalMapRouteDraft=[];
  document.getElementById("tactical-map-marker").classList.toggle("active",tacticalMapMarkerMode);
  document.getElementById("tactical-map-route").classList.remove("active");
  document.getElementById("tactical-map-send-route").hidden=true;document.getElementById("tactical-map-cancel-route").hidden=true;
  refreshTacticalMapItems();tacticalMapHint.textContent=tacticalMapMarkerMode?"Нажми на карту, чтобы поставить метку.":"Режим добавления метки выключен.";
});
document.getElementById("tactical-map-route")?.addEventListener("click",()=>{
  tacticalMapRouteMode=!tacticalMapRouteMode;tacticalMapMarkerMode=false;tacticalMapRouteDraft=[];
  document.getElementById("tactical-map-route").classList.toggle("active",tacticalMapRouteMode);
  document.getElementById("tactical-map-marker").classList.remove("active");
  document.getElementById("tactical-map-send-route").hidden=true;document.getElementById("tactical-map-cancel-route").hidden=!tacticalMapRouteMode;
  refreshTacticalMapItems();tacticalMapHint.textContent=tacticalMapRouteMode?"Нажимай на карту, чтобы добавить точки маршрута (от 2 до 10).":"Режим маршрута выключен.";
});
document.getElementById("tactical-map-send-route")?.addEventListener("click",()=>{
  if(tacticalMapRouteDraft.length<2)return;
  try{
    if(!sendTacticalMapMessage(window.TMMMapUtils.formatRouteMessage(tacticalMapRouteDraft)))return;
    tacticalMapRouteDraft=[];tacticalMapRouteMode=false;
    document.getElementById("tactical-map-route").classList.remove("active");
    document.getElementById("tactical-map-send-route").hidden=true;document.getElementById("tactical-map-cancel-route").hidden=true;
    refreshTacticalMapItems();tacticalMapHint.textContent="Маршрут отправлен собеседнику.";
  }catch(error){tacticalMapHint.textContent=error.message;}
});
document.getElementById("tactical-map-cancel-route")?.addEventListener("click",()=>{
  tacticalMapRouteDraft=[];tacticalMapRouteMode=false;
  document.getElementById("tactical-map-route").classList.remove("active");
  document.getElementById("tactical-map-send-route").hidden=true;document.getElementById("tactical-map-cancel-route").hidden=true;
  refreshTacticalMapItems();tacticalMapHint.textContent="Черновик маршрута отменён.";
});
window.addEventListener("tmm:screen-change",event=>{if(event.detail?.screen!=="conversation")closeTacticalMap();});


let typingChannelReady=false,typingSendLastAt=0,typingReceiveTimer=null;
function showPeerTyping(isTyping){
  const status=document.getElementById("conversation-status");
  if(!status)return;
  status.textContent=isTyping?"Печатает…":(activePeer?.status||"Не в сети");
  status.classList.toggle("is-typing",isTyping);
}
function sendTypingState(isTyping){
  if(!typingChannelReady||!messageChannel||!activeConversation||!currentUser)return;
  const now=Date.now();
  if(isTyping&&now-typingSendLastAt<900)return;
  typingSendLastAt=now;
  messageChannel.send({type:"broadcast",event:"typing",payload:{user_id:currentUser.id,is_typing:Boolean(isTyping)}}).catch(()=>{});
}
function receiveTypingState(payload){
  if(payload?.user_id!==activePeer?.id)return;
  if(payload.is_typing){
    showPeerTyping(true);
    clearTimeout(typingReceiveTimer);
    typingReceiveTimer=setTimeout(()=>showPeerTyping(false),2300);
  }else{
    clearTimeout(typingReceiveTimer);
    showPeerTyping(false);
  }
}
messageInput.addEventListener("input",()=>sendTypingState(Boolean(messageInput.value.trim())));
messageInput.addEventListener("blur",()=>sendTypingState(false));
let activeConversation = null;
let activePeer = null;
let messageChannel = null;
let inboxChannel = null;
let contactSearchTimer = null;
let chatRefreshTimer = null;
let loadedMessages = new Map();
let selectedMessages = new Set();
let selectionBackEntry = false;
let messageHoldTimer = null;
let holdTargetRow = null;
let suppressMessageClick = false;
let replyTarget=null;
const replyComposerPreview=document.createElement("div");
replyComposerPreview.className="reply-composer-preview";
replyComposerPreview.hidden=true;
replyComposerPreview.innerHTML='<div class="reply-composer-copy"><b>Ответ на сообщение</b><span></span></div><button type="button" aria-label="Отменить ответ">×</button>';
messageForm.parentElement.insertBefore(replyComposerPreview,messageForm);
replyComposerPreview.querySelector("button").addEventListener("click",clearReplyTarget);
let editTarget=null;
let editDraftBefore=null;
const editComposerPreview=document.createElement("div");
editComposerPreview.className="edit-composer-preview";
editComposerPreview.hidden=true;
editComposerPreview.innerHTML='<div class="reply-composer-copy"><b>Редактирование сообщения</b><span></span></div><button type="button" aria-label="Отменить редактирование">×</button>';
messageForm.parentElement.insertBefore(editComposerPreview,replyComposerPreview);
editComposerPreview.querySelector("button").addEventListener("click",()=>clearEditTarget(true));
messageInput.addEventListener("input",()=>{if(editTarget)editComposerPreview.querySelector("span").textContent=messageInput.value;});
messageInput.addEventListener("keydown",event=>{if(event.key==="Escape"&&editTarget){event.preventDefault();clearEditTarget(true);}});
const selectionToolbar = document.createElement("div");
selectionToolbar.className = "message-selection-toolbar";
selectionToolbar.hidden = true;
selectionToolbar.innerHTML = '<span class="selection-count">Выбрано: 0</span><button type="button" data-selection-copy>Копировать</button><button type="button" data-selection-forward>Переслать</button><button type="button" data-selection-reply>Ответить</button><button type="button" data-selection-edit>Изменить</button><button type="button" data-selection-delete>Удалить</button><button type="button" data-selection-cancel aria-label="Отменить выделение">Отмена</button>';
messageList.parentElement.insertBefore(selectionToolbar,messageList);
function renderMessageSelection(){
  messageList.querySelectorAll(".message-row").forEach(row=>row.classList.toggle("selected",selectedMessages.has(row)));
  const rows=[...selectedMessages].filter(row=>row.isConnected);
  selectedMessages=new Set(rows);
  selectionToolbar.hidden=rows.length===0;
  selectionToolbar.querySelector(".selection-count").textContent="Выбрано: "+rows.length;
  selectionToolbar.querySelector("[data-selection-delete]").hidden=!rows.length||rows.some(row=>row._tmmMessage?.sender_id!==currentUser?.id);
  selectionToolbar.querySelector("[data-selection-reply]").hidden=rows.length!==1||!rows[0]?true:!rows[0]._tmmMessage?.id;
selectionToolbar.querySelector("[data-selection-edit]").hidden=rows.length!==1||!rows[0]||rows[0]._tmmMessage?.sender_id!==currentUser?.id||rows[0]._tmmMessage?.message_type==="image"||typeof rows[0]._tmmMessage?.body!=="string"||rows[0]._tmmMessage?.pending||!rows[0]._tmmMessage?.id;
  const canForward=rows.length>0&&rows.length<=10&&rows.every(row=>row._tmmMessage?.message_type==="text"&&typeof row._tmmMessage?.body==="string"&&row._tmmMessage.body.trim());
  const forwardButton=selectionToolbar.querySelector("[data-selection-forward]");
  forwardButton.hidden=rows.length===0;
  forwardButton.disabled=!canForward;
  forwardButton.title=canForward?"":"Выбери до 10 текстовых сообщений";
}
function toggleMessageSelection(row){
  if(!row)return;
  if(selectedMessages.size===0&&!selectedMessages.has(row)){pushBackEntry();selectionBackEntry=true;}
  if(selectedMessages.has(row))selectedMessages.delete(row);else selectedMessages.add(row);
  renderMessageSelection();
  if(selectedMessages.size===0&&selectionBackEntry)clearMessageSelection();
}
function clearMessageSelection(){
  if(selectionBackEntry){
    selectionBackEntry=false;
    try{window.history.replaceState({tmmBack:true},"",window.location.href)}catch{}
  }
  selectedMessages.clear();
  renderMessageSelection();
}
selectionToolbar.querySelector("[data-selection-delete]").addEventListener("click",async()=>{
  const rows=[...selectedMessages].filter(row=>row.isConnected);
  if(!rows.length||rows.some(row=>row._tmmMessage?.sender_id!==currentUser?.id))return;
  const button=selectionToolbar.querySelector("[data-selection-delete]");
  button.disabled=true;
  for(const row of rows)await deleteMessage(row._tmmMessage,row,null);
  button.disabled=false;
  clearMessageSelection();
});
selectionToolbar.querySelector("[data-selection-cancel]").addEventListener("click",clearMessageSelection);
async function copySelectedMessages(){
  const rows=[...selectedMessages].filter(row=>row.isConnected);
  const messages=rows.map(row=>row._tmmMessage).filter(Boolean);
  const text=window.TMMMessageUtils?.formatMessagesForClipboard(messages,{
    currentUserId:currentUser?.id,
    currentUserName:currentProfile?.display_name||currentProfile?.username||"Вы",
    peerName:activePeer?.display_name||activePeer?.username||"Собеседник",
    formatTime:timeLabel
  })||"";
  if(!text)return false;
  try{
    if(navigator.clipboard?.writeText){
      await navigator.clipboard.writeText(text);
      return true;
    }
  }catch(error){console.warn("TMM clipboard API unavailable:",error?.message||error);}
  const input=document.createElement("textarea");
  input.value=text;
  input.setAttribute("readonly","");
  input.style.cssText="position:fixed;left:-9999px;top:0;opacity:0";
  document.body.append(input);
  input.select();
  let copied=false;
  try{copied=document.execCommand("copy");}catch(error){console.warn("TMM clipboard fallback failed:",error?.message||error);}
  input.remove();
  return copied;
}
selectionToolbar.querySelector("[data-selection-copy]").addEventListener("click",async event=>{
  const button=event.currentTarget;
  button.disabled=true;
  const copied=await copySelectedMessages();
  button.disabled=false;
  if(copied){
    button.textContent="Скопировано";
    clearMessageSelection();
    window.setTimeout(()=>{if(button.isConnected)button.textContent="Копировать";},1200);
  }else{
    window.alert("Не удалось скопировать сообщения. Проверь разрешение буфера обмена Android.");
  }
});

const forwardMessageModal=document.getElementById("forward-message-modal");
const forwardChatOptions=document.getElementById("forward-chat-options");
const forwardMessageStatus=document.getElementById("forward-message-status");
let forwardSourceMessages=[];
function closeForwardMessageModal(){
  if(forwardMessageModal)forwardMessageModal.hidden=true;
  forwardSourceMessages=[];
}
function renderForwardChatOptions(items){
  forwardChatOptions.replaceChildren();
  const destinations=(items||[]).filter(item=>item?.conversation?.id&&item.conversation.id!==activeConversation?.id);
  if(!destinations.length){
    const empty=document.createElement("p");
    empty.className="forward-chat-empty";
    empty.textContent="Других диалогов пока нет.";
    forwardChatOptions.append(empty);
    return;
  }
  destinations.forEach(item=>{
    const peer=item.peer||{};
    const button=document.createElement("button");
    button.type="button";
    button.className="forward-chat-option";
    const avatar=document.createElement("span");
    avatar.className="forward-chat-avatar";
    avatar.textContent=String(peer.display_name||peer.username||"Т").trim().slice(0,1).toUpperCase()||"Т";
    const copy=document.createElement("span");
    copy.className="forward-chat-copy";
    const name=document.createElement("b");
    name.textContent=peer.display_name||peer.username||"Пользователь";
    const preview=document.createElement("small");
    preview.textContent=item.last?.message_type==="image"?"Фотография":(item.last?.body||"Открыть диалог");
    copy.append(name,preview);
    const arrow=document.createElement("span");
    arrow.className="forward-chat-arrow";
    arrow.textContent="›";
    button.append(avatar,copy,arrow);
    button.addEventListener("click",()=>void sendForwardedMessages(item.conversation.id));
    forwardChatOptions.append(button);
  });
}
async function openForwardMessageModal(){
  const rows=[...selectedMessages].filter(row=>row.isConnected);
  const messages=rows.map(row=>row._tmmMessage).filter(Boolean);
  if(!messages.length||!activeConversation||!currentUser)return;
  if(messages.length>10){
    window.alert("За один раз можно переслать не больше 10 сообщений.");
    return;
  }
  if(messages.some(message=>message.message_type!=="text"||typeof message.body!=="string"||!message.body.trim())){
    window.alert("Сейчас можно пересылать только текстовые сообщения. Фото и файлы добавим отдельным безопасным этапом.");
    return;
  }
  const sourceConversationId=activeConversation.id;
  const userId=currentUser.id,client=sb;
  forwardSourceMessages=window.TMMMessageUtils.sortMessagesChronologically(messages);
  sendTypingState(false);
  forwardMessageModal.hidden=false;
  forwardMessageStatus.textContent="Загружаем список чатов…";
  forwardChatOptions.replaceChildren();
  let chats=await readTmmCache("chatLists",userId);
  if((!Array.isArray(chats)||!chats.length)&&client&&navigator.onLine){
    await refreshChats();
    chats=await readTmmCache("chatLists",userId);
  }
  if(client!==sb||currentUser?.id!==userId||activeConversation?.id!==sourceConversationId){
    closeForwardMessageModal();
    return;
  }
  renderForwardChatOptions(Array.isArray(chats)?chats:[]);
  forwardMessageStatus.textContent=forwardChatOptions.querySelector(".forward-chat-option")
    ?"Выбери диалог для пересылки: "+messages.length
    :"Выбери другой чат для пересылки.";
}
async function sendForwardedMessages(destinationConversationId){
  const client=sb,userId=currentUser?.id,sourceMessages=forwardSourceMessages.slice();
  if(!client||!userId||!destinationConversationId||!sourceMessages.length)return;
  const chats=await readTmmCache("chatLists",userId);
  if(client!==sb||currentUser?.id!==userId)return;
  if(!(chats||[]).some(item=>item?.conversation?.id===destinationConversationId)){
    forwardMessageStatus.textContent="Этот чат больше недоступен. Обнови список чатов.";
    return;
  }
  const authorFor=message=>message.sender_id===userId
    ?(currentProfile?.display_name||currentProfile?.username||"Вы")
    :(activePeer?.display_name||activePeer?.username||"Собеседник");
  const forwardedBody=window.TMMMessageUtils.formatForwardedBatch(sourceMessages,authorFor);
  if(!forwardedBody||forwardedBody.length>9000){
    forwardMessageStatus.textContent="Выбранный текст слишком большой. Уменьши количество сообщений или выбери более короткие.";
    forwardChatOptions.querySelectorAll("button").forEach(button=>button.disabled=false);
    return;
  }
  const payload={
    client_message_id:crypto.randomUUID(),
    conversation_id:destinationConversationId,
    sender_id:userId,
    body:forwardedBody,
    message_type:"text",
    created_at:new Date().toISOString()
  };
  forwardChatOptions.querySelectorAll("button").forEach(button=>button.disabled=true);
  forwardMessageStatus.textContent="Пересылаем сообщения…";
  if(!navigator.onLine){
    const queue=queuedMessages();
    queue.push(payload);
    saveQueuedMessages(queue);
    closeForwardMessageModal();
    clearMessageSelection();
    window.alert("Пересланная подборка добавлена в очередь и отправится после восстановления интернета.");
    return;
  }
  const {data,error}=await client.from("messages")
    .upsert(payload,{onConflict:"sender_id,client_message_id"})
    .select("id,client_message_id,conversation_id,sender_id,body,message_type,created_at,edited_at")
    .single();
  if(client!==sb||currentUser?.id!==userId)return;
  if(error){
    const queue=queuedMessages();
    queue.push(payload);
    saveQueuedMessages(queue);
    closeForwardMessageModal();
    clearMessageSelection();
    window.alert("Не удалось отправить сразу. Подборка сохранена в очереди и будет повторена.");
    console.warn("TMM message forwarding queued after request failure:",error.message);
    return;
  }
  const delivered=data||payload;
  await mergeAndWriteMessagesCache(destinationConversationId,[delivered]);
  if(client!==sb||currentUser?.id!==userId)return;
  await applyChatListMessageUpdate(delivered);
  closeForwardMessageModal();
  clearMessageSelection();
  window.alert("Переслано сообщений в подборке: "+sourceMessages.length+".");
}
selectionToolbar.querySelector("[data-selection-forward]").addEventListener("click",()=>void openForwardMessageModal());
document.getElementById("forward-message-close")?.addEventListener("click",closeForwardMessageModal);
document.getElementById("forward-message-cancel")?.addEventListener("click",closeForwardMessageModal);
forwardMessageModal?.addEventListener("click",event=>{
  if(event.target===forwardMessageModal)closeForwardMessageModal();
});
selectionToolbar.querySelector("[data-selection-edit]").addEventListener("click",()=>{
  const row=[...selectedMessages].find(item=>item.isConnected);
  if(!row?._tmmMessage)return;
  setEditTarget(row._tmmMessage);
  clearMessageSelection();
});
selectionToolbar.querySelector("[data-selection-reply]").addEventListener("click",()=>{
  const row=[...selectedMessages].find(item=>item.isConnected);
  if(!row?._tmmMessage)return;
  setReplyTarget(row._tmmMessage);
  clearMessageSelection();
  messageInput.focus();
});
let messageSwipeStart=null;
function resetMessageGesture(){
  clearTimeout(messageHoldTimer);
  messageHoldTimer=null;
  if(messageSwipeStart?.row){
    messageSwipeStart.row.classList.remove("swiping");
    messageSwipeStart.row.style.transform="";
  }
  messageSwipeStart=null;
  holdTargetRow=null;
}
messageList.addEventListener("pointerdown",event=>{
  const row=event.target.closest(".message-row");
  if(!row)return;
  if(selectedMessages.has(row)&&event.target.closest(".message-body")){
    suppressMessageClick=true;
    return;
  }
  if(selectedMessages.size)return;
  if(event.pointerType==="mouse"&&event.button!==0)return;
  clearTimeout(messageHoldTimer);
  holdTargetRow=row;
  messageSwipeStart={row,x:event.clientX,y:event.clientY,dx:0,swiping:false};
  suppressMessageClick=false;
  messageHoldTimer=window.setTimeout(()=>{
    if(holdTargetRow===row&&row.isConnected&&!messageSwipeStart?.swiping){
      if(!selectedMessages.has(row))toggleMessageSelection(row);
      suppressMessageClick=true;
    }
  },480);
});
messageList.addEventListener("pointermove",event=>{
  const gesture=messageSwipeStart;
  if(!gesture||!gesture.row?.isConnected)return;
  const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
  if(!gesture.swiping&&Math.abs(dy)>Math.abs(dx)*1.15&&Math.abs(dy)>12){
    resetMessageGesture();
    return;
  }
  if(dx< -12&&Math.abs(dx)>Math.abs(dy)*1.15){
    gesture.swiping=true;
    gesture.dx=dx;
    clearTimeout(messageHoldTimer);
    gesture.row.classList.add("swiping");
    gesture.row.style.transform="translateX("+Math.max(-68,dx)+"px)";
  }
});
messageList.addEventListener("pointerup",()=>{
  const gesture=messageSwipeStart;
  if(gesture?.swiping&&gesture.dx<=-54&&gesture.row?.isConnected){
    const message=gesture.row._tmmMessage;
    resetMessageGesture();
    if(message?.id&&!message.pending){
      setReplyTarget(message);
      messageInput.focus();
      suppressMessageClick=true;
      if(navigator.vibrate)navigator.vibrate(10);
    }
    return;
  }
  resetMessageGesture();
});
["pointercancel","pointerleave"].forEach(type=>messageList.addEventListener(type,resetMessageGesture));
messageList.addEventListener("click",event=>{
  const row=event.target.closest(".message-row");
  if(!row)return;
  if(suppressMessageClick){suppressMessageClick=false;return;}
  if(selectedMessages.size)toggleMessageSelection(row);
});
messageList.addEventListener("contextmenu",event=>event.preventDefault());
messageList.addEventListener("selectstart",event=>event.preventDefault());


function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[char]);
}
function initials(profile) {
  return (profile?.display_name || profile?.username || "Т").slice(0,1).toUpperCase();
}
function avatarPublicUrl(path){
  if(!path||!sb?.storage)return "";
  try{return sb.storage.from("avatars").getPublicUrl(path).data?.publicUrl||"";}catch{return "";}
}
function avatarMarkup(profile,className="person-avatar"){
  const url=avatarPublicUrl(profile?.avatar_path);
  return `<span class="avatar ${className}${url?" has-image":""}">${url?`<img src="${escapeHTML(url)}" alt="" loading="lazy">`:escapeHTML(initials(profile))}</span>`;
}
function setAvatarElement(element,profile){
  if(!element)return;
  const url=avatarPublicUrl(profile?.avatar_path);
  element.innerHTML=url?`<img src="${escapeHTML(url)}" alt="" loading="lazy">`:escapeHTML(initials(profile));
  element.classList.toggle("has-image",!!url);
}
function renderOwnProfile(profile){
  if(!profile)return;
  const card=document.querySelector(".profile-card");
  if(card){
    const name=card.querySelector("h2"),username=card.querySelector(".muted");
    if(name)name.textContent=profile.display_name||profile.username||"Аккаунт";
    if(username)username.textContent="@"+(profile.username||"—");
    setAvatarElement(card.querySelector(".avatar"),profile);
    card.setAttribute("aria-label","Открыть список аккаунтов");
  }
  const bioPreview=document.getElementById("profile-bio-preview");
  if(bioPreview){bioPreview.textContent=profile.bio||"";bioPreview.hidden=!profile.bio;}
  const created=document.getElementById("settings-created-at");
  if(created)created.textContent=profile.created_at?new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"long",year:"numeric"}).format(new Date(profile.created_at)):"—";
  const nameField=document.getElementById("profile-display-name");
  const bioField=document.getElementById("profile-bio");
  if(nameField)nameField.value=profile.display_name||"";
  if(bioField)bioField.value=profile.bio||"";
  setAvatarElement(document.getElementById("profile-avatar-preview"),profile);
  const removeButton=document.getElementById("remove-avatar-button");
  if(removeButton)removeButton.hidden=!profile.avatar_path;
}
function timeLabel(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat("ru-RU",{hour:"2-digit",minute:"2-digit"}).format(new Date(value));
}
function queuedMessages() {
  if (!currentUser) return [];
  try { return JSON.parse(localStorage.getItem("tmm-pending-" + currentUser.id) || "[]"); }
  catch { return []; }
}
function saveQueuedMessages(items) {
  if (!currentUser) return;
  try { localStorage.setItem("tmm-pending-" + currentUser.id, JSON.stringify(items)); } catch {}
}

const TMM_CACHE_DB="tmm-local-cache-v1";
let tmmCacheDbPromise=null;
function openTmmCache(){
  if(!("indexedDB" in window))return Promise.resolve(null);
  if(!tmmCacheDbPromise)tmmCacheDbPromise=new Promise(resolve=>{
    const request=indexedDB.open(TMM_CACHE_DB,2);
    request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("chatLists"))db.createObjectStore("chatLists",{keyPath:"key"});if(!db.objectStoreNames.contains("messages"))db.createObjectStore("messages",{keyPath:"key"});if(!db.objectStoreNames.contains("attachments"))db.createObjectStore("attachments",{keyPath:"key"});};
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>resolve(null);
    request.onblocked=()=>resolve(null);
  });
  return tmmCacheDbPromise;
}
async function readTmmCache(store,key){
  try{const db=await openTmmCache();if(!db)return null;return await new Promise(resolve=>{const tx=db.transaction(store,"readonly");const req=tx.objectStore(store).get(key);req.onsuccess=()=>resolve(req.result?.value??null);req.onerror=()=>resolve(null);});}catch{return null;}
}
async function writeTmmCache(store,key,value){
  try{
    const db=await openTmmCache();
    if(!db)return false;
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(store,"readwrite");
      tx.objectStore(store).put({key,value,updatedAt:Date.now()});
      tx.oncomplete=()=>resolve();
      tx.onerror=()=>reject(tx.error||new Error("IndexedDB write failed"));
      tx.onabort=()=>reject(tx.error||new Error("IndexedDB write aborted"));
    });
    return true;
  }catch(error){
    console.warn("TMM local cache write failed:",store,error?.message||error);
    return false;
  }
}
function chatListCacheKey(){return currentUser?.id||"";}
function messageCacheKey(conversationId){return currentUser?.id+":"+conversationId;}
function attachmentCacheKey(userId,messageId){return userId+":"+messageId;}
// Persistent attachment cache: IndexedDB first, memory fallback for the current session.
const attachmentLoadPromises=new Map();
const attachmentBlobCache=new Map();
const attachmentObjectUrls=new Map();
async function setMessageImageSource(image,message,forceLoad=false){
  if(!image||!message?.id||!message.attachment?.storage_path)return;
  const userId=currentUser?.id;
  if(!userId)return;
  const cacheKey=attachmentCacheKey(userId,message.id);
  const applyBlob=blob=>{
    if(!(blob instanceof Blob))return;
    attachmentBlobCache.set(cacheKey,blob);
    image.dataset.tmmDeferred="false";
    image.classList.remove("message-image-deferred");
    image.removeAttribute("title");
    if(!image.isConnected)return;
    let objectUrl=attachmentObjectUrls.get(cacheKey);
    if(!objectUrl){objectUrl=URL.createObjectURL(blob);attachmentObjectUrls.set(cacheKey,objectUrl);}
    if(image.dataset.cacheKey!==cacheKey||image.src!==objectUrl){
      image.dataset.cacheKey=cacheKey;
      image.classList.remove("is-loaded");
      image.addEventListener("load",()=>image.classList.add("is-loaded"),{once:true});
      image.src=objectUrl;
    }else if(image.complete&&image.naturalWidth){
      image.classList.add("is-loaded");
    }
  };
  try{
    const inMemory=attachmentBlobCache.get(cacheKey);
    if(inMemory instanceof Blob){applyBlob(inMemory);return;}
    const cached=await readTmmCache("attachments",cacheKey);
    if(cached instanceof Blob){applyBlob(cached);return;}
    if((TMM_NETWORK?.shouldAutoLoadMedia({dataSaver:TMM_NETWORK.getDataSaver(),cached:false})===false||!navigator.onLine)&&!forceLoad){
      image.dataset.tmmDeferred="true";
      image.classList.add("message-image-deferred","is-loaded");
      image.title=navigator.onLine?"Фото не загружено для экономии трафика. Нажми, чтобы скачать.":"Нет сети. Нажми после восстановления подключения, чтобы скачать фото.";
      image.setAttribute("aria-label","Загрузить фотографию");
      return;
    }
    if(!sb||!navigator.onLine)return;
    let loading=attachmentLoadPromises.get(cacheKey);
    if(!loading){
      const client=sb;
      loading=(async()=>{
        const {data,error}=await client.storage.from("chat-attachments").createSignedUrl(message.attachment.storage_path,3600);
        if(error||!data?.signedUrl)throw error||new Error("Не удалось получить ссылку на фотографию");
        const response=await fetch(data.signedUrl);
        if(!response.ok)throw new Error("Не удалось скачать фотографию");
        const blob=await response.blob();
        if(client!==sb||currentUser?.id!==userId)throw new Error("Сессия изменилась во время загрузки фотографии");
        attachmentBlobCache.set(cacheKey,blob);
        const persisted=await writeTmmCache("attachments",cacheKey,blob);
        if(!persisted)console.warn("TMM attachment kept in memory only:",message.id);
        return blob;
      })();
      attachmentLoadPromises.set(cacheKey,loading);
    }
    const blob=await loading;
    applyBlob(blob);
  }catch(error){
    if(image?.isConnected&&forceLoad){image.dataset.tmmDeferred="true";image.classList.add("message-image-deferred");}
    console.warn("TMM attachment cache failed:",error?.message||error);
  }finally{
    const current=attachmentLoadPromises.get(cacheKey);
    if(current)current.then(()=>{if(attachmentLoadPromises.get(cacheKey)===current)attachmentLoadPromises.delete(cacheKey);},()=>{if(attachmentLoadPromises.get(cacheKey)===current)attachmentLoadPromises.delete(cacheKey);});
  }
}

const audioSignedUrlCache=new Map();
function renderAudioAttachment(bubble,message){
  if(!bubble||!message?.attachment?.storage_path)return;
  const button=document.createElement("button");
  button.type="button";button.className="message-audio-load";
  const duration=(String(message.body||"").match(/(\d+:\d{2})$/)||[])[1];
  button.textContent="▶ Голосовое сообщение"+(duration?" · "+duration:"");
  button.addEventListener("click",async()=>{
    if(!navigator.onLine){window.alert("Для загрузки голосового сообщения нужно подключение к интернету.");return;}
    const client=sb,userId=currentUser?.id;
    const key=userId+":"+message.id;
    button.disabled=true;
    try{
      let cached=audioSignedUrlCache.get(key);
      if(!cached||cached.expiresAt<Date.now()+60000){
        const {data,error}=await client.storage.from("chat-attachments").createSignedUrl(message.attachment.storage_path,3600);
        if(error||!data?.signedUrl)throw error||new Error("Не удалось получить ссылку на голосовое сообщение.");
        cached={url:data.signedUrl,expiresAt:Date.now()+3500000};audioSignedUrlCache.set(key,cached);
      }
      if(client!==sb||currentUser?.id!==userId)return;
      const player=document.createElement("audio");
      player.className="message-audio-player";player.controls=true;player.preload="none";player.src=cached.url;
      button.replaceWith(player);
      player.play().catch(()=>{});
    }catch(error){
      button.disabled=false;
      window.alert(error?.message||"Не удалось загрузить голосовое сообщение.");
    }
  });
  bubble.append(button);
}
function receiptLabel(receipt) {
  if (!receipt) return "✓";
  if (receipt.read_at) return "✓✓ Прочитано";
  if (receipt.delivered_at) return "✓✓ Доставлено";
  return "✓ Отправлено";
}

const imageViewer = document.createElement("div");
imageViewer.className = "image-viewer";
imageViewer.hidden = true;
imageViewer.innerHTML = '<button class="image-viewer-close" type="button" aria-label="Закрыть фотографию">×</button><img class="image-viewer-image" alt="Фотография">';
document.body.append(imageViewer);
const imageViewerImage = imageViewer.querySelector(".image-viewer-image");
function openImageViewer(image) {
  if (!image?.src) return;
  imageViewerImage.src = image.src;
  imageViewer.hidden = false;
  pushBackEntry();
}
function closeImageViewer() {
  imageViewer.hidden = true;
  imageViewerImage.removeAttribute("src");
}
imageViewer.addEventListener("click", event => {
  if (event.target === imageViewer || event.target.closest(".image-viewer-close")) window.history.back();
});

const cacheWriteQueues=new Map();
function mergeAndWriteMessagesCache(conversationId,incoming){
  const key=messageCacheKey(conversationId);
  const previous=cacheWriteQueues.get(key)||Promise.resolve();
  const next=previous.then(async()=>{
    const items=await readTmmCache("messages",key)||[];
    return await writeTmmCache("messages",key,mergeCachedMessages(items,incoming));
  }).catch(error=>{
    console.warn("TMM message cache merge failed:",error?.message||error);
    return false;
  });
  cacheWriteQueues.set(key,next);
  return next;
}
function cacheConversationMessage(message){
  if(!currentUser||!activeConversation||message?.conversation_id!==activeConversation.id)return;
  return mergeAndWriteMessagesCache(activeConversation.id,[message]);
}
function removeCachedConversationMessage(conversationId,messageId){
  if(!currentUser||!conversationId||!messageId)return Promise.resolve();
  const key=messageCacheKey(conversationId);
  const previous=cacheWriteQueues.get(key)||Promise.resolve();
  const next=previous.then(async()=>{
    const items=await readTmmCache("messages",key)||[];
    await writeTmmCache("messages",key,items.filter(item=>item.id!==messageId&&item.client_message_id!==messageId));
  }).catch(error=>console.warn("TMM cached message removal failed:",error?.message||error));
  cacheWriteQueues.set(key,next);
  return next;
}
function mergeCachedMessages(existing,incoming){
  const merged=new Map((existing||[]).map(item=>[item.id||item.client_message_id,item]));
  (incoming||[]).forEach(item=>{
    const key=item.id||item.client_message_id;
    if(!key)return;
    merged.set(key,{...(merged.get(key)||{}),...item});
  });
  return [...merged.values()].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
}
function historyCompleteKey(conversationId){return "history-complete:"+messageCacheKey(conversationId);}
function isMessageBeforeCursor(message,cursor){
  if(!message||!cursor)return false;
  const timeDifference=new Date(message.created_at).getTime()-new Date(cursor.created_at).getTime();
  return timeDifference<0||(timeDifference===0&&String(message.id||"")<String(cursor.id||""));
}
function replyAuthorName(senderId){
  if(senderId&&senderId===currentUser?.id)return currentProfile?.display_name||currentProfile?.username||"Вы";
  return activePeer?.display_name||activePeer?.username||"Собеседник";
}
function replySnippet(message){
  if(message.reply_to_message_type==="image")return "Фотография";
  return message.reply_to_body||"Сообщение";
}
function setReplyTarget(message){
  if(!message?.id||message.pending){
    window.alert("Сначала дождись отправки сообщения, затем можно будет на него ответить.");
    return;
  }
  replyTarget=message;
  replyComposerPreview.querySelector("b").textContent="Ответ на сообщение · "+replyAuthorName(message.sender_id);
  replyComposerPreview.querySelector("span").textContent=message.message_type==="image"?"Фотография":(message.body||"Сообщение");
  replyComposerPreview.hidden=false;
}
function clearReplyTarget(){
  replyTarget=null;
  replyComposerPreview.hidden=true;
  replyComposerPreview.querySelector("span").textContent="";
}
async function jumpToRepliedMessage(messageId){
  if(!messageId||!activeConversation)return;
  const conversationId=activeConversation.id,userId=currentUser?.id,client=sb;
  let target=[...messageList.querySelectorAll(".message-row")].find(row=>row.dataset.messageId===messageId);
  if(!target){
    const cached=await readTmmCache("messages",messageCacheKey(conversationId));
    if(client!==sb||currentUser?.id!==userId||activeConversation?.id!==conversationId)return;
    const cachedMessage=(cached||[]).find(message=>message.id===messageId);
    if(cachedMessage){
      addMessageToView(cachedMessage,{autoScroll:false});
      target=[...messageList.querySelectorAll(".message-row")].find(row=>row.dataset.messageId===messageId);
    }
  }
  if(!target&&client&&navigator.onLine){
    const {data,error}=await client.from("messages")
      .select("id,client_message_id,conversation_id,sender_id,body,message_type,created_at,edited_at,reply_to_message_id,reply_to_body,reply_to_sender_id,reply_to_message_type")
      .eq("id",messageId).eq("conversation_id",conversationId).maybeSingle();
    if(client!==sb||currentUser?.id!==userId||activeConversation?.id!==conversationId)return;
    if(!error&&data){
      let attachment=null;
      if(data.message_type==="image"||data.message_type==="file"){
        const result=await client.from("message_attachments").select("message_id,storage_path,file_name,mime_type,byte_size").eq("message_id",data.id).maybeSingle();
        attachment=result.data||null;
      }
      if(client!==sb||currentUser?.id!==userId||activeConversation?.id!==conversationId)return;
      addMessageToView({...data,attachment},{autoScroll:false});
      target=[...messageList.querySelectorAll(".message-row")].find(row=>row.dataset.messageId===messageId);
      if(target)void mergeAndWriteMessagesCache(conversationId,[{...data,attachment}]);
    }
  }
  if(target){
    target.scrollIntoView({behavior:"smooth",block:"center"});
    target.classList.add("reply-highlight");
    window.setTimeout(()=>target.classList.remove("reply-highlight"),1300);
  }
}
function setEditTarget(message){
  if(!message?.id||message.pending||message.sender_id!==currentUser?.id||message.message_type==="image"||typeof message.body!=="string")return;
  clearReplyTarget();
  editDraftBefore=messageInput.value;
  editTarget=message;
  editComposerPreview.querySelector("span").textContent=message.body||"";
  editComposerPreview.hidden=false;
  messageInput.value=message.body||"";
  messageInput.placeholder="Изменить сообщение...";
  document.getElementById("attach-photo").disabled=true;
  const sendButton=document.getElementById("send-message");
  sendButton.textContent="✓";
  sendButton.setAttribute("aria-label","Сохранить изменения");
  messageInput.focus();
  messageInput.setSelectionRange(messageInput.value.length,messageInput.value.length);
}
function clearEditTarget(clearInput=false){
  const wasEditing=!!editTarget;
  editTarget=null;
  editComposerPreview.hidden=true;
  editComposerPreview.querySelector("span").textContent="";
  messageInput.placeholder="Сообщение...";
  document.getElementById("attach-photo").disabled=false;
  const sendButton=document.getElementById("send-message");
  sendButton.textContent="➤";
  sendButton.setAttribute("aria-label","Отправить");
  if(wasEditing&&clearInput)messageInput.value=editDraftBefore||"";
  editDraftBefore=null;
}
function applyMessageUpdate(message){
  if(!message?.id)return;
  const row=messageList.querySelector('[data-message-id="'+message.id+'"]');
  if(!row)return;
  const previous=row._tmmMessage||{};
  row._tmmMessage={...previous,...message};
  let body=row.querySelector(".message-body");
  if(message.body){
    if(!body){body=document.createElement("div");body.className="message-body";row.querySelector(".message-meta")?.before(body);}
    body.textContent=message.body;
  }else if(body)body.remove();
  const meta=row.querySelector(".message-meta");
  if(meta)meta.textContent=timeLabel(message.created_at||previous.created_at)+(message.edited_at?" · изменено":"")+(row._tmmMessage.sender_id===currentUser?.id?" · "+receiptLabel(row._tmmMessage.receipt):"");
  cacheConversationMessage(row._tmmMessage);
}

const TMM_REACTION_EMOJIS=["❤️","👍","👎","🤙","😂","😤","🫪","🔥"];
let reactionBusy=new Set();
function renderMessageReactions(row){
  if(!row?.isConnected)return;
  const message=row._tmmMessage;
  let bar=row.querySelector(".message-reactions");
  if(!bar){bar=document.createElement("div");bar.className="message-reactions";row.querySelector(".message-bubble")?.append(bar);}
  bar.replaceChildren();
  const groups=new Map();
  (message?.reactions||[]).forEach(item=>{
    if(!groups.has(item.emoji))groups.set(item.emoji,[]);
    groups.get(item.emoji).push(item);
  });
  for(const [emoji,items] of groups){
    const chip=document.createElement("button");
    chip.type="button";chip.className="reaction-chip"+(items.some(item=>item.user_id===currentUser?.id)?" mine":"");
    chip.textContent=emoji+" "+items.length;
    chip.setAttribute("aria-label",emoji+", реакций: "+items.length);
    chip.addEventListener("click",event=>{event.stopPropagation();toggleMessageReaction(message,emoji);});
    bar.append(chip);
  }
  const add=document.createElement("button");
  add.type="button";add.className="reaction-add";add.textContent="☺";
  add.setAttribute("aria-label","Добавить реакцию");
  add.addEventListener("click",event=>{
    event.stopPropagation();
    let picker=row.querySelector(".reaction-picker");
    if(picker){picker.remove();return;}
    picker=document.createElement("div");picker.className="reaction-picker";
    TMM_REACTION_EMOJIS.forEach(emoji=>{
      const option=document.createElement("button");option.type="button";option.textContent=emoji;
      option.addEventListener("click",ev=>{ev.stopPropagation();picker.remove();toggleMessageReaction(message,emoji);});
      picker.append(option);
    });
    bar.append(picker);
  });
  bar.append(add);
}
async function toggleMessageReaction(message,emoji){
  if(!sb||!currentUser||!activeConversation||!message?.id||message.pending||!TMM_REACTION_EMOJIS.includes(emoji))return;
  const key=message.id+":"+currentUser.id;
  if(reactionBusy.has(key))return;
  reactionBusy.add(key);
  try{
    const existing=(message.reactions||[]).find(item=>item.user_id===currentUser.id);
    if(existing?.emoji===emoji){
      const {error}=await sb.from("message_reactions").delete().eq("message_id",message.id).eq("user_id",currentUser.id);
      if(error)throw error;
      message.reactions=(message.reactions||[]).filter(item=>item.user_id!==currentUser.id);
    }else{
      const row={message_id:message.id,conversation_id:message.conversation_id,user_id:currentUser.id,emoji};
      const {data,error}=await sb.from("message_reactions").upsert(row,{onConflict:"message_id,user_id"}).select("message_id,conversation_id,user_id,emoji").single();
      if(error)throw error;
      message.reactions=(message.reactions||[]).filter(item=>item.user_id!==currentUser.id);
      message.reactions.push(data||row);
    }
    const messageRow=messageList.querySelector('[data-message-id="'+message.id+'"]');
    if(messageRow)renderMessageReactions(messageRow);
    cacheConversationMessage(message);
  }catch(error){console.warn("TMM reaction update failed:",error?.message||error);}
  finally{reactionBusy.delete(key);}
}
async function loadMessageReactions(messages,client=sb,conversationId=activeConversation?.id){
  if(!navigator.onLine)return;
  const ids=(messages||[]).map(item=>item.id).filter(Boolean);
  if(!ids.length||!client)return;
  const {data,error}=await client.from("message_reactions")
    .select("message_id,conversation_id,user_id,emoji").in("message_id",ids);
  if(error){console.warn("TMM reactions load failed:",error.message);return;}
  if(client!==sb||activeConversation?.id!==conversationId)return;
  const grouped=new Map();
  (data||[]).forEach(item=>{if(!grouped.has(item.message_id))grouped.set(item.message_id,[]);grouped.get(item.message_id).push(item);});
  messages.forEach(message=>{
    message.reactions=grouped.get(message.id)||[];
    const row=messageList.querySelector('[data-message-id="'+message.id+'"]');
    if(row){row._tmmMessage.reactions=message.reactions;renderMessageReactions(row);}
  });
}

function addMessageToView(message, options = {}) {
  if (!messageList || !message) return;
  messageList.querySelector(".history-loading,.history-empty")?.remove();
  const id = message.id || message.client_message_id;
  const alreadyLoaded=(message.client_message_id&&loadedMessages.has(message.client_message_id))||(id&&loadedMessages.has(id));
  if(alreadyLoaded){
    const existingRow=[...messageList.children].find(item=>item.dataset.messageId===String(id));
    if(existingRow){
      existingRow._tmmMessage={...existingRow._tmmMessage,...message};
      if(message.message_type==="image"&&message.attachment?.storage_path){
        let image=existingRow.querySelector(".message-image");
        if(!image){
          image=document.createElement("img");
          image.className="message-image";
          image.alt=message.attachment.file_name||"Фотография";
          image.loading="lazy";
          image.addEventListener("click",event=>{event.stopPropagation();if(image.dataset.tmmDeferred==="true"){void setMessageImageSource(image,existingRow._tmmMessage,true);return;}openImageViewer(image);});
          image.addEventListener("load",()=>scrollMessageListToLatest(pinChatToLatest),{once:true});
          const meta=existingRow.querySelector(".message-meta");
          existingRow.querySelector(".message-bubble")?.insertBefore(image,meta||null);
        }
        setMessageImageSource(image,existingRow._tmmMessage);
      }
      if(message.message_type==="file"&&message.attachment?.mime_type?.toLowerCase().startsWith("audio/")&&!existingRow.querySelector(".message-audio-load,.message-audio-player"))renderAudioAttachment(existingRow.querySelector(".message-bubble"),existingRow._tmmMessage);
      if(message.message_type==="file"&&message.attachment?.storage_path&&!message.attachment?.mime_type?.toLowerCase().startsWith("audio/")&&!existingRow.querySelector(".message-file-link")){
        const link=document.createElement("button");link.type="button";link.className="message-file-link";
        link.textContent="▤  "+(message.attachment.file_name||"Скачать файл")+" · "+formatBytes(Number(message.attachment.byte_size)||0);
        link.addEventListener("click",async()=>{
          try{const {data,error}=await sb.storage.from("chat-attachments").createSignedUrl(message.attachment.storage_path,3600);if(error||!data?.signedUrl)throw error||new Error("Не удалось получить ссылку на файл.");window.open(data.signedUrl,"_blank","noopener");}
          catch(error){window.alert(error?.message||"Не удалось открыть файл.");}
        });
        existingRow.querySelector(".message-bubble")?.insertBefore(link,existingRow.querySelector(".message-meta")||null);
      }
      const parsedMapMessage=window.TMMMapUtils?.parseMapMessage(existingRow._tmmMessage?.body);
      if(parsedMapMessage&&!existingRow.querySelector(".message-map-card")){
        const mapCard=document.createElement("button");mapCard.type="button";mapCard.className="message-map-card";
        const mapTitle=document.createElement("b");mapTitle.textContent=parsedMapMessage.type==="location"?"Местоположение":parsedMapMessage.type==="route"?"Маршрут":"Метка";
        const mapDetail=document.createElement("span");mapDetail.textContent=parsedMapMessage.points.map(point=>window.TMMMapUtils.formatPoint(point)).join(" → ");
        mapCard.append(mapTitle,mapDetail);mapCard.addEventListener("click",()=>openTacticalMap(parsedMapMessage));
        existingRow.querySelector(".message-bubble")?.insertBefore(mapCard,existingRow.querySelector(".message-meta")||null);
      }
      const meta=existingRow.querySelector(".message-meta");
      if(meta)meta.textContent=timeLabel(message.created_at)+(message.edited_at?" · изменено":"")+(message.pending?" · отправляется":existingRow.classList.contains("outgoing")?" · "+receiptLabel(message.receipt):"");
    }
    return;
  }
  if (id) loadedMessages.set(id, true);
  if (message.client_message_id) loadedMessages.set(message.client_message_id, true);
  const own = message.sender_id === currentUser?.id;
  const row = document.createElement("div");
  row.className = "message-row " + (own ? "outgoing" : "incoming");
  row.dataset.messageId = id || "";
  row._tmmMessage = message;
  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  if(message.reply_to_body!==null&&message.reply_to_body!==undefined||message.reply_to_message_type){
    const quote=document.createElement("button");
    quote.type="button";
    quote.className="message-reply-preview";
    const author=document.createElement("b");
    author.textContent=replyAuthorName(message.reply_to_sender_id);
    const excerpt=document.createElement("span");
    excerpt.textContent=replySnippet(message);
    quote.append(author,excerpt);
    quote.addEventListener("click",event=>{
      event.stopPropagation();
      jumpToRepliedMessage(message.reply_to_message_id);
    });
    bubble.append(quote);
  }
  if (message.message_type === "image" && message.attachment?.storage_path) {
    const image = document.createElement("img");
    image.className = "message-image";
    image.alt = message.attachment.file_name || "Фотография";
    image.loading = "lazy";
    image.addEventListener("click", event => {
      event.stopPropagation();
      if(image.dataset.tmmDeferred==="true"){void setMessageImageSource(image,message,true);return;}
      openImageViewer(image);
    });
    image.addEventListener("load",()=>scrollMessageListToLatest(pinChatToLatest),{once:true});
    bubble.append(image);
    setMessageImageSource(image,message);
  }
  if(message.message_type==="file"&&message.attachment?.mime_type?.toLowerCase().startsWith("audio/")){
    renderAudioAttachment(bubble,message);
  }
  if(message.message_type==="file"&&message.attachment?.storage_path&&!message.attachment?.mime_type?.toLowerCase().startsWith("audio/")){
    const fileLink=document.createElement("button");
    fileLink.type="button";fileLink.className="message-file-link";
    fileLink.textContent="▤  "+(message.attachment.file_name||"Скачать файл")+" · "+formatBytes(Number(message.attachment.byte_size)||0);
    fileLink.addEventListener("click",async()=>{
      fileLink.disabled=true;
      try{
        const {data,error}=await sb.storage.from("chat-attachments").createSignedUrl(message.attachment.storage_path,3600);
        if(error||!data?.signedUrl)throw error||new Error("Не удалось получить ссылку на файл.");
        window.open(data.signedUrl,"_blank","noopener");
      }catch(error){window.alert(error?.message||"Не удалось открыть файл.");}
      finally{fileLink.disabled=false;}
    });
    bubble.append(fileLink);
  }
  const mapMessage=window.TMMMapUtils?.parseMapMessage(message.body);
  const isAudioMessage=message.message_type==="file"&&message.attachment?.mime_type?.toLowerCase().startsWith("audio/");
  if(mapMessage){
    const mapCard=document.createElement("button");mapCard.type="button";mapCard.className="message-map-card";
    const mapTitle=document.createElement("b");mapTitle.textContent=mapMessage.type==="location"?"Местоположение":mapMessage.type==="route"?"Маршрут":"Метка";
    const mapDetail=document.createElement("span");mapDetail.textContent=mapMessage.points.map(point=>window.TMMMapUtils.formatPoint(point)).join(" → ");
    mapCard.append(mapTitle,mapDetail);mapCard.addEventListener("click",()=>openTacticalMap(mapMessage));bubble.append(mapCard);
  }else if (message.body&&!isAudioMessage) {
    const body = document.createElement("div");
    body.className = "message-body";
    body.textContent = message.body;
    bubble.append(body);
  }
  const meta = document.createElement("div");
  meta.className = "message-meta";
  meta.textContent = timeLabel(message.created_at) + (message.edited_at ? " · изменено" : "") + (message.pending ? " · отправляется" : own ? " · " + receiptLabel(message.receipt) : "");
  bubble.append(meta);
  row.append(bubble);
  const incomingTime=new Date(message.created_at||0).getTime();
  const incomingId=String(id||"");
  const insertBefore=[...messageList.querySelectorAll(".message-row")].find(existing=>{
    const existingTime=new Date(existing._tmmMessage?.created_at||0).getTime();
    return existingTime>incomingTime||(existingTime===incomingTime&&String(existing.dataset.messageId||"")>incomingId);
  })||null;
  messageList.insertBefore(row,insertBefore);
  renderMessageReactions(row);
  if(options.autoScroll!==false&&own)scrollMessageListToLatest(true);
}
async function markIncomingReceipts(messages, markRead = false) {
  if (!sb || !currentUser || !messages?.length) return;
  const incoming = messages.filter(message => message?.id && message.sender_id !== currentUser.id);
  if (!incoming.length) return;
  const client=sb,userId=currentUser.id;
  if(markRead){
    const conversationIds=[...new Set(incoming.map(message=>message.conversation_id).filter(Boolean))];
    for(const conversationId of conversationIds){
      const {error}=await client.rpc("mark_tmm_conversation_read",{p_conversation_id:conversationId});
      if(error)console.warn("TMM receipt read mark failed:",error.message);
      else invalidateTmmUnreadCounts(userId);
    }
    return;
  }
  const now=new Date().toISOString();
  const rows=incoming.map(message=>({
    message_id:message.id,
    conversation_id:message.conversation_id,
    user_id:userId,
    delivered_at:now,
    read_at:null
  }));
  // Insert only when a receipt does not exist. This preserves an earlier read_at
  // without a preliminary SELECT and avoids overwriting an existing receipt.
  const {error}=await client.from("message_receipts").upsert(rows,{
    onConflict:"message_id,user_id",
    ignoreDuplicates:true
  });
  if(error)console.warn("TMM receipt update failed:",error.message);
}
const chatNotificationSettingsCache=new Map();
const DEFAULT_CHAT_SETTINGS={notifications_enabled:true,sound_enabled:true,vibration_enabled:true,show_message_preview:true};
function normalizeChatSettings(settings){
  return {...DEFAULT_CHAT_SETTINGS,...(settings||{})};
}
async function loadChatSettings(conversationId) {
  if (!sb || !currentUser || !conversationId) return {...DEFAULT_CHAT_SETTINGS};
  const cacheKey=currentUser.id+":"+conversationId;
  if(chatNotificationSettingsCache.has(cacheKey)) return chatNotificationSettingsCache.get(cacheKey);
  const {data,error}=await sb.from("conversation_settings")
    .select("notifications_enabled,sound_enabled,vibration_enabled,show_message_preview")
    .eq("conversation_id",conversationId)
    .eq("user_id",currentUser.id)
    .maybeSingle();
  if(error) console.warn("TMM chat settings load failed:",error.message);
  const settings=normalizeChatSettings(data);
  chatNotificationSettingsCache.set(cacheKey,settings);
  return settings;
}
async function saveChatSetting(field,value) {
  if(!sb||!currentUser||!activeConversation)return;
  const allowed=["notifications_enabled","sound_enabled","vibration_enabled","show_message_preview"];
  if(!allowed.includes(field))return;
  const cacheKey=currentUser.id+":"+activeConversation.id;
  const previous=normalizeChatSettings(await loadChatSettings(activeConversation.id));
  const updated={...previous,[field]:Boolean(value)};
  const {error}=await sb.from("conversation_settings").upsert({
    conversation_id:activeConversation.id,
    user_id:currentUser.id,
    ...updated,
    updated_at:new Date().toISOString()
  },{onConflict:"user_id,conversation_id"});
  if(error){
    window.alert("Не удалось сохранить настройку. Проверь соединение.");
    const controlIds={notifications_enabled:"chat-notifications-enabled",sound_enabled:"chat-sound-enabled",vibration_enabled:"chat-vibration-enabled",show_message_preview:"chat-preview-enabled"};
    const control=document.getElementById(controlIds[field]);
    if(control)control.checked=previous[field];
    return;
  }
  chatNotificationSettingsCache.set(cacheKey,updated);
}
const unreadCountsCache=new Map();
const unreadCountsPromises=new Map();
async function fetchTmmUnreadCounts(client,userId){
  const cached=unreadCountsCache.get(userId);
  if(cached&&Date.now()-cached.at<2500)return {data:cached.data,error:null};
  const pending=unreadCountsPromises.get(userId);
  if(pending)return pending;
  const task=client.rpc("get_tmm_unread_counts").then(result=>{
    if(!result.error&&client===sb&&currentUser?.id===userId){
      unreadCountsCache.set(userId,{data:result.data||[],at:Date.now()});
    }
    return result;
  }).finally(()=>{
    if(unreadCountsPromises.get(userId)===task)unreadCountsPromises.delete(userId);
  });
  unreadCountsPromises.set(userId,task);
  return task;
}
function invalidateTmmUnreadCounts(userId=currentUser?.id){
  if(userId)unreadCountsCache.delete(userId);
}

async function notifyIncomingMessage(message) {
  if(!message || message.sender_id===currentUser?.id) return;
  const viewingConversation=activeConversation?.id===message.conversation_id
    && document.querySelector(".conversation-screen")?.classList.contains("active")
    && !document.hidden;
  if(viewingConversation)return;
  const settings=await loadChatSettings(message.conversation_id);
  if(!settings.notifications_enabled || !("Notification" in window) || Notification.permission!=="granted") return;
  const client=sb,user=currentUser;
  if(!client||!user)return;
  const [{data:peer},{data:counts,error:countError}]=await Promise.all([
    client.from("profile_directory").select("display_name,username").eq("id",message.sender_id).maybeSingle(),
    fetchTmmUnreadCounts(client,user.id)
  ]);
  if(client!==sb||currentUser?.id!==user.id)return;
  if(countError)console.warn("TMM unread notification count failed:",countError.message);
  const unread=Number((counts||[]).find(item=>item.conversation_id===message.conversation_id)?.unread_count||1);
  const title=peer?.display_name || peer?.username || "Новое сообщение";
  const pluralMessages=count=>{
    const mod10=count%10,mod100=count%100;
    if(mod10===1&&mod100!==11)return "новое сообщение";
    if(mod10>=2&&mod10<=4&&(mod100<12||mod100>14))return "новых сообщения";
    return "новых сообщений";
  };
  let body="";
  if(!settings.show_message_preview){
    body="Новое сообщение";
  }else if(unread>5){
    body=`${unread} ${pluralMessages(unread)}`;
  }else{
    const {data:recentMessages,error:recentError}=await client.from("messages")
      .select("id,body,message_type,created_at")
      .eq("conversation_id",message.conversation_id)
      .neq("sender_id",user.id)
      .order("created_at",{ascending:false})
      .limit(5);
    if(recentError)console.warn("TMM notification previews failed:",recentError.message);
    const recent=recentMessages||[];
    const ids=recent.map(item=>item.id);
    let readIds=new Set();
    if(ids.length){
      const {data:receipts,error:receiptError}=await client.from("message_receipts")
        .select("message_id").eq("user_id",user.id).in("message_id",ids).not("read_at","is",null);
      if(receiptError)console.warn("TMM notification receipts failed:",receiptError.message);
      else readIds=new Set((receipts||[]).map(item=>item.message_id));
    }
    const previews=recent.filter(item=>!readIds.has(item.id)).reverse().map(item=>{
      if(item.message_type==="image")return "Отправил фотографию";
      const value=typeof item.body==="string"?item.body.replace(/[\s\u0000-\u001f]+/g," ").trim():"";
      return value?value.slice(0,140):"Новое сообщение";
    });
    body=previews.length?previews.join("\n"):"Новое сообщение";
  }
  const options={body,tag:"tmm-"+message.conversation_id,renotify:false,silent:!settings.sound_enabled,vibrate:settings.vibration_enabled?[180,90,180]:[],data:{url:"/",conversationId:message.conversation_id}};
  try{
    const registration="serviceWorker" in navigator
      ? await navigator.serviceWorker.getRegistration().catch(()=>null)
      : null;
    if(registration?.showNotification) await registration.showNotification(title,options);
    else new Notification(title,options);
  }catch{
    try{new Notification(title,options)}catch{}
  }
}
function applyProfilePresenceUpdate(profile) {
  if(!profile?.id)return;
  const lastSeen=profile.last_seen_at?new Date(profile.last_seen_at).getTime():0;
  const age=lastSeen?Date.now()-lastSeen:Infinity;
  const status=profile.show_online_status&&profile.presence_status==="В сети"&&age<120000
    ?"В сети"
    :profile.show_last_seen&&age<86400000
      ?"Был недавно"
      :"Не в сети";
  if(activePeer?.id===profile.id&&activeConversation){
    activePeer={...activePeer,...profile,status};
    const statusElement=document.getElementById("conversation-status");
    if(statusElement&&!statusElement.classList.contains("is-typing"))statusElement.textContent=status;
    setAvatarElement(document.getElementById("conversation-avatar"),activePeer);
  }
  const row=[...chatList.querySelectorAll(".chat-row")].find(item=>item.dataset.peerId===profile.id);
  const rowStatus=row?.querySelector(".chat-row-meta small");
  if(rowStatus)rowStatus.textContent=status;
  readTmmCache("chatLists",currentUser?.id).then(items=>{
    if(!Array.isArray(items))return;
    let changed=false;
    const updated=items.map(item=>{
      if(item.peer?.id!==profile.id)return item;
      changed=true;
      return {...item,peer:{...item.peer,...profile,status}};
    });
    if(changed)writeTmmCache("chatLists",currentUser.id,updated);
  }).catch(()=>{});
}

async function refreshActivePeerStatus(peerId,conversationId) {
  if(!sb||!currentUser||!peerId||!navigator.onLine)return;
  const client=sb,user=currentUser;
  const {data,error}=await client.from("profile_directory")
    .select("id,username,display_name,avatar_path,status,last_seen_at")
    .eq("id",peerId).maybeSingle();
  if(error||!data||sb!==client||currentUser?.id!==user.id)return;
  if(activeConversation?.id!==conversationId||activePeer?.id!==peerId)return;
  activePeer={...activePeer,...data};
  const status=document.getElementById("conversation-status");
  if(status&&!status.classList.contains("is-typing"))status.textContent=data.status||"Не в сети";
  setAvatarElement(document.getElementById("conversation-avatar"),data);
}

async function setupInboxRealtime() {
  if(!sb||!currentUser)return;
  const client=sb,user=currentUser;
  if(inboxChannel) await client.removeChannel(inboxChannel);
  inboxChannel=client.channel("tmm-inbox-"+user.id)
    .on("postgres_changes",{
      event:"INSERT",schema:"public",table:"messages",
      filter:"sender_id=neq."+user.id
    },async payload=>{
      if(sb!==client||currentUser?.id!==user.id)return;
      const isOpen=activeConversation?.id===payload.new.conversation_id
        && document.querySelector(".conversation-screen")?.classList.contains("active")
        && document.visibilityState==="visible";
      await markIncomingReceipts([payload.new],isOpen);
      if(!isOpen){
        await notifyIncomingMessage(payload.new);
        refreshChats();
      }
    })
    .on("postgres_changes",{
      event:"UPDATE",schema:"public",table:"profiles",
      filter:"id=neq."+user.id
    },payload=>{
      if(sb!==client||currentUser?.id!==user.id)return;
      applyProfilePresenceUpdate(payload.new);
    })
    .subscribe();
}

function bindPersonProfileTriggers(root){
  if(root!==contactResults)return;
  root?.querySelectorAll("[data-view-profile]").forEach(element=>{
    element.addEventListener("click",event=>{
      event.preventDefault();
      event.stopPropagation();
      openPersonProfile(element.dataset.viewProfile);
    });
  });
}

function renderContactResults(profiles) {
  if (!profiles.length) {
    contactResults.innerHTML = '<div class="empty-state compact"><div class="empty-icon">⌕</div><h2>Никого не нашли</h2><p>Проверь username. Можно искать по началу ника.</p></div>';
    return;
  }
  contactResults.innerHTML = profiles.map(profile => `
    <article class="person-row">
<span class="person-profile-trigger" data-view-profile="${escapeHTML(profile.id)}">${avatarMarkup(profile,"person-avatar")}</span>
      <div class="person-info" data-view-profile="${escapeHTML(profile.id)}"><b>${escapeHTML(profile.display_name || profile.username)}</b><small>@${escapeHTML(profile.username)} · ${escapeHTML(profile.status || "Не в сети")}</small></div>
      <button class="person-action" type="button" data-start-chat="${escapeHTML(profile.id)}">Написать</button>
    </article>`).join("");
  bindPersonProfileTriggers(contactResults);
  contactResults.querySelectorAll("[data-start-chat]").forEach(button => {
    button.addEventListener("click", () => startConversation(button.dataset.startChat));
  });
}
async function searchContacts() {
  if (!sb || !currentUser) return;
  const term = contactSearch.value.trim().replace(/^@/,"").toLowerCase().replace(/[^a-z0-9_]/g,"");
  if (term.length < 2) {
    contactResults.innerHTML = '<div class="empty-state compact"><div class="empty-icon">⌕</div><h2>Найди собеседника</h2><p>Введи минимум два символа username.</p></div>';
    return;
  }
  const { data, error } = await sb.from("profile_directory")
    .select("id,username,display_name,avatar_path,status,last_seen_at")
    .ilike("username", term + "%")
    .neq("id", currentUser.id)
    .order("username")
    .limit(20);
  if (error) {
    contactResults.innerHTML = '<p class="inline-error">Не удалось выполнить поиск. Проверь соединение.</p>';
    return;
  }
  renderContactResults(data || []);
}
contactSearch?.addEventListener("input", () => {
  clearTimeout(contactSearchTimer);
  contactSearchTimer = setTimeout(searchContacts, 350);
});

let viewedProfile=null;
const personProfileModal=document.getElementById("person-profile-modal");
const personProfileContent=document.getElementById("person-profile-content");
const personProfileClose=document.getElementById("person-profile-close");
if(personProfileModal&&personProfileModal.parentElement!==document.body)document.body.appendChild(personProfileModal);
function closePersonProfile(){
  if(personProfileModal)personProfileModal.hidden=true;
  viewedProfile=null;
}
function formatProfileDate(value){
  if(!value)return "";
  const date=new Date(value);
  if(Number.isNaN(date.getTime()))return "";
  return new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"long",year:"numeric"}).format(date);
}
async function openPersonProfile(userId,knownProfile=null){
  if(!userId||userId===currentUser?.id||!sb||!personProfileModal||!personProfileContent)return;
  personProfileModal.hidden=false;
  personProfileContent.innerHTML='<div class="person-profile-loading">Загружаем профиль…</div>';
  const client=sb,user=currentUser;
  let profile=knownProfile;
  if(!profile||!profile.bio&&!profile.created_at){
    const result=await client.from("profile_directory").select("*").eq("id",userId).maybeSingle();
    if(result.error||!result.data){
      if(client===sb&&currentUser?.id===user?.id)personProfileContent.innerHTML='<div class="person-profile-loading">Не удалось загрузить профиль. Проверь подключение.</div>';
      return;
    }
    profile={...profile,...result.data};
  }
  if(client!==sb||currentUser?.id!==user?.id||personProfileModal.hidden)return;
  viewedProfile=profile;
  const displayName=profile.display_name||profile.username||"Пользователь";
  const bio=String(profile.bio||"").trim();
  const created=formatProfileDate(profile.created_at);
  const status=profile.status||"Не в сети";
  const avatar=avatarMarkup(profile,"person-profile-avatar");
  personProfileContent.innerHTML=`
    <div class="person-profile-top">
      <div class="person-profile-avatar-wrap">${avatar}</div>
      <h2>${escapeHTML(displayName)}</h2>
      <p class="person-profile-status ${status==="В сети"?"is-online":""}">${escapeHTML(status)}</p>
      ${bio?`<p class="person-profile-bio">${escapeHTML(bio)}</p>`:'<p class="person-profile-bio is-empty">Пользователь пока ничего не рассказал о себе.</p>'}
    </div>
    <div class="person-profile-details">
      <div><span>Имя пользователя</span><b>@${escapeHTML(profile.username||"—")}</b></div>
      ${created?`<div><span>Дата регистрации</span><b>${escapeHTML(created)}</b></div>`:""}
    </div>
    <button class="primary-button person-profile-message" id="person-profile-message" type="button">Написать сообщение</button>`;
  document.getElementById("person-profile-message")?.addEventListener("click",async()=>{
    const target=viewedProfile;
    closePersonProfile();
    if(target)await startConversation(target.id);
  });
}
// Profile triggers are bound directly when their rows are rendered. This avoids
// nested chat-row button handlers swallowing profile taps on mobile devices.
personProfileClose?.addEventListener("click",closePersonProfile);
personProfileModal?.addEventListener("click",event=>{
  if(event.target===personProfileModal)closePersonProfile();
});
document.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&personProfileModal&&!personProfileModal.hidden)closePersonProfile();
});
// Use a document-level capture handler so clicks on nested avatar images and the name
// cannot be swallowed by header or screen-level handlers.
document.addEventListener("click",event=>{
  const trigger=event.target instanceof Element
    ? event.target.closest("#conversation-person[data-view-profile]")
    : null;
  if(activeScreen!=="conversation"||!trigger||!activePeer?.id||trigger.dataset.viewProfile!==activePeer.id)return;
  event.preventDefault();
  event.stopPropagation();
  openPersonProfile(activePeer.id);
},true);


async function startConversation(peerId) {
  if (!sb || !currentUser || !peerId || peerId === currentUser.id) return;
  const { data: peer, error: peerError } = await sb.from("profile_directory")
    .select("id,username,display_name,avatar_path,status,last_seen_at").eq("id",peerId).single();
  if (peerError || !peer) return;
  const [a,b] = [currentUser.id,peerId].sort();
  let { data: conversation, error } = await sb.from("conversations")
    .select("id,participant_a,participant_b")
    .or(`and(participant_a.eq.${a},participant_b.eq.${b}),and(participant_a.eq.${b},participant_b.eq.${a})`)
    .limit(1).maybeSingle();
  if (error) {
    contactResults.querySelector(".inline-error")?.remove();
    return;
  }
  if (!conversation) {
    const created = await sb.from("conversations").insert({
      participant_a:a, participant_b:b, created_by:currentUser.id
    }).select("id,participant_a,participant_b").single();
    if (created.error) {
      const retry = await sb.from("conversations").select("id,participant_a,participant_b")
        .or(`and(participant_a.eq.${a},participant_b.eq.${b}),and(participant_a.eq.${b},participant_b.eq.${a})`)
        .limit(1).maybeSingle();
      if (retry.error || !retry.data) return;
      conversation = retry.data;
    } else conversation = created.data;
  }
  await sb.from("contacts").upsert({user_id:currentUser.id,contact_user_id:peerId},{onConflict:"user_id,contact_user_id",ignoreDuplicates:true});
  await openConversation(conversation,peer);
}
function updateNavUnreadBadge(total){
  const badge=document.getElementById("nav-unread-count");
  if(!badge)return;
  const count=Math.max(0,Number(total)||0);
  badge.textContent=count>99?"99+":String(count);
  badge.hidden=count===0;
  badge.setAttribute("aria-label",count+` непрочитанных сообщений`);
}
async function applyChatListMessageUpdate(message,onlyIfLast=false){
  if(!message?.conversation_id||!currentUser)return false;
  const userId=currentUser.id;
  const items=await readTmmCache("chatLists",userId);
  if(!Array.isArray(items))return false;
  const index=items.findIndex(item=>item.conversation?.id===message.conversation_id);
  if(index<0)return false;
  const current=items[index];
  const isLast=current.last?.id===message.id;
  if(onlyIfLast&&!isLast)return true;
  if(!onlyIfLast&&current.last?.created_at&&new Date(current.last.created_at)>new Date(message.created_at))return true;
  const updated=[...items];
  updated[index]={
    ...current,
    conversation:{...current.conversation,last_message_at:message.created_at||current.conversation.last_message_at},
    last:{...current.last,...message}
  };
  updated.sort((a,b)=>new Date(b.last?.created_at||b.conversation.created_at)-new Date(a.last?.created_at||a.conversation.created_at));
  await writeTmmCache("chatLists",userId,updated);
  if(currentUser?.id===userId)renderChatRows(updated);
  return true;
}
async function applyChatListConversationRead(conversationId){
  if(!currentUser||!conversationId)return false;
  const userId=currentUser.id;
  const items=await readTmmCache("chatLists",userId);
  if(!Array.isArray(items))return false;
  let changed=false;
  const updated=items.map(item=>{
    if(item.conversation?.id!==conversationId)return item;
    changed=true;
    return {...item,unreadCount:0};
  });
  if(!changed)return false;
  await writeTmmCache("chatLists",userId,updated);
  if(currentUser?.id===userId)renderChatRows(updated);
  return true;
}
function renderChatRows(items,totalUnread=null){
  const total=totalUnread===null
    ?(items||[]).reduce((sum,item)=>sum+Math.max(0,Number(item.unreadCount)||0),0)
    :Math.max(0,Number(totalUnread)||0);
  updateNavUnreadBadge(total);
  if(!items?.length){
    chatList.innerHTML='<div class="empty-state"><div class="empty-icon">✉</div><h2>Пока тихо</h2><p>Когда появятся диалоги, они будут здесь.</p><button class="primary-button" data-go="contacts">Найти человека</button></div>';
    chatList.querySelector("[data-go=contacts]")?.addEventListener("click",()=>showScreen("contacts"));
    return;
  }
  chatList.innerHTML=items.map(item=>{
    const c=item.conversation,peer=item.peer||{id:c.participant_a===currentUser.id?c.participant_b:c.participant_a,username:"пользователь",display_name:"Пользователь",status:"Не в сети"},last=item.last;
    const unread=Math.max(0,Number(item.unreadCount)||0);
    return `<button class="chat-row" type="button" data-open-chat="${c.id}" data-peer-id="${peer.id}">
<span class="chat-row-avatar">${avatarMarkup(peer,"person-avatar")}</span>
      <span class="chat-row-main"><b>${escapeHTML(peer.display_name||peer.username)}</b><small>${escapeHTML(last?.message_type==="image"?"📷 Фотография":(last?.body||"Начните общение"))}</small></span>
      <span class="chat-row-meta"><small>${escapeHTML(peer.status||"Не в сети")}</small><time>${escapeHTML(timeLabel(last?.created_at))}</time>${unread?'<span class="unread-badge" aria-label="'+unread+' непрочитанных">'+(unread>99?'99+':unread)+'</span>':''}</span>
    </button>`;
  }).join("");
  chatList.querySelectorAll("[data-open-chat]").forEach(button=>{
    button.addEventListener("click",async ()=>{
      const item=items.find(x=>x.conversation.id===button.dataset.openChat);
      if(item)await openConversation(item.conversation,item.peer||{id:button.dataset.peerId,username:"пользователь",display_name:"Пользователь",status:"Не в сети"});
    });
  });
}
async function refreshChatsNow(options={}){
  if(!currentUser)return;
  const userId=currentUser.id;
  const cached=await readTmmCache("chatLists",userId);
  if(Array.isArray(cached))renderChatRows(cached.map(item=>item.peer?.status==="В сети"
    ?{...item,peer:{...item.peer,status:"Не в сети"}}:item));
  if(options.cacheOnly||!sb||!navigator.onLine)return;
  const client=sb;
  const {data:conversations,error}=await client.from("conversations").select("id,participant_a,participant_b,created_at,last_message_at")
    .or(`participant_a.eq.${userId},participant_b.eq.${userId}`).order("last_message_at",{ascending:false,nullsFirst:false}).limit(50);
  if(error||client!==sb||currentUser?.id!==userId)return;
  if(!conversations?.length){await writeTmmCache("chatLists",userId,[]);renderChatRows([]);return;}
  const peerIds=[...new Set(conversations.map(c=>c.participant_a===userId?c.participant_b:c.participant_a))];
  let [{data:peers,error:peersError},{data:messages},{data:unreadRows,error:unreadError}]=await Promise.all([
    client.from("profile_directory").select("id,username,display_name,avatar_path,status,last_seen_at").in("id",peerIds),
    client.from("messages").select("id,conversation_id,sender_id,body,message_type,created_at").in("conversation_id",conversations.map(c=>c.id)).order("created_at",{ascending:false}).limit(100),
    fetchTmmUnreadCounts(client,userId)
  ]);
  if(unreadError)console.warn("TMM unread counts load failed:",unreadError.message);
  const unreadMap=new Map((unreadRows||[]).map(row=>[row.conversation_id,Number(row.unread_count)||0]));
  if(peersError||!peers?.length){
    console.warn("TMM profile directory lookup failed:",peersError?.message||"no peer profiles returned");
    const fallback=await client.from("profiles").select("id,username,display_name,avatar_path,presence_status,last_seen_at,show_online_status,show_last_seen").in("id",peerIds);
    if(!fallback.error)peers=(fallback.data||[]).map(p=>({
      id:p.id,username:p.username,display_name:p.display_name,avatar_path:p.avatar_path,
      status:p.show_online_status&&p.presence_status==="В сети"&&p.last_seen_at&&Date.now()-new Date(p.last_seen_at).getTime()<120000
        ?"В сети":p.show_last_seen&&p.last_seen_at&&Date.now()-new Date(p.last_seen_at).getTime()<86400000?"Был недавно":"Не в сети"
    }));
    else console.warn("TMM direct profile lookup failed:",fallback.error.message);
  }
  if(client!==sb||currentUser?.id!==userId)return;
  const peerMap=new Map((peers||[]).map(p=>[p.id,p]));
  const lastMap=new Map();(messages||[]).forEach(m=>{if(!lastMap.has(m.conversation_id))lastMap.set(m.conversation_id,m);});
  const items=conversations.map(c=>{const peerId=c.participant_a===userId?c.participant_b:c.participant_a;return{conversation:c,peer:peerMap.get(peerId)||{id:peerId,username:"пользователь",display_name:"Пользователь",status:"Не в сети"},last:lastMap.get(c.id)||null,unreadCount:unreadMap.get(c.id)||0};})
    .sort((a,b)=>new Date(b.last?.created_at||b.conversation.created_at)-new Date(a.last?.created_at||a.conversation.created_at));
  await writeTmmCache("chatLists",userId,items);
  const messagesByConversation=new Map();
  (messages||[]).forEach(message=>{
    if(!message?.id||!message.conversation_id)return;
    if(!messagesByConversation.has(message.conversation_id))messagesByConversation.set(message.conversation_id,[]);
    messagesByConversation.get(message.conversation_id).push(message);
  });
  // Reuse the already-fetched preview batch to seed each dialog's local history without extra requests.
  for(const [conversationId,batch] of messagesByConversation){
    void mergeAndWriteMessagesCache(conversationId,batch);
  }
  const totalUnread=[...unreadMap.values()].reduce((sum,count)=>sum+count,0);
  renderChatRows(items,totalUnread);
}

let chatRefreshInFlight=null,chatRefreshPending=false,chatRefreshWaiters=[];
function refreshChats(options={}){
  if(options.cacheOnly)return refreshChatsNow(options);
  if(!currentUser)return Promise.resolve();
  chatRefreshPending=true;
  const promise=new Promise(resolve=>chatRefreshWaiters.push(resolve));
  if(!chatRefreshTimer&&!chatRefreshInFlight){
    chatRefreshTimer=window.setTimeout(async()=>{
      chatRefreshTimer=null;
      if(!chatRefreshPending)return;
      chatRefreshPending=false;
      const waiters=chatRefreshWaiters.splice(0);
      chatRefreshInFlight=refreshChatsNow({}).catch(error=>console.warn("TMM chat refresh failed:",error)).finally(()=>{
        chatRefreshInFlight=null;
        waiters.forEach(resolve=>resolve());
        if(chatRefreshPending)refreshChats();
      });
    },220);
  }else if(chatRefreshInFlight){
    chatRefreshInFlight.finally(()=>{if(chatRefreshPending&&!chatRefreshTimer)refreshChats();});
  }
  return promise;
}

async function deleteMessage(message,row,button){
  if(!currentUser||!message||!row)return false;
  if(button)button.disabled=true;
  const clientId=message.client_message_id||"";
  const queue=queuedMessages();
  const queued=clientId&&queue.some(item=>item.client_message_id===clientId);
  if(queued){
    if(navigator.onLine){
      const {error}=await sb.from("messages").delete().eq("sender_id",currentUser.id).eq("client_message_id",clientId);
      if(error){if(button)button.disabled=false;const meta=row.querySelector(".message-meta");if(meta)meta.textContent="Не удалось удалить";return false;}
    }
    saveQueuedMessages(queue.filter(item=>item.client_message_id!==clientId));
  }else{
    const base=sb.from("messages").delete().eq("sender_id",currentUser.id);
    const result=message.id?await base.eq("id",message.id):clientId?await base.eq("client_message_id",clientId):{error:new Error("Не удалось определить сообщение")};
    if(result.error){
      if(button)button.disabled=false;
      const meta=row.querySelector(".message-meta");if(meta)meta.textContent="Не удалось удалить";
      return false;
    }
  }
  row.remove();
  if((message.id||clientId)&&activeConversation)removeCachedConversationMessage(activeConversation.id,message.id||clientId);
  if(message.id)loadedMessages.delete(message.id);
  if(clientId)loadedMessages.delete(clientId);
  selectedMessages.delete(row);
  renderMessageSelection();
  refreshChats();
  return true;
}

async function loadOlderMessages(){
  if(olderMessagesLoading||!hasMoreMessages||!activeConversation)return;
  const first=messageList.querySelector(".message-row");
  const oldestMessage=first?._tmmMessage;
  const oldest=oldestMessage?.created_at;
  if(!oldestMessage)return;
  olderMessagesLoading=true;pinChatToLatest=false;olderMessagesButton.disabled=true;olderMessagesButton.textContent="Загружаем…";
  const client=sb,conversationId=activeConversation.id,userId=currentUser?.id;
  const oldHeight=messageList.scrollHeight,oldTop=messageList.scrollTop;
  try{
    const allCached=await readTmmCache("messages",messageCacheKey(conversationId))||[];
    if(client!==sb||currentUser?.id!==userId||activeConversation?.id!==conversationId)return;
    const localBatch=allCached.filter(item=>isMessageBeforeCursor(item,oldestMessage)).slice(-50);
    if(localBatch.length){
      const firstExisting=messageList.querySelector(".message-row");
      const newRows=[];
      localBatch.forEach(message=>{
        const before=new Set([...messageList.querySelectorAll(".message-row")]);
        addMessageToView(message);
        const row=[...messageList.querySelectorAll(".message-row")].find(item=>!before.has(item));
        if(row)newRows.push(row);
      });
      if(firstExisting)newRows.forEach(row=>messageList.insertBefore(row,firstExisting));
      messageList.scrollTop=oldTop+(messageList.scrollHeight-oldHeight);
      const complete=await readTmmCache("chatLists",historyCompleteKey(conversationId));
      hasMoreMessages=localBatch.length===50||!complete;
      if(!hasMoreMessages&&complete)olderMessagesButton.hidden=true;
      await loadMessageReactions(localBatch,client,conversationId);
      return;
    }
    const historyComplete=await readTmmCache("chatLists",historyCompleteKey(conversationId));
    if(historyComplete){hasMoreMessages=false;olderMessagesButton.hidden=true;return;}
    if(!navigator.onLine||!client){hasMoreMessages=false;olderMessagesButton.hidden=true;return;}
    const {data,error}=await client.from("messages")
      .select("id,client_message_id,conversation_id,sender_id,body,message_type,created_at,edited_at,reply_to_message_id,reply_to_body,reply_to_sender_id,reply_to_message_type")
      .eq("conversation_id",conversationId)
      .or("created_at.lt."+oldest+",and(created_at.eq."+oldest+",id.lt."+oldestMessage.id+")")
      .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(50);
    if(error)throw error;
    if(client!==sb||currentUser?.id!==userId||activeConversation?.id!==conversationId)return;
    const batch=(data||[]).reverse();
    hasMoreMessages=(data||[]).length===50;
    if(!batch.length){
      hasMoreMessages=false;
      await writeTmmCache("chatLists",historyCompleteKey(conversationId),true);
      olderMessagesButton.hidden=true;
      return;
    }
    const ids=batch.filter(m=>m.message_type==="image"||m.message_type==="file").map(m=>m.id);
    const ownIds=batch.filter(m=>m.sender_id===userId).map(m=>m.id);
    const [attachments,receipts]=await Promise.all([
      ids.length?client.from("message_attachments").select("message_id,storage_path,file_name,mime_type,byte_size").in("message_id",ids):Promise.resolve({data:[]}),
      ownIds.length?client.from("message_receipts").select("message_id,delivered_at,read_at").in("message_id",ownIds).eq("user_id",activePeer?.id||""):Promise.resolve({data:[]})
    ]);
    const attachmentMap=new Map((attachments.data||[]).map(item=>[item.message_id,item]));
    const receiptMap=new Map((receipts.data||[]).map(item=>[item.message_id,item]));
    const firstExisting=messageList.querySelector(".message-row");
    const newRows=[];
    batch.forEach(message=>{
      const complete={...message,attachment:attachmentMap.get(message.id)||null,receipt:receiptMap.get(message.id)||null};
      const before=new Set([...messageList.querySelectorAll(".message-row")]);
      addMessageToView(complete);
      const row=[...messageList.querySelectorAll(".message-row")].find(item=>!before.has(item));
      if(row)newRows.push(row);
    });
    if(firstExisting)newRows.forEach(row=>messageList.insertBefore(row,firstExisting));
    await loadMessageReactions(batch,client,conversationId);
    await mergeAndWriteMessagesCache(conversationId,batch);
    messageList.scrollTop=oldTop+(messageList.scrollHeight-oldHeight);
    if(!hasMoreMessages)await writeTmmCache("chatLists",historyCompleteKey(conversationId),true);
    olderMessagesButton.hidden=!hasMoreMessages;
  }catch(error){console.warn("TMM older messages load failed:",error?.message||error);olderMessagesButton.textContent="Не удалось загрузить. Повторить";}
  finally{olderMessagesLoading=false;olderMessagesButton.disabled=false;if(olderMessagesButton.textContent==="Загружаем…")olderMessagesButton.textContent="Загрузить предыдущие сообщения";}
}
olderMessagesButton.addEventListener("click",loadOlderMessages);

async function openConversation(conversation,peer,skipQueueRetry=false) {
  if(!tacticalMapOverlay.hidden)closeTacticalMap();
  if(voiceConversationId&&voiceConversationId!==conversation.id)cancelVoiceDraft();
  clearMessageSelection();
  if(activeScreen!=="conversation"){
    pushBackEntry();
    conversationBackEntry=true;
  }
  clearReplyTarget();
  if(editTarget){clearEditTarget(true);messageInput.value="";}
  activeConversation=conversation;
  activePeer=peer;
  applyTmmChatWallpaper(conversation.id, window.TMMChatPreferences?.getChatWallpaper(currentUser?.id, conversation.id));
  typingChannelReady=false;typingSendLastAt=0;clearTimeout(typingReceiveTimer);showPeerTyping(false);
  const conversationPerson=document.getElementById("conversation-person");
  if(conversationPerson)conversationPerson.dataset.viewProfile=peer.id;
  loadedMessages=new Map();
  hasMoreMessages=false;olderMessagesButton.hidden=true;olderMessagesButton.textContent="Загрузить предыдущие сообщения";
  document.getElementById("conversation-name").textContent=peer.display_name||peer.username;
  document.getElementById("conversation-status").textContent=peer.status||"Не в сети";
  setAvatarElement(document.getElementById("conversation-avatar"),peer);
  messageList.innerHTML="";
  messageList.style.visibility="hidden";
  pinChatToLatest=true;
  showScreen("conversation");
  const settingsPanel=document.getElementById("chat-settings-panel");
  const notificationsToggle=document.getElementById("chat-notifications-enabled");
  if(settingsPanel)settingsPanel.hidden=true;
  if(historySearchPanel){historySearchRequestId++;historySearchPanel.hidden=true;historySearchInput.value="";historySearchResults.replaceChildren();historySearchMore.hidden=true;}
  const cachedSettings=normalizeChatSettings(chatNotificationSettingsCache.get(currentUser.id+":"+conversation.id));
  const settingsControls={
    "chat-notifications-enabled":cachedSettings.notifications_enabled,
    "chat-sound-enabled":cachedSettings.sound_enabled,
    "chat-vibration-enabled":cachedSettings.vibration_enabled,
    "chat-preview-enabled":cachedSettings.show_message_preview
  };
  Object.entries(settingsControls).forEach(([id,value])=>{const control=document.getElementById(id);if(control)control.checked=value;});
  const userId=currentUser.id,client=sb;
  const cachedMessages=await readTmmCache("messages",messageCacheKey(conversation.id));
  if(activeConversation?.id!==conversation.id||currentUser?.id!==userId)return;
  if(cachedMessages?.length){
    cachedMessages.slice(-50).forEach(message=>addMessageToView(message,{autoScroll:false}));
    hasMoreMessages=cachedMessages.length>50;
    olderMessagesButton.hidden=!hasMoreMessages;
    messageList.dataset.cacheShown="1";
    // Reveal the cached history before waiting for the network.
    revealChatAtLatest();
  }else if(client&&navigator.onLine){
    messageList.innerHTML='<p class="history-loading">Загружаем последние сообщения…</p>';
    messageList.style.visibility="visible";
  }
  const settingsPromise=loadChatSettings(conversation.id).then(settings=>{
    if(activeConversation?.id!==conversation.id)return;
    const values={
      "chat-notifications-enabled":settings.notifications_enabled,
      "chat-sound-enabled":settings.sound_enabled,
      "chat-vibration-enabled":settings.vibration_enabled,
      "chat-preview-enabled":settings.show_message_preview
    };
    Object.entries(values).forEach(([id,value])=>{const control=document.getElementById(id);if(control)control.checked=value;});
  });
  if(!client||!navigator.onLine){
    queuedMessages().filter(m=>m.conversation_id===conversation.id).forEach(m=>addMessageToView({...m,pending:true},{autoScroll:false}));
    if(messageList.querySelector('.message-row'))revealChatAtLatest();
    else{
      messageList.innerHTML='<p class="inline-error">Нет сохранённой истории. Она станет доступна после подключения к интернету.</p>';
      messageList.style.visibility="visible";
    }
    await settingsPromise.catch(()=>{});
    return;
  }
  const {data,error}=await client.from("messages").select("id,client_message_id,conversation_id,sender_id,body,message_type,created_at,edited_at,reply_to_message_id,reply_to_body,reply_to_sender_id,reply_to_message_type")
    .eq("conversation_id",conversation.id).order("created_at",{ascending:false}).limit(50);
  if(error||client!==sb||currentUser?.id!==userId){
    if(!cachedMessages?.length)messageList.innerHTML='<p class="inline-error">Не удалось загрузить сообщения. Ранее сохранённая история, если она есть, остаётся доступной.</p>';
    if(messageList.querySelector(".message-row"))revealChatAtLatest();else messageList.style.visibility="visible";
    await settingsPromise.catch(()=>{});return;
  }
  const messages=(data||[]).reverse();
  hasMoreMessages=(data||[]).length===50;
  olderMessagesButton.hidden=!hasMoreMessages;
  const cachedMessageMap=new Map((cachedMessages||[]).filter(item=>item.id).map(item=>[item.id,item]));
  // Render text and cached attachment metadata as soon as the first query returns.
  // Attachment metadata and read receipts are hydrated in the background below.
  const initialMessages=messages.map(message=>({
    ...message,
    attachment:cachedMessageMap.get(message.id)?.attachment||null,
    receipt:cachedMessageMap.get(message.id)?.receipt||null
  }));
  initialMessages.forEach(message=>addMessageToView(message,{autoScroll:false}));
  queuedMessages().filter(m=>m.conversation_id===conversation.id).forEach(m=>addMessageToView({...m,pending:true},{autoScroll:false}));
  if(messageList.querySelector(".message-row"))revealChatAtLatest();
  else if(!messages.length){
    messageList.innerHTML='<p class="history-empty">Пока нет сообщений. Напиши первым.</p>';
    messageList.style.visibility="visible";
  }
  const missingAttachmentIds=messages.filter(message=>(message.message_type==="image"||message.message_type==="file")&&!cachedMessageMap.get(message.id)?.attachment?.storage_path).map(message=>message.id);
  const ownIds=messages.filter(m=>m.sender_id===userId).map(m=>m.id);
  const [attachmentsResult,receiptsResult]=await Promise.all([
    missingAttachmentIds.length?client.from("message_attachments").select("message_id,storage_path,file_name,mime_type,byte_size").in("message_id",missingAttachmentIds):Promise.resolve({data:[]}),
    ownIds.length?client.from("message_receipts").select("message_id,delivered_at,read_at").in("message_id",ownIds).eq("user_id",peer.id):Promise.resolve({data:[]})
  ]);
  if(client!==sb||currentUser?.id!==userId||activeConversation?.id!==conversation.id)return;
  const attachmentMap=new Map((attachmentsResult.data||[]).map(item=>[item.message_id,item]));
  const receiptMap=new Map((receiptsResult.data||[]).map(item=>[item.message_id,item]));
  const completeMessages=messages.map(message=>({...message,attachment:cachedMessageMap.get(message.id)?.attachment||attachmentMap.get(message.id)||null,receipt:receiptMap.get(message.id)||null}));
  await mergeAndWriteMessagesCache(conversation.id,completeMessages);
  completeMessages.forEach(message=>addMessageToView(message,{autoScroll:false}));
  queuedMessages().filter(m=>m.conversation_id===conversation.id).forEach(m=>addMessageToView({...m,pending:true},{autoScroll:false}));
  if(messageList.querySelector('.message-row'))revealChatAtLatest();
  else messageList.style.visibility="visible";
  await loadMessageReactions(completeMessages,client,conversation.id);
  const [readResult]=await Promise.all([
    client.rpc("mark_tmm_conversation_read",{p_conversation_id:conversation.id}),
    settingsPromise
  ]);
  if(readResult?.error)console.warn("TMM conversation read mark failed:",readResult.error.message);
  else {
    invalidateTmmUnreadCounts(userId);
    if(!(await applyChatListConversationRead(conversation.id)))await refreshChats();
  }
  if(messageChannel) await sb.removeChannel(messageChannel);
  messageChannel=sb.channel("tmm-chat-"+conversation.id)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:"conversation_id=eq."+conversation.id},async payload=>{
      const message=payload.new;
      if(message.message_type==="image"||message.message_type==="file"){
        let attachment=null;
        for(let attempt=0;attempt<4&&!attachment;attempt++){
          if(attempt) await new Promise(resolve=>window.setTimeout(resolve,180));
          const result=await sb.from("message_attachments")
            .select("message_id,storage_path,file_name,mime_type,byte_size")
            .eq("message_id",message.id).maybeSingle();
          attachment=result.data||null;
        }
        const completeMessage={...message,attachment};
        addMessageToView(completeMessage);
        cacheConversationMessage(completeMessage);
      }else{
        addMessageToView(message);
        cacheConversationMessage(message);
      }
      void applyChatListMessageUpdate(message);
    })
    .on("postgres_changes",{event:"UPDATE",schema:"public",table:"messages",filter:"conversation_id=eq."+conversation.id},payload=>{
      const updated=payload.new;
      applyMessageUpdate(updated);
      mergeAndWriteMessagesCache(conversation.id,[updated]);
      if(editTarget?.id===updated.id)editTarget={...editTarget,...updated};
      void applyChatListMessageUpdate(updated,true);
    })
    .on("postgres_changes",{event:"*",schema:"public",table:"message_reactions",filter:"conversation_id=eq."+conversation.id},payload=>{
      const reaction=payload.eventType==="DELETE"?payload.old:payload.new;
      if(!reaction?.message_id)return;
      const row=messageList.querySelector('[data-message-id="'+reaction.message_id+'"]');
      if(!row)return;
      const message=row._tmmMessage;
      const list=message.reactions||[];
      const index=list.findIndex(item=>item.user_id===reaction.user_id);
      if(payload.eventType==="DELETE"){if(index>=0)list.splice(index,1);}
      else if(index>=0)list[index]={...list[index],...reaction};
      else list.push(reaction);
      message.reactions=list;renderMessageReactions(row);cacheConversationMessage(message);
    })
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"message_receipts",filter:"conversation_id=eq."+conversation.id},payload=>{
      const receipt=payload.new;
      if(receipt.user_id!==currentUser?.id){
        const row=messageList.querySelector(`[data-message-id="${receipt.message_id}"]`);
        if(row){
          const meta=row.querySelector(".message-meta");
          if(meta)meta.textContent=timeLabel(row._tmmMessage?.created_at)+" · "+receiptLabel(receipt);
        }
      }
    })
    .on("postgres_changes",{event:"UPDATE",schema:"public",table:"message_receipts",filter:"conversation_id=eq."+conversation.id},payload=>{
      const receipt=payload.new;
      if(receipt.user_id!==currentUser?.id){
        const row=messageList.querySelector(`[data-message-id="${receipt.message_id}"]`);
        if(row){
          const meta=row.querySelector(".message-meta");
          if(meta)meta.textContent=timeLabel(row._tmmMessage?.created_at)+" · "+receiptLabel(receipt);
        }
      }
    })
    .on("postgres_changes",{event:"DELETE",schema:"public",table:"messages",filter:"conversation_id=eq."+conversation.id},payload=>{
      const deletedId=payload.old?.id;
      if(deletedId){
        removeCachedConversationMessage(conversation.id,deletedId);
        const deletedRow=messageList.querySelector(`[data-message-id="${deletedId}"]`);
        if(deletedRow){selectedMessages.delete(deletedRow);deletedRow.remove();renderMessageSelection();}
        loadedMessages.delete(deletedId);
      }
      refreshChats();
    })
    .on("broadcast",{event:"typing"},payload=>receiveTypingState(payload?.payload))
    .subscribe(status=>{
      if(status==="SUBSCRIBED"){
        typingChannelReady=true;
        sendTypingState(false);
      }else typingChannelReady=false;
    });
  if(!skipQueueRetry)await flushPendingMessages();
}
window.addEventListener("tmm-native-push-open",async event=>{
  const data=event.detail||{};
  const conversationId=data.conversationId;
  const recipientId=data.userId;
  if(!conversationId)return;
  if(recipientId&&currentUser?.id!==recipientId){
    for(let slot=0;slot<accountClients.length;slot++){
      const result=await accountClients[slot]?.auth.getSession();
      if(result?.data?.session?.user?.id===recipientId){
        await activateAccount(slot);
        break;
      }
    }
  }
  if(!sb||!currentUser||!navigator.onLine)return;
  const client=sb,user=currentUser;
  const {data:conversation,error}=await client.from("conversations")
    .select("id,participant_a,participant_b").eq("id",conversationId).maybeSingle();
  if(error||!conversation||client!==sb||currentUser?.id!==user.id)return;
  const peerId=conversation.participant_a===user.id?conversation.participant_b:conversation.participant_a;
  const {data:peer}=await client.from("profile_directory")
    .select("id,username,display_name,avatar_path,status,last_seen_at")
    .eq("id",peerId).maybeSingle();
  if(peer&&client===sb&&currentUser?.id===user.id)await openConversation(conversation,peer);
});
function leaveConversation() {
  const destination = lastSectionBeforeConversation || "chats";
  sendTypingState(false);
  typingChannelReady=false;
  clearTimeout(typingReceiveTimer);
  showPeerTyping(false);
  if (messageChannel && sb) {
    const channel = messageChannel;
    messageChannel = null;
    sb.removeChannel(channel);
  }
  activeConversation = null;
  activePeer = null;
  if(historySearchPanel){historySearchRequestId++;historySearchPanel.hidden=true;}
  showScreen(destination);
}
document.getElementById("back-to-chats")?.addEventListener("click",()=>{
  if(activeScreen==="conversation"&&conversationBackEntry&&window.history.state?.tmmBack){
    window.history.back();
  }else{
    conversationBackEntry=false;
    leaveConversation();
  }
});
document.getElementById("chat-settings")?.addEventListener("click",()=>{
  const panel=document.getElementById("chat-settings-panel");
  if(panel)panel.hidden=!panel.hidden;
});
document.getElementById("chat-wallpaper-select")?.addEventListener("change", event => {
  if (activeConversation?.id && currentUser?.id) applyTmmChatWallpaper(activeConversation.id, event.target.value, true);
});

const historySearchToggle=document.getElementById("chat-history-search-toggle");
const historySearchPanel=document.getElementById("chat-history-search-panel");
const historySearchForm=document.getElementById("chat-history-search-form");
const historySearchInput=document.getElementById("chat-history-search-input");
const historySearchStatus=document.getElementById("chat-history-search-status");
const historySearchResults=document.getElementById("chat-history-search-results");
const historySearchMore=document.getElementById("chat-history-search-more");
const HISTORY_SEARCH_PAGE_SIZE=20;
let historySearchOffset=0,historySearchTerm="",historySearchRequestId=0,historySearchBusy=false;

function historySearchIsCurrent(requestId,conversationId,userId,client){
  return requestId===historySearchRequestId&&activeConversation?.id===conversationId&&currentUser?.id===userId&&sb===client;
}
function renderHistorySearchResult(message){
  const button=document.createElement("button");
  button.type="button";
  button.className="chat-history-search-result";
  const heading=document.createElement("small");
  heading.textContent=(message.sender_id===currentUser?.id
    ?(currentProfile?.display_name||currentProfile?.username||"Вы")
    :(activePeer?.display_name||activePeer?.username||"Собеседник"))+" · "+timeLabel(message.created_at);
  const body=document.createElement("span");
  body.textContent=String(message.body||"").replace(/\s+/g," ").slice(0,180);
  button.append(heading,body);
  button.addEventListener("click",async()=>{
    const selectedId=message.id;
    historySearchRequestId++;
    historySearchPanel.hidden=true;
    await jumpToRepliedMessage(selectedId);
  });
  historySearchResults.append(button);
}
async function runHistorySearch({append=false}={}){
  if(!activeConversation||!currentUser||historySearchBusy)return;
  const term=String(historySearchInput?.value||"").replace(/\s+/g," ").trim().slice(0,120);
  if(term.length<2){
    historySearchRequestId++;
    historySearchOffset=0;
    historySearchTerm="";
    historySearchResults.replaceChildren();
    historySearchMore.hidden=true;
    historySearchStatus.textContent="Введи не менее двух символов.";
    return;
  }
  if(!append){
    historySearchRequestId++;
    historySearchOffset=0;
    historySearchTerm=term;
    historySearchResults.replaceChildren();
  }else if(term!==historySearchTerm){
    return;
  }
  const requestId=historySearchRequestId,conversationId=activeConversation.id,userId=currentUser.id,client=sb;
  historySearchBusy=true;
  historySearchMore.disabled=true;
  historySearchStatus.textContent=append?"Загружаем ещё…":"Ищем в переписке…";
  try{
    const [cachedMessages,historyComplete]=await Promise.all([
      readTmmCache("messages",messageCacheKey(conversationId)),
      readTmmCache("chatLists",historyCompleteKey(conversationId))
    ]);
    if(!historySearchIsCurrent(requestId,conversationId,userId,client))return;
    const localMatches=(cachedMessages||[])
      .filter(message=>typeof message.body==="string"&&message.body.toLocaleLowerCase().includes(term.toLocaleLowerCase()))
      .sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
    if(historyComplete||!navigator.onLine||!client){
      const page=localMatches.slice(historySearchOffset,historySearchOffset+HISTORY_SEARCH_PAGE_SIZE);
      page.forEach(renderHistorySearchResult);
      historySearchOffset+=page.length;
      historySearchMore.hidden=historySearchOffset>=localMatches.length;
      historySearchStatus.textContent=localMatches.length
        ?("Найдено в сохранённой истории: "+localMatches.length)
        :(historyComplete?"Совпадений не найдено.":"В сохранённой части истории совпадений нет.");
      if(!historyComplete&&!navigator.onLine){
        historySearchStatus.textContent+=" Для поиска по всей переписке подключись к интернету.";
      }
      return;
    }
    const pattern=window.TMMMessageUtils?.escapeLikeTerm(term);
    if(!pattern)throw new Error("Модуль поиска сообщений не загрузился. Перезапусти приложение.");
    const start=historySearchOffset,end=start+HISTORY_SEARCH_PAGE_SIZE;
    const {data,error}=await client.from("messages")
      .select("id,client_message_id,conversation_id,sender_id,body,message_type,created_at,edited_at,reply_to_message_id,reply_to_body,reply_to_sender_id,reply_to_message_type")
      .eq("conversation_id",conversationId)
      .not("body","is",null)
      .ilike("body","%"+pattern+"%")
      .order("created_at",{ascending:false})
      .order("id",{ascending:false})
      .range(start,end);
    if(!historySearchIsCurrent(requestId,conversationId,userId,client))return;
    if(error)throw error;
    const page=(data||[]).slice(0,HISTORY_SEARCH_PAGE_SIZE);
    page.forEach(renderHistorySearchResult);
    historySearchOffset+=page.length;
    historySearchMore.hidden=(data||[]).length<=HISTORY_SEARCH_PAGE_SIZE;
    historySearchStatus.textContent=historySearchOffset
      ?("Показано результатов: "+historySearchOffset)
      :"Совпадений не найдено.";
  }catch(error){
    if(historySearchIsCurrent(requestId,conversationId,userId,client)){
      historySearchStatus.textContent=error?.message||"Не удалось выполнить поиск.";
      historySearchMore.hidden=true;
    }
  }finally{
    historySearchBusy=false;
    historySearchMore.disabled=false;
  }
}
historySearchToggle?.addEventListener("click",()=>{
  const opening=historySearchPanel.hidden;
  const settingsPanel=document.getElementById("chat-settings-panel");
  if(settingsPanel)settingsPanel.hidden=true;
  historySearchPanel.hidden=!opening;
  if(opening){
    historySearchInput.value="";
    historySearchRequestId++;
    historySearchOffset=0;
    historySearchTerm="";
    historySearchResults.replaceChildren();
    historySearchMore.hidden=true;
    historySearchStatus.textContent="Введи не менее двух символов.";
    historySearchInput.focus();
  }else historySearchRequestId++;
});
historySearchForm?.addEventListener("submit",event=>{
  event.preventDefault();
  void runHistorySearch();
});
historySearchMore?.addEventListener("click",()=>void runHistorySearch({append:true}));
historySearchPanel?.querySelector("[data-history-search-close]")?.addEventListener("click",()=>{
  historySearchRequestId++;
  historySearchPanel.hidden=true;
});
[
  ["chat-notifications-enabled","notifications_enabled"],
  ["chat-sound-enabled","sound_enabled"],
  ["chat-vibration-enabled","vibration_enabled"],
  ["chat-preview-enabled","show_message_preview"]
].forEach(([id,field])=>document.getElementById(id)?.addEventListener("change",async event=>{
  if(field==="notifications_enabled"&&event.target.checked&&"Notification" in window&&Notification.permission==="default"){
    try{await Notification.requestPermission();}catch{}
  }
  await saveChatSetting(field,event.target.checked);
}));
document.getElementById("enable-notifications")?.addEventListener("click",async()=>{
  if(!("Notification" in window)){
    window.alert("Системные уведомления недоступны в этом режиме приложения. Для Android push нужно подключить Firebase Cloud Messaging.");
    return;
  }
  try{
    const permission=await Notification.requestPermission();
    window.alert(permission==="granted"?"Системные уведомления разрешены.":"Разрешение на уведомления не выдано.");
  }catch{
    window.alert("Не удалось запросить разрешение на уведомления.");
  }
});
const photoInput=document.getElementById("photo-input");
const cameraPhotoInput=document.getElementById("camera-photo-input");
const fileInput=document.getElementById("file-input");
const mediaPicker=document.getElementById("media-picker");
const mediaTray=document.getElementById("media-selection-tray");
const mediaItems=document.getElementById("media-selection-items");
const mediaTitle=document.getElementById("media-selection-title");
const mediaStatus=document.getElementById("media-selection-status");
const mediaSendButton=document.getElementById("media-send-button");
let selectedMediaFiles=[];
function openMediaPicker(){if(mediaPicker)mediaPicker.hidden=false;}
function closeMediaPicker(){if(mediaPicker)mediaPicker.hidden=true;}
document.getElementById("attach-photo")?.addEventListener("click",openMediaPicker);
mediaPicker?.addEventListener("click",event=>{
  if(event.target===mediaPicker){closeMediaPicker();return;}
  const action=event.target.closest("[data-media-action]")?.dataset.mediaAction;
  if(!action)return;
  closeMediaPicker();
  if(action==="gallery"){if(window.TMMNativeGallery?.isAvailable()){window.TMMNativeGallery.open(addSelectedFiles);}else if(window.Capacitor?.isNativePlatform?.()){window.alert("Встроенная галерея TMM не загрузилась. Перезапусти приложение и попробуй ещё раз.");}else{photoInput?.click();}}
  if(action==="camera")cameraPhotoInput?.click();
  if(action==="files")fileInput?.click();
});
function clearSelectedMedia(){
  selectedMediaFiles.forEach(item=>{if(item.previewUrl)URL.revokeObjectURL(item.previewUrl);});
  selectedMediaFiles=[];
  renderSelectedMedia();
}
document.getElementById("media-selection-clear")?.addEventListener("click",clearSelectedMedia);
function renderSelectedMedia(){
  if(!mediaTray||!mediaItems)return;
  mediaTray.hidden=selectedMediaFiles.length===0;
  mediaItems.replaceChildren();
  mediaTitle.textContent="Выбрано: "+selectedMediaFiles.length;
  mediaSendButton.disabled=!selectedMediaFiles.length||selectedMediaFiles.some(item=>item.status==="processing"||item.status==="uploading");
  selectedMediaFiles.forEach((item,index)=>{
    const card=document.createElement("div");card.className="media-preview-card";
    if(item.previewUrl){const image=document.createElement("img");image.src=item.previewUrl;image.alt=item.file.name;card.append(image);}
    else{const icon=document.createElement("div");icon.className="media-file-icon";icon.textContent="▤";card.append(icon);}
    const details=document.createElement("div");details.className="media-preview-details";
    const name=document.createElement("b");name.textContent=item.file.name||"Файл";
    const status=document.createElement("span");status.textContent=item.statusText||formatBytes(item.file.size);
    details.append(name,status);card.append(details);
    const remove=document.createElement("button");remove.type="button";remove.className="media-preview-remove";remove.textContent="×";remove.setAttribute("aria-label","Убрать вложение");
    remove.disabled=item.status==="processing"||item.status==="uploading";
    remove.addEventListener("click",()=>{if(item.previewUrl)URL.revokeObjectURL(item.previewUrl);selectedMediaFiles.splice(index,1);renderSelectedMedia();});
    card.append(remove);mediaItems.append(card);
  });
}
function formatBytes(bytes){
  if(!Number.isFinite(bytes))return "";
  return bytes<1024?bytes+" Б":bytes<1024*1024?(bytes/1024).toFixed(1)+" КБ":(bytes/1024/1024).toFixed(2)+" МБ";
}
function addSelectedFiles(files){
  const accepted=[...files].filter(file=>file.type.startsWith("image/")||file.type);
  accepted.forEach(file=>{
    const isImage=file.type.startsWith("image/");
    selectedMediaFiles.push({file,previewUrl:isImage?URL.createObjectURL(file):null,status:"ready",statusText:formatBytes(file.size)});
  });
  mediaStatus.textContent=accepted.length?"Проверь вложения и нажми «Отправить фото».":"Не удалось выбрать файлы.";
  renderSelectedMedia();
}
[photoInput,cameraPhotoInput,fileInput].forEach(input=>input?.addEventListener("change",()=>{
  if(input.files?.length)addSelectedFiles(input.files);
  input.value="";
}));
async function preparePhoto(file){
  const optimizer=window.TMMImageOptimizer;
  if(!optimizer?.optimize)throw new Error("TMM Image Optimizer не загрузился. Фотография не отправлена.");
  return optimizer.optimize(file);
}
async function uploadSelectedImage(item){
  const file=item.file;
  if(!activeConversation||!currentUser)throw new Error("Чат уже закрыт.");
  item.status="processing";item.statusText="Оптимизация…";renderSelectedMedia();
  const isImage=file.type.startsWith("image/");
  const result=isImage?await preparePhoto(file):{blob:file};
  const prepared=result.blob;
  item.status="uploading";item.statusText="Загрузка… "+formatBytes(prepared.size);renderSelectedMedia();
  const extension=prepared.type==="image/png"?"png":prepared.type==="image/webp"?"webp":prepared.type==="image/jpeg"?"jpg":"bin";
  const conversationId=activeConversation.id,userId=currentUser.id,client=sb;
  const path=conversationId+"/"+userId+"/"+crypto.randomUUID()+"."+extension;
  const reply=replyTarget?{reply_to_message_id:replyTarget.id,reply_to_body:replyTarget.message_type==="image"?"Фотография":(replyTarget.body||"Сообщение"),reply_to_sender_id:replyTarget.sender_id,reply_to_message_type:replyTarget.message_type}:{};
  const pending={client_message_id:crypto.randomUUID(),conversation_id:conversationId,sender_id:userId,body:null,message_type:isImage?"image":"file",created_at:new Date().toISOString(),...reply};
  // Upload the binary and create its message row concurrently to remove one network round-trip from the critical path.
  const [uploadResult,messageResult]=await Promise.all([
    client.storage.from("chat-attachments").upload(path,prepared,{contentType:prepared.type||"image/jpeg",upsert:false}),
    client.from("messages").insert(pending).select().single()
  ]);
  if(uploadResult.error)throw uploadResult.error;
  const message=messageResult.data;
  if(messageResult.error){await client.storage.from("chat-attachments").remove([path]);throw messageResult.error;}
  const {data:attachment,error:attachmentError}=await client.from("message_attachments").insert({message_id:message.id,conversation_id:conversationId,uploader_id:userId,storage_path:path,file_name:file.name||("photo."+extension),mime_type:prepared.type||file.type,byte_size:prepared.size||file.size}).select().single();
  if(attachmentError){await client.from("messages").delete().eq("id",message.id);await client.storage.from("chat-attachments").remove([path]);throw attachmentError;}
  const cacheKey=attachmentCacheKey(userId,message.id);
  attachmentBlobCache.set(cacheKey,prepared);
  if(activeConversation?.id===conversationId&&currentUser?.id===userId)addMessageToView({...message,attachment});
  // Persist the cache in the background; never make the sender wait for local disk I/O.
  void writeTmmCache("attachments",cacheKey,prepared).catch(error=>console.warn("TMM attachment cache write failed:",error?.message||error));
  return {original:file.size,optimized:prepared.size};
}
mediaSendButton?.addEventListener("click",async()=>{
  if(!activeConversation||!currentUser||!selectedMediaFiles.length)return;
  const button=document.getElementById("attach-photo");
  button.disabled=true;mediaSendButton.disabled=true;
  let completed=0,failed=0,totalSaved=0;
  const batch=[...selectedMediaFiles];
  for(const item of batch){
    try{const result=await uploadSelectedImage(item);completed++;totalSaved+=Math.max(0,result.original-result.optimized);item.status="done";item.statusText="Отправлено · "+formatBytes(result.optimized);}
    catch(error){failed++;item.status="error";item.statusText=error?.message||"Ошибка отправки";}
    renderSelectedMedia();
  }
  mediaStatus.textContent=failed?("Отправлено: "+completed+" · Ошибок: "+failed):("Отправлено: "+completed+" · Сэкономлено "+formatBytes(totalSaved));
  if(!failed){clearSelectedMedia();clearReplyTarget();}
  else{mediaSendButton.disabled=false;mediaSendButton.textContent="Повторить отправку";}
  button.disabled=false;
});
messageForm?.addEventListener("submit",async event=>{
  event.preventDefault();
  if(!activeConversation||!currentUser)return;
  const body=messageInput.value.trim();
  if(!body)return;
  sendTypingState(false);
  if(editTarget){
    const target=editTarget;
    const sendButton=document.getElementById("send-message");
    sendButton.disabled=true;
    const {data,error}=await sb.from("messages")
      .update({body,edited_at:new Date().toISOString()})
      .eq("id",target.id).eq("sender_id",currentUser.id)
      .select("id,client_message_id,conversation_id,sender_id,body,message_type,created_at,edited_at,reply_to_message_id,reply_to_body,reply_to_sender_id,reply_to_message_type")
      .single();
    sendButton.disabled=false;
    if(error){
      window.alert("Не удалось изменить сообщение. Проверь соединение и попробуй ещё раз.");
      return;
    }
    applyMessageUpdate(data);
    clearEditTarget(true);
    refreshChats();
    return;
  }
  const reply=replyTarget?{reply_to_message_id:replyTarget.id,reply_to_body:replyTarget.message_type==="image"?"Фотография":(replyTarget.body||"Сообщение"),reply_to_sender_id:replyTarget.sender_id,reply_to_message_type:replyTarget.message_type}:{};
  const pending={client_message_id:crypto.randomUUID(),conversation_id:activeConversation.id,sender_id:currentUser.id,body,message_type:"text",created_at:new Date().toISOString(),...reply};
  messageInput.value="";
  clearReplyTarget();
  if(!navigator.onLine){
    const queue=queuedMessages();queue.push(pending);saveQueuedMessages(queue);
    addMessageToView({...pending,pending:true});return;
  }
  addMessageToView({...pending,pending:true});
  const {data,error}=await sb.from("messages").upsert(pending,{onConflict:"sender_id,client_message_id"}).select().single();
  if(error){
    const queue=queuedMessages();queue.push(pending);saveQueuedMessages(queue);
    const row=messageList.querySelector(`[data-message-id="${pending.client_message_id}"] .message-meta`);
    if(row)row.textContent="Не отправлено · повторим при соединении";
  }else{
    const row=messageList.querySelector(`[data-message-id="${pending.client_message_id}"]`);
    if(row){row.dataset.messageId=data.id;row._tmmMessage=data;row.querySelector(".message-meta").textContent=timeLabel(data.created_at)+(data.edited_at?" · изменено":"");}
    loadedMessages.set(data.id,true);
    void applyChatListMessageUpdate(data);
  }
  if(error)refreshChats();
});
async function flushPendingMessages(){
  if(!sb||!currentUser||!navigator.onLine)return;
  const client=sb,userId=currentUser.id,queue=queuedMessages();
  if(!queue.length)return;
  const groups=new Map();
  queue.forEach(item=>{
    const key=item.conversation_id||"";
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(item);
  });
  const remaining=[];
  for(const group of groups.values()){
    for(let offset=0;offset<group.length;offset+=50){
      const batch=group.slice(offset,offset+50);
      if(client!==sb||currentUser?.id!==userId)return;
      const {error}=await client.from("messages").upsert(batch,{onConflict:"sender_id,client_message_id"});
      if(client!==sb||currentUser?.id!==userId)return;
      if(error)remaining.push(...batch);
    }
  }
  if(client!==sb||currentUser?.id!==userId)return;
  saveQueuedMessages(remaining);
  if(activeConversation)await openConversation(activeConversation,activePeer,true);
  refreshChats();
}
window.addEventListener("online",flushPendingMessages);
document.getElementById("chat-search")?.addEventListener("input",()=>{
  const term=document.getElementById("chat-search").value.trim().toLowerCase();
  chatList.querySelectorAll(".chat-row").forEach(row=>row.hidden=!row.textContent.toLowerCase().includes(term));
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
document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="hidden"){stopVoiceRecording();presencePaused=true;releasePresence();}
  else{presencePaused=false;refreshAppDataAfterResume();}
});
window.addEventListener("pagehide",()=>{stopVoiceRecording();presencePaused=true;releasePresence();});
window.addEventListener("offline",()=>{presencePaused=true;releasePresence();});
window.addEventListener("online",()=>{presencePaused=false;updatePresence();});
window.addEventListener("pageshow",()=>{if(document.visibilityState==="visible"){presencePaused=false;refreshAppDataAfterResume();}});
// Capacitor WebView visibility events are not reliable on every Android device.
// Native MainActivity dispatches these events from Android Activity lifecycle callbacks.
window.addEventListener("tmm-native-background",()=>{
  presencePaused=true;
  releasePresence();
});
window.addEventListener("tmm-native-foreground",()=>{
  if(document.visibilityState==="visible"){
    presencePaused=false;
    refreshAppDataAfterResume();
  }
});
updateConnection();
window.setInterval(updatePresence, 75000);

async function activateAccount(slot){
  closeTacticalMap();
  cancelVoiceDraft();
  if(slot<0||slot>=ACCOUNT_LIMIT||!accountClients[slot])return;
  if(slot===activeSlot)return;
  presencePaused=true;
  if(currentUser){const released=await releasePresence(currentUser,sb);if(!released){presencePaused=false;accountOverlay.hidden=false;window.alert("Не удалось подтвердить выход с текущего аккаунта. Проверь интернет и попробуй ещё раз.");return;}}
  if(inboxChannel&&sb)await sb.removeChannel(inboxChannel);
  inboxChannel=null;
  if(messageChannel&&sb)await sb.removeChannel(messageChannel);
  messageChannel=null;activeConversation=null;activePeer=null;loadedMessages=new Map();
  sb=accountClients[slot];activeSlot=slot;pendingSlot=slot;
  try{localStorage.setItem(ACTIVE_ACCOUNT_KEY,String(slot))}catch{}
  const {data,error}=await sb.auth.getSession();
  if(error||!data.session?.user){
    currentUser=null;currentProfile=null;presencePaused=false;
    setAuthMode("login");showAuthScreen();return;
  }
  presencePaused=false;
  await enterApp(data.session.user);renderAccountManager();
}
async function restoreSession(){
  try{
    if(!accountClients[0]){showAuthScreen();return;}
    const sessions=await Promise.all(accountClients.map(client=>client.auth.getSession()));
    const available=sessions.map((result,slot)=>result.data.session?.user?slot:-1).filter(slot=>slot>=0);
    if(!available.length){pendingSlot=0;sb=accountClients[0];showAuthScreen();return;}
    const preferred=Number(localStorage.getItem(ACTIVE_ACCOUNT_KEY));
    const slot=available.includes(preferred)?preferred:available[0];
    sb=accountClients[slot];activeSlot=slot;pendingSlot=slot;
    await enterApp(sessions[slot].data.session.user);
  }catch(error){
    console.warn("TMM session restore failed:",error);
    pendingSlot=0;sb=accountClients[0];showAuthScreen();
  }
}
restoreSession();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").then(registration=>{
      registration.update().catch(()=>{});
    }).catch(() => {});
  });
}

/* Multi-account switcher */
const accountStyle=document.createElement("style");
accountStyle.textContent=[
".profile-card{cursor:pointer;touch-action:pan-y}",
".account-overlay{position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.68);display:flex;align-items:flex-end;justify-content:center;padding:16px}",
".account-overlay[hidden]{display:none}",
".account-sheet{width:min(100%,480px);max-height:78vh;overflow:auto;background:var(--panel);border:1px solid var(--line);border-radius:22px;padding:20px;color:var(--text);box-shadow:0 18px 60px #0009}",
".account-sheet-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}",
".account-sheet-head h2{font-size:19px;margin:0}",
".account-close{border:1px solid var(--line);background:var(--panel-2);color:var(--accent);border-radius:12px;width:36px;height:36px;font-size:22px}",
".account-option{width:100%;display:flex;align-items:center;gap:12px;padding:12px;margin:7px 0;border:1px solid var(--line);border-radius:15px;background:var(--panel-2);color:var(--text);text-align:left}",
".account-option.active{border-color:var(--accent);background:var(--panel-2);box-shadow:0 0 0 1px var(--accent)}",
".account-option .avatar{width:44px;height:44px;flex:0 0 44px;border-radius:14px;background:linear-gradient(145deg,var(--accent),var(--accent-strong))}",
".account-option-info{flex:1;min-width:0}.account-option-info b,.account-option-info small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.account-option-info small{color:var(--muted);margin-top:3px}",
".account-check{color:var(--accent);font-size:20px}",
".account-add{width:100%;padding:14px;border:1px dashed var(--accent);border-radius:15px;background:var(--panel-2);color:var(--accent);font-weight:700;margin-top:10px}",
".account-hint{font-size:12px;color:var(--muted);text-align:center;margin:12px 0 0}",
"#cancel-add-account{display:block;width:100%;margin:12px 0 0;padding:12px;border:1px solid var(--line);border-radius:13px;background:var(--panel-2);color:var(--text)}",
"#cancel-add-account[hidden],[data-auth-mode][hidden]{display:none!important}"
].join("");
document.head.append(accountStyle);
const accountOverlay=document.createElement("div");accountOverlay.className="account-overlay";accountOverlay.hidden=true;
accountOverlay.innerHTML='<section class="account-sheet" role="dialog" aria-modal="true" aria-labelledby="account-sheet-title"><div class="account-sheet-head"><h2 id="account-sheet-title">Аккаунты</h2><button class="account-close" type="button" aria-label="Закрыть">×</button></div><div id="account-options"></div><button class="account-add" id="add-account-button" type="button">＋ Добавить аккаунт</button><p class="account-hint">До трёх аккаунтов на одном устройстве</p></section>';
document.body.append(accountOverlay);
const accountOptions=document.getElementById("account-options");
function renderAccountManager(){
  if(!accountOptions)return;const records=readAccountRecords();
  const entries=Object.entries(records).filter(([slot])=>Number(slot)>=0&&Number(slot)<ACCOUNT_LIMIT).sort((a,b)=>Number(a[0])-Number(b[0]));
  accountOptions.innerHTML="";
  entries.forEach(([slot,record])=>{
    const button=document.createElement("button");button.type="button";button.className="account-option"+(Number(slot)===activeSlot?" active":"");
    const avatar=document.createElement("span");avatar.className="avatar";setAvatarElement(avatar,{display_name:record.displayName,username:record.username,avatar_path:record.avatarPath});
    const info=document.createElement("span");info.className="account-option-info";
    const display=document.createElement("b");display.textContent=record.displayName||record.username||"Аккаунт";
    const username=document.createElement("small");username.textContent="@"+(record.username||"username");
    info.append(display,username);button.append(avatar,info);
    if(Number(slot)===activeSlot){const check=document.createElement("span");check.className="account-check";check.textContent="✓";button.append(check)}
    button.addEventListener("click",async()=>{accountOverlay.hidden=true;if(Number(slot)!==activeSlot)await activateAccount(Number(slot))});
    accountOptions.append(button);
  });
  const addButton=document.getElementById("add-account-button");addButton.hidden=entries.length>=ACCOUNT_LIMIT;
  addButton.onclick=()=>beginAddAccount(entries.map(([slot])=>Number(slot)));
}
function openAccountManager(){renderAccountManager();accountOverlay.hidden=false;pushBackEntry()}
function beginAddAccount(usedSlots){
  const slot=[0,1,2].find(index=>!usedSlots.includes(index));if(slot===undefined)return;
  accountOverlay.hidden=true;pendingSlot=slot;addingAccount=true;setAuthMode("login");
  document.querySelectorAll("[data-auth-mode]").forEach(tab=>{
    tab.hidden=false;
    tab.disabled=false;
    tab.style.display="block";
    tab.style.visibility="visible";
    tab.style.opacity="1";
    tab.style.pointerEvents="auto";
    if(tab.dataset.authMode==="register")tab.textContent="Зарегистрироваться";
  });
  authSubtitle.textContent="Войди в существующий аккаунт или создай новый. Текущий аккаунт останется сохранён.";
  document.getElementById("cancel-add-account").hidden=false;
  formMessage.textContent="Добавляем аккаунт "+(usedSlots.length+1)+" из "+ACCOUNT_LIMIT+". Введи его username и пароль.";
  showAuthScreen();
}
const cancelAddButton=document.createElement("button");cancelAddButton.type="button";cancelAddButton.id="cancel-add-account";cancelAddButton.textContent="Отмена";cancelAddButton.hidden=true;
authForm.insertAdjacentElement("afterend",cancelAddButton);
cancelAddButton.addEventListener("click",()=>{
  addingAccount=false;pendingSlot=activeSlot;cancelAddButton.hidden=true;document.querySelectorAll("[data-auth-mode]").forEach(tab=>tab.hidden=false);
  if(currentUser)showScreen("profile");else showAuthScreen();setAuthMode("login");
});
const profileCard=document.querySelector(".profile-card");
profileCard?.addEventListener("click",openAccountManager);
const profileNavItem=document.querySelector('.nav-item[data-go="profile"]');
let profileHoldTimer=null,profileHoldTriggered=false;
profileNavItem?.addEventListener("pointerdown",event=>{
  if(event.pointerType==="mouse"&&event.button!==0)return;
  profileHoldTriggered=false;
  profileHoldTimer=window.setTimeout(()=>{profileHoldTriggered=true;openAccountManager();},550);
});
["pointerup","pointerleave","pointercancel"].forEach(name=>profileNavItem?.addEventListener(name,()=>window.clearTimeout(profileHoldTimer)));
profileNavItem?.addEventListener("click",event=>{
  if(profileHoldTriggered){event.preventDefault();event.stopImmediatePropagation();profileHoldTriggered=false;}
},true);
profileNavItem?.addEventListener("contextmenu",event=>event.preventDefault());
accountOverlay.addEventListener("click",event=>{if(event.target===accountOverlay)accountOverlay.hidden=true});
accountOverlay.querySelector(".account-close").addEventListener("click",()=>accountOverlay.hidden=true);
document.addEventListener("keydown",event=>{
  if(event.key!=="Escape")return;
  if(forwardMessageModal&&!forwardMessageModal.hidden)closeForwardMessageModal();
  else if(historySearchPanel&&!historySearchPanel.hidden){historySearchRequestId++;historySearchPanel.hidden=true;}
  else accountOverlay.hidden=true;
});

function handleTmmBackNavigation(){
  if(window.TMMNativeGallery?.handleNativeBack?.())return true;
  if(!imageViewer.hidden){
    if(window.history.state?.tmmBack)window.history.back();
    else closeImageViewer();
    return true;
  }
  if(forwardMessageModal&&!forwardMessageModal.hidden){
    closeForwardMessageModal();
    return true;
  }
  if(historySearchPanel&&!historySearchPanel.hidden){
    historySearchRequestId++;
    historySearchPanel.hidden=true;
    return true;
  }
  if(selectionBackEntry){
    if(window.history.state?.tmmBack)window.history.back();
    else{selectionBackEntry=false;clearMessageSelection();}
    return true;
  }
  if(!accountOverlay.hidden){
    if(window.history.state?.tmmBack)window.history.back();
    else accountOverlay.hidden=true;
    return true;
  }
  if(addingAccount&&document.getElementById("cancel-add-account")&&!document.getElementById("cancel-add-account").hidden){
    document.getElementById("cancel-add-account").click();
    return true;
  }
  if(personProfileModal&&!personProfileModal.hidden){
    closePersonProfile();
    return true;
  }
  if(tacticalMapOverlay&&!tacticalMapOverlay.hidden){closeTacticalMap();return true;}
  if(activeScreen==="conversation"){
    if(conversationBackEntry&&window.history.state?.tmmBack){
      conversationBackEntry=false;
      window.history.back();
    }else{
      conversationBackEntry=false;
      leaveConversation();
    }
    return true;
  }
  if(currentUser&&activeScreen!=="chats"){
    showScreen("chats");
    return true;
  }
  return false;
}
window.__tmmHandleNativeBack=handleTmmBackNavigation;
window.addEventListener("popstate",handleTmmBackNavigation);
window.addEventListener("tmm-native-back",handleTmmBackNavigation);
