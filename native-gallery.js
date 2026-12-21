(function(){
 const plugin=()=>window.TMMNativeGalleryPlugin||window.Capacitor?.Plugins?.TMMGallery;
 const s={overlay:null,grid:null,status:null,done:null,selected:new Map(),offset:0,hasMore:true,loading:false,onSelect:null,touchY:0,gridGesture:false};
 function isAvailable(){return !!plugin()&&!!window.Capacitor?.isNativePlatform?.()}
 function setExpanded(value){s.overlay?.classList.toggle("expanded",!!value)}
 function toggleExpanded(){setExpanded(!s.overlay?.classList.contains("expanded"))}
 function build(){
  if(s.overlay)return;
  const o=document.createElement("div");o.className="tmm-gallery-overlay";o.hidden=true;
  o.innerHTML='<section class="tmm-gallery-sheet" role="dialog" aria-modal="true" aria-label="Галерея TMM"><div class="tmm-gallery-grabber" data-gallery-grabber aria-label="Развернуть галерею"></div><header class="tmm-gallery-header"><button type="button" data-gallery-close aria-label="Назад">‹</button><div><b>Галерея</b><small data-gallery-count>Выбрано: 0</small></div><button type="button" data-gallery-reload aria-label="Обновить">↻</button></header><div class="tmm-gallery-grid" data-gallery-grid></div><p class="tmm-gallery-status" data-gallery-status>Загружаем фотографии…</p><footer class="tmm-gallery-footer"><span data-gallery-footer-count>Ничего не выбрано</span><button type="button" data-gallery-done disabled>Добавить</button></footer></section>';
  document.body.append(o);s.grid=o.querySelector("[data-gallery-grid]");s.status=o.querySelector("[data-gallery-status]");s.done=o.querySelector("[data-gallery-done]");
  o.addEventListener("click",async e=>{
   if(e.target===o||e.target.closest("[data-gallery-close]")){close();return}
   if(e.target.closest("[data-gallery-grabber]")){toggleExpanded();return}
   if(e.target.closest("[data-gallery-reload]")){s.grid.replaceChildren();s.offset=0;s.hasMore=true;s.selected.clear();count();await load();return}
   if(e.target.closest("[data-gallery-done]")){await finish();return}
   const tile=e.target.closest("[data-gallery-item]");if(tile)toggle(tile.dataset.galleryItem,tile)
  });
  const grabber=o.querySelector("[data-gallery-grabber]");let startY=0;
  grabber.addEventListener("touchstart",e=>{startY=e.touches[0].clientY},{passive:true});
  grabber.addEventListener("touchend",e=>{const delta=e.changedTouches[0].clientY-startY;if(Math.abs(delta)>24)setExpanded(delta<0)},{passive:true});
  s.grid.addEventListener("touchstart",e=>{s.touchY=e.touches[0].clientY;s.gridGesture=s.grid.scrollTop<=0},{passive:true});
  s.grid.addEventListener("touchmove",e=>{
   if(!s.gridGesture||s.grid.scrollTop>0)return;
   const delta=e.touches[0].clientY-s.touchY;
   if(delta< -24){setExpanded(true);s.gridGesture=false}
   else if(delta>32&&s.overlay.classList.contains("expanded")){setExpanded(false);s.gridGesture=false}
  },{passive:true});
  s.grid.addEventListener("touchend",()=>{s.gridGesture=false},{passive:true});
  s.grid.addEventListener("scroll",()=>{if(s.hasMore&&!s.loading&&s.grid.scrollTop+s.grid.clientHeight>=s.grid.scrollHeight-500)load()},{passive:true});
 }
 function count(){const n=s.selected.size;s.overlay.querySelector("[data-gallery-count]").textContent="Выбрано: "+n;s.overlay.querySelector("[data-gallery-footer-count]").textContent=n?"Выбрано фотографий: "+n:"Ничего не выбрано";s.done.disabled=!n}
 function toggle(id,t){
  if(s.selected.has(id)){s.selected.delete(id);t.classList.remove("selected");t.querySelector(".tmm-gallery-check")?.remove()}
  else{s.selected.set(id,{id:Number(id),name:t.dataset.name||"Фото"});t.classList.add("selected");const c=document.createElement("span");c.className="tmm-gallery-check";c.textContent="✓";t.append(c)}
  count()
 }
 async function load(){
  if(s.loading||!s.hasMore)return;s.loading=true;s.status.textContent="Загружаем фотографии…";
  try{
   const r=await plugin().listImages({offset:s.offset,limit:18}),items=r.items||[];
   if(!items.length&&s.offset===0)s.status.textContent="В галерее пока нет фотографий.";
   items.forEach(x=>{const t=document.createElement("button");t.type="button";t.className="tmm-gallery-tile";t.dataset.galleryItem=String(x.id);t.dataset.name=x.name||"Фото";
    if(x.thumbnail){const im=document.createElement("img");im.src=x.thumbnail;im.alt=x.name||"Фото";im.loading="lazy";t.append(im)}
    else{t.classList.add("no-thumb");t.textContent="Фото"}
    if(s.selected.has(String(x.id))){t.classList.add("selected");const c=document.createElement("span");c.className="tmm-gallery-check";c.textContent="✓";t.append(c)}
    s.grid.append(t)
   });
   s.offset=r.nextOffset??s.offset+items.length;s.hasMore=!!r.hasMore;s.status.textContent=s.hasMore?"Прокрути вниз, чтобы загрузить ещё.":items.length?"Все фотографии загружены.":""
  }catch(e){s.status.textContent=e?.message||"Не удалось открыть галерею. Проверь разрешение на фотографии."}
  finally{s.loading=false}
 }
 async function finish(){
  if(!s.selected.size)return;s.done.disabled=true;s.status.textContent="Подготавливаем фотографии…";
  try{
   const files=[];
   for(const x of s.selected.values()){
    const r=await plugin().readImage({id:x.id}),b=atob(r.base64),bytes=new Uint8Array(b.length);
    for(let i=0;i<b.length;i++)bytes[i]=b.charCodeAt(i);
    const mime=r.mimeType||"image/jpeg",name=(x.name||"photo").replace(/[\\/:*?"<>|]/g,"_");
    files.push(new File([new Blob([bytes],{type:mime})],name,{type:mime,lastModified:Date.now()}))
   }
   const cb=s.onSelect;close();cb?.(files)
  }catch(e){s.status.textContent=e?.message||"Не удалось прочитать фотографии.";s.done.disabled=false}
 }
 function close(){if(s.overlay)s.overlay.hidden=true;setExpanded(false);s.selected.clear();s.grid?.replaceChildren();s.offset=0;s.hasMore=true;s.onSelect=null;count()}
 async function open(cb){build();s.onSelect=cb;s.selected.clear();s.offset=0;s.hasMore=true;s.grid.replaceChildren();setExpanded(false);s.overlay.hidden=false;count();await load()}
 function handleNativeBack(){if(s.overlay&&!s.overlay.hidden){close();return true}return false}
 window.TMMNativeGallery={isAvailable,open,close,handleNativeBack};window.__tmmHandleNativeBack=handleNativeBack
})();