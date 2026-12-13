// cache de l'application pour un fonctionnement hors ligne — version hsk4-a83c0944
const C='hsk4-a83c0944';const F=["./", "index.html", "manifest.webmanifest", "app.css?v=hsk4-a83c0944", "data.js?v=hsk4-a83c0944", "strokes.js?v=hsk4-a83c0944", "app.js?v=hsk4-a83c0944", "apple-touch-icon.png", "icon-192.png", "icon-32.png", "icon-48.png", "icon-512.png", "icon-96.png", "maskable-192.png", "maskable-512.png"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;
  if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put('index.html',cp));return r}).catch(()=>caches.match('index.html')));return}
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{const cp=res.clone();caches.open(C).then(c=>c.put(e.request,cp));return res})))});
