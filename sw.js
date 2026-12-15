const VERSION="fenghuolu-v51";
const CORE=["./","./index.html","./style.css?v=51","./game.js?v=51","./manifest.webmanifest","./assets/icon.svg",...["yun","heng","fei","xun","lin"].map(id=>"./assets/hero-"+id+".svg")];
self.addEventListener("install",e=>e.waitUntil(caches.open(VERSION).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch",e=>{
 const r=e.request;
 if(r.method!=="GET"||!r.url.startsWith(self.registration.scope))return;
 e.respondWith(fetch(r).catch(async()=>{const cache=await caches.open(VERSION);return (await cache.match(r.mode==="navigate"?"./index.html":r))||Response.error()}));
});
