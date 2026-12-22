(function installTMMTacticalMap(root) {
  "use strict";
  const TILE_SIZE=256,DEFAULT_TILE_URL="https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  class TMMTacticalMap {
    constructor(canvas,options={}) {
      if(!canvas)throw new Error("Canvas карты не найден.");
      this.canvas=canvas;this.context=canvas.getContext("2d");
      if(!this.context)throw new Error("Canvas 2D недоступен.");
      this.tileUrl=options.tileUrl||DEFAULT_TILE_URL;
      this.onMapClick=typeof options.onMapClick==="function"?options.onMapClick:()=>{};
      this.center={lat:Number.isFinite(Number(options.center?.lat))?Number(options.center.lat):20,lon:Number.isFinite(Number(options.center?.lon))?Number(options.center.lon):0};
      this.zoom=Math.max(2,Math.min(18,Math.round(Number(options.zoom)||2)));
      this.markers=[];this.routes=[];this.tiles=new Map();this.destroyed=false;this.drag=null;
      this.width=0;this.height=0;this.dpr=1;
      this._pointerDown=this.handlePointerDown.bind(this);this._pointerMove=this.handlePointerMove.bind(this);
      this._pointerUp=this.handlePointerUp.bind(this);this._wheel=this.handleWheel.bind(this);
      canvas.addEventListener("pointerdown",this._pointerDown);canvas.addEventListener("pointermove",this._pointerMove);
      canvas.addEventListener("pointerup",this._pointerUp);canvas.addEventListener("pointercancel",this._pointerUp);
      canvas.addEventListener("wheel",this._wheel,{passive:false});
      this.resizeObserver=typeof ResizeObserver!=="undefined"?new ResizeObserver(()=>this.render()):null;
      this.resizeObserver?.observe(canvas);this._windowResize=()=>this.render();root.addEventListener("resize",this._windowResize);
      this.render();
    }
    get centerWorld(){return root.TMMMapUtils.latLonToWorld(this.center.lat,this.center.lon,this.zoom);}
    setView(lat,lon,zoom=this.zoom){
      if(!root.TMMMapUtils.validPoint({lat,lon}))return;
      this.center={lat:Number(lat),lon:Number(lon)};this.zoom=Math.max(2,Math.min(18,Math.round(Number(zoom)||this.zoom)));this.render();
    }
    zoomBy(delta){const next=Math.max(2,Math.min(18,this.zoom+Math.sign(delta)));if(next!==this.zoom){this.zoom=next;this.render();}}
    setMarkers(markers){this.markers=Array.isArray(markers)?markers.filter(item=>root.TMMMapUtils.validPoint(item)):[];this.render();}
    setRoutes(routes){this.routes=Array.isArray(routes)?routes.filter(route=>Array.isArray(route.points)&&route.points.length>1):[];this.render();}
    getTile(x,y,z){
      const count=Math.pow(2,z),tileX=((x%count)+count)%count;if(y<0||y>=count)return null;
      const key=z+"/"+tileX+"/"+y;let entry=this.tiles.get(key);
      if(entry){this.tiles.delete(key);this.tiles.set(key,entry);return entry;}
      const image=new Image();image.referrerPolicy="no-referrer";image.decoding="async";
      entry={image,loaded:false,failed:false};
      image.onload=()=>{entry.loaded=true;this.render();};image.onerror=()=>{entry.failed=true;this.render();};
      this.tiles.set(key,entry);
      image.src=this.tileUrl.replace("{z}",String(z)).replace("{x}",String(tileX)).replace("{y}",String(y));
      while(this.tiles.size>96)this.tiles.delete(this.tiles.keys().next().value);
      return entry;
    }
    render(){
      if(this.destroyed)return;
      const rect=this.canvas.getBoundingClientRect();if(rect.width<2||rect.height<2)return;
      this.dpr=Math.min(2,Math.max(1,root.devicePixelRatio||1));this.width=rect.width;this.height=rect.height;
      const w=Math.round(this.width*this.dpr),h=Math.round(this.height*this.dpr);
      if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
      const ctx=this.context;ctx.setTransform(this.dpr,0,0,this.dpr,0,0);ctx.fillStyle="#182019";ctx.fillRect(0,0,this.width,this.height);
      const center=this.centerWorld,left=center.x-this.width/2,top=center.y-this.height/2;
      const minX=Math.floor(left/TILE_SIZE),maxX=Math.floor((left+this.width)/TILE_SIZE);
      const minY=Math.floor(top/TILE_SIZE),maxY=Math.floor((top+this.height)/TILE_SIZE);
      for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
        const tile=this.getTile(x,y,this.zoom);
        if(tile?.loaded)ctx.drawImage(tile.image,x*TILE_SIZE-left,y*TILE_SIZE-top,TILE_SIZE,TILE_SIZE);
      }
      this.drawRoutes(ctx,left,top);this.drawMarkers(ctx,left,top);
    }
    drawRoutes(ctx,left,top){
      for(const route of this.routes){
        if(!route.points?.length)continue;ctx.beginPath();
        route.points.forEach((point,index)=>{const world=root.TMMMapUtils.latLonToWorld(point.lat,point.lon,this.zoom);const x=world.x-left,y=world.y-top;if(index===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});
        ctx.strokeStyle=route.draft?"#f2d17c":"#e4b85e";ctx.lineWidth=route.draft?4:3;ctx.lineCap="round";ctx.lineJoin="round";
        ctx.setLineDash(route.draft?[7,5]:[]);ctx.stroke();ctx.setLineDash([]);
      }
    }
    drawMarkers(ctx,left,top){
      for(const marker of this.markers){
        const world=root.TMMMapUtils.latLonToWorld(marker.lat,marker.lon,this.zoom),x=world.x-left,y=world.y-top;
        if(x<-80||y<-80||x>this.width+80||y>this.height+80)continue;
        ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.fillStyle=marker.kind==="location"?"#83c77c":"#e4b85e";
        ctx.fill();ctx.lineWidth=2;ctx.strokeStyle="#172019";ctx.stroke();
        const label=String(marker.label||"Метка").slice(0,24);
        if(label){ctx.font="600 11px system-ui";ctx.textAlign="left";ctx.textBaseline="middle";
          const width=Math.min(160,ctx.measureText(label).width+12);ctx.fillStyle="rgba(13,19,14,.86)";
          ctx.fillRect(x+11,y-9,width,18);ctx.fillStyle="#f1f3eb";ctx.fillText(label,x+17,y,width-8);}
      }
    }
    screenToPoint(x,y){const center=this.centerWorld;return root.TMMMapUtils.worldToLatLon(center.x-this.width/2+x,center.y-this.height/2+y,this.zoom);}
    handlePointerDown(event){
      if(event.button!==undefined&&event.button!==0)return;
      this.drag={id:event.pointerId,startX:event.clientX,startY:event.clientY,center:this.centerWorld,moved:false};
      this.canvas.setPointerCapture?.(event.pointerId);
    }
    handlePointerMove(event){
      if(!this.drag||event.pointerId!==this.drag.id)return;
      const dx=event.clientX-this.drag.startX,dy=event.clientY-this.drag.startY;
      if(Math.abs(dx)+Math.abs(dy)>5)this.drag.moved=true;if(!this.drag.moved)return;
      this.center=root.TMMMapUtils.worldToLatLon(this.drag.center.x-dx,this.drag.center.y-dy,this.zoom);this.render();
    }
    handlePointerUp(event){
      if(!this.drag||event.pointerId!==this.drag.id)return;const drag=this.drag;this.drag=null;
      if(!drag.moved){const rect=this.canvas.getBoundingClientRect();this.onMapClick(this.screenToPoint(event.clientX-rect.left,event.clientY-rect.top));}
    }
    handleWheel(event){event.preventDefault();this.zoomBy(event.deltaY<0?1:-1);}
    destroy(){
      if(this.destroyed)return;this.destroyed=true;this.resizeObserver?.disconnect();root.removeEventListener("resize",this._windowResize);
      this.canvas.removeEventListener("pointerdown",this._pointerDown);this.canvas.removeEventListener("pointermove",this._pointerMove);
      this.canvas.removeEventListener("pointerup",this._pointerUp);this.canvas.removeEventListener("pointercancel",this._pointerUp);
      this.canvas.removeEventListener("wheel",this._wheel);this.tiles.clear();
    }
  }
  root.TMMTacticalMap=TMMTacticalMap;
})(typeof window!=="undefined"?window:globalThis);
