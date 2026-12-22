(function installTMMMapUtils(root) {
  "use strict";
  const PREFIXES = Object.freeze({location:"📍 Местоположение:",marker:"📍 Метка",route:"🗺 Маршрут:"});
  function validPoint(point) {
    const lat=Number(point?.lat),lon=Number(point?.lon);
    return Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=-90&&lat<=90&&lon>=-180&&lon<=180;
  }
  function cleanLabel(value) {
    return String(value||"").replace(/[<>\r\n]/g," ").replace(/\s+/g," ").trim().slice(0,32);
  }
  function formatPoint(point) {
    if(!validPoint(point))throw new Error("Некорректные координаты.");
    return Number(point.lat).toFixed(5)+", "+Number(point.lon).toFixed(5);
  }
  function formatLocationMessage(point) { return PREFIXES.location+" "+formatPoint(point); }
  function formatMarkerMessage(point,label) {
    const name=cleanLabel(label)||"Метка";
    return "📍 Метка «"+name+"»: "+formatPoint(point);
  }
  function formatRouteMessage(points) {
    if(!Array.isArray(points)||points.length<2||points.length>10||!points.every(validPoint))throw new Error("Маршрут должен содержать от 2 до 10 точек.");
    return PREFIXES.route+" "+points.map(formatPoint).join(" → ");
  }
  function parseMapMessage(body) {
    const value=String(body||"").trim();
    let type=null,label="";
    if(value.startsWith(PREFIXES.location))type="location";
    else if(value.startsWith("📍 Метка «")){
      type="marker";label=(value.match(/^📍 Метка «([^»]{1,32})»:/)||[])[1]||"Метка";
    }else if(value.startsWith(PREFIXES.route))type="route";
    if(!type)return null;
    const matches=[...value.matchAll(/(-?\d{1,2}(?:\.\d{1,6})?)\s*,\s*(-?\d{1,3}(?:\.\d{1,6})?)/g)];
    const points=matches.map(match=>({lat:Number(match[1]),lon:Number(match[2])})).filter(validPoint);
    if(type==="route"?(points.length<2||points.length>10):points.length!==1)return null;
    return Object.freeze({type,label:label||(type==="location"?"Местоположение":type==="route"?"Маршрут":"Метка"),points});
  }
  function latLonToWorld(lat,lon,zoom) {
    const safeLat=Math.max(-85.05112878,Math.min(85.05112878,Number(lat)));
    const safeLon=Math.max(-180,Math.min(180,Number(lon)));
    const worldSize=256*Math.pow(2,Math.max(0,Math.floor(zoom)));
    const sin=Math.sin(safeLat*Math.PI/180);
    return {x:(safeLon+180)/360*worldSize,y:(0.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*worldSize};
  }
  function worldToLatLon(x,y,zoom) {
    const worldSize=256*Math.pow(2,Math.max(0,Math.floor(zoom)));
    const lon=x/worldSize*360-180,n=Math.PI-2*Math.PI*y/worldSize;
    return {lat:180/Math.PI*Math.atan(Math.sinh(n)),lon};
  }
  function tileForCoordinate(lat,lon,zoom) {
    const z=Math.max(0,Math.floor(zoom)),point=latLonToWorld(lat,lon,z),count=Math.pow(2,z);
    return {x:Math.min(count-1,Math.max(0,Math.floor(point.x/256))),y:Math.min(count-1,Math.max(0,Math.floor(point.y/256))),z};
  }
  root.TMMMapUtils=Object.freeze({validPoint,cleanLabel,formatPoint,formatLocationMessage,formatMarkerMessage,formatRouteMessage,parseMapMessage,latLonToWorld,worldToLatLon,tileForCoordinate});
})(typeof window!=="undefined"?window:globalThis);
