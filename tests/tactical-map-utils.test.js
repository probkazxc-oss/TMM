const test=require("node:test");
const assert=require("node:assert/strict");
require("../tactical-map-utils.js");
const map=globalThis.TMMMapUtils;

test("map message formats and parses one-time shared locations",()=>{
  const text=map.formatLocationMessage({lat:52.123456,lon:6.654321});
  assert.equal(text,"📍 Местоположение: 52.12346, 6.65432");
  const parsed=map.parseMapMessage(text);
  assert.equal(parsed.type,"location");
  assert.deepEqual(parsed.points,[{lat:52.12346,lon:6.65432}]);
});
test("map marker labels are bounded and parsed safely",()=>{
  const text=map.formatMarkerMessage({lat:0,lon:0},"Вход <главный>");
  assert.equal(text,"📍 Метка «Вход главный»: 0.00000, 0.00000");
  assert.equal(map.parseMapMessage(text).label,"Вход главный");
});
test("routes require two to ten valid points",()=>{
  const points=[{lat:52,lon:6},{lat:53,lon:7},{lat:54,lon:8}];
  const parsed=map.parseMapMessage(map.formatRouteMessage(points));
  assert.equal(parsed.type,"route");assert.equal(parsed.points.length,3);
  assert.throws(()=>map.formatRouteMessage([{lat:52,lon:6}]));
  assert.throws(()=>map.formatRouteMessage([{lat:100,lon:6},{lat:52,lon:7}]));
});
test("map parser rejects ordinary text and malformed coordinates",()=>{
  assert.equal(map.parseMapMessage("Привет"),null);
  assert.equal(map.parseMapMessage("📍 Местоположение: 100, 200"),null);
  assert.equal(map.parseMapMessage("🗺 Маршрут: 52, 6"),null);
});
test("Web Mercator conversion round-trips and computes tile coordinates",()=>{
  const world=map.latLonToWorld(0,0,1);
  assert.deepEqual(world,{x:256,y:256});
  assert.deepEqual(map.worldToLatLon(world.x,world.y,1),{lat:0,lon:0});
  assert.deepEqual(map.tileForCoordinate(0,0,1),{x:1,y:1,z:1});
});
