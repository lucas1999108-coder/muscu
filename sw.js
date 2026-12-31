// Ouverture immédiate avec la copie du téléphone, puis vérification en arrière-plan.
// Si une nouvelle version est en ligne, elle est gardée et la page est prévenue (elle se recharge seule à l'ouverture).
const C='muscu-v7',FILES=['./','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&!x.startsWith('muscu-pose-')).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
const good=r=>r&&r.ok&&!r.redirected&&new URL(r.url).origin===location.origin;
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  if(u.pathname.includes('/pose/'))return; // suivi du corps : gardé par la page dans sa propre réserve
  const page=e.request.mode==='navigate'||u.pathname.endsWith('/')||u.pathname.endsWith('/index.html');
  const key=page?new URL('./',self.registration.scope).href:u.href;
  // Version en ligne (fetch par adresse, sans cache du navigateur)
  const net=fetch(u.href,{cache:'no-store'}).then(async r=>{
    if(!good(r))throw 0;
    const c=await caches.open(C),old=await c.match(key,{ignoreSearch:true});
    if(page&&old){const [a,b]=await Promise.all([old.text(),r.clone().text()]);
      if(a!==b){await c.put(key,r.clone());(await self.clients.matchAll({includeUncontrolled:true})).forEach(x=>x.postMessage('maj'));}}
    else await c.put(key,r.clone());
    return r;});
  e.waitUntil(net.then(()=>{},()=>{}));
  e.respondWith(caches.match(key,{ignoreSearch:true}).then(hit=>hit||net).catch(()=>caches.match(key,{ignoreSearch:true})));
});
