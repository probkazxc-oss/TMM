const test=require("node:test");
const assert=require("node:assert/strict");
require("../tactical-map-utils.js");
require("../tactical-map.js");

test("tactical map renderer loads and preserves zero coordinates",()=>{
  const previousImage=globalThis.Image,previousAdd=globalThis.addEventListener,previousRemove=globalThis.removeEventListener;
  globalThis.addEventListener=()=>{};
  globalThis.removeEventListener=()=>{};
  globalThis.Image=class {
    set src(value){this._src=value;this.onload?.();}
    get src(){return this._src;}
  };
  const ctx={
    setTransform(){},fillRect(){},drawImage(){},beginPath(){},arc(){},fill(){},stroke(){},
    setLineDash(){},moveTo(){},lineTo(){},measureText(){return {width:24};},fillText(){}
  };
  const canvas={
    width:0,height:0,getContext:()=>ctx,
    getBoundingClientRect:()=>({width:320,height:480,left:0,top:0}),
    addEventListener(){},removeEventListener(){},setPointerCapture(){}
  };
  try{
    const map=new globalThis.TMMTacticalMap(canvas,{center:{lat:0,lon:0},zoom:3});
    assert.equal(map.center.lat,0);
    assert.equal(map.center.lon,0);
    map.setView(0,0,15);
    assert.equal(map.center.lat,0);
    assert.equal(map.zoom,15);
    map.zoomBy(1);
    assert.equal(map.zoom,16);
    map.destroy();
  }finally{
    if(previousImage===undefined)delete globalThis.Image;else globalThis.Image=previousImage;
    if(previousAdd===undefined)delete globalThis.addEventListener;else globalThis.addEventListener=previousAdd;
    if(previousRemove===undefined)delete globalThis.removeEventListener;else globalThis.removeEventListener=previousRemove;
  }
});
