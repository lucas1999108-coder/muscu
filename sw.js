// Ouverture immédiate avec la copie du téléphone, puis vérification en arrière-plan.
// Si une nouvelle version est en ligne, elle est gardée et la page est prévenue (elle se recharge seule à l'ouverture).
const C='muscu-v8',FILES=['./','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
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

// ---------- Vidéos envoyées app fermée (Background Fetch) ----------
// Le résultat est noté dans la file d'envoi du téléphone ; la page le lit à la prochaine ouverture. L'adresse contient le jeton : ne jamais l'écrire ailleurs.
const file=(id,fn)=>new Promise((ok,ko)=>{const r=indexedDB.open('muscu-video',1);r.onupgradeneeded=()=>r.transaction.abort();r.onerror=()=>ko(r.error);
  r.onsuccess=()=>{const d=r.result,t=d.transaction('envoi','readwrite'),s=t.objectStore('envoi'),q=s.getAll();
    q.onsuccess=()=>{const j=q.result.find(x=>x.bg&&x.bg.id===id);if(j){ok.j=j;const z=fn&&fn(j);if(z)s.put(z);}};
    t.oncomplete=()=>{d.close();ok(ok.j||null);};t.onerror=t.onabort=()=>{d.close();ko(t.error);};};});
const previens=async()=>{for(const c of await self.clients.matchAll({includeUncontrolled:true}))c.postMessage('envoi');};
// Vidéo reprise de Dropbox app fermée : « prend-<vidéo>-<heure> ». Elle est rangée sur le téléphone, la page fait l'analyse à l'ouverture.
const prend=async(e,g)=>{const id=g.id.slice(6,g.id.lastIndexOf('-'));let bon=false;
  try{const [q]=await g.matchAll(),r=await q.responseReady;if(r.ok){const b=await r.blob();await new Promise((ok,ko)=>{const o=indexedDB.open('muscu-video',1);o.onupgradeneeded=()=>o.transaction.abort();o.onerror=()=>ko(o.error);
    o.onsuccess=()=>{const d=o.result,t=d.transaction('files','readwrite');t.objectStore('files').put({id,blob:b,envoye:Date.now(),repris:Date.now()});t.oncomplete=()=>{d.close();ok();};t.onerror=t.onabort=()=>{d.close();ko(t.error);};};});bon=true;}}catch(x){}
  try{await e.updateUI({title:bon?'Vidéo prête : ouvre l\'app pour l\'analyse':'Téléchargement à reprendre dans l\'app'});}catch(x){}
  for(const c of await self.clients.matchAll({includeUncontrolled:true}))c.postMessage('prise');};
self.addEventListener('backgroundfetchsuccess',e=>e.waitUntil((async()=>{const g=e.registration;if(g.id.startsWith('prend-'))return prend(e,g);
  const j=await file(g.id,x=>({...x,bgr:'recu'}));if(!j)return;let bon=!j.bg.fin;
  if(j.bg.fin)try{const [q]=await g.matchAll(),a=new URL(q.request.url).searchParams.get('authorization');
    const r=await fetch('https://content.dropboxapi.com/2/files/upload_session/finish?'+new URLSearchParams({authorization:a,arg:JSON.stringify(j.bg.fin).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0')),reject_cors_preflight:'true'}),{method:'POST',headers:{'Content-Type':'text/plain; charset=dropbox-cors-hack'}});bon=r.ok;}catch(x){}
  if(bon){await file(g.id,x=>({...x,bgr:'ok'}));try{await e.updateUI({title:'Vidéo envoyée sur Dropbox'});}catch(x){}}
  await previens();})()));
self.addEventListener('backgroundfetchfail',e=>e.waitUntil(file(e.registration.id,x=>({...x,bgr:'rate'})).then(previens)));
self.addEventListener('backgroundfetchabort',e=>e.waitUntil(e.registration.id.startsWith('prend-')?self.clients.matchAll({includeUncontrolled:true}).then(L=>L.forEach(c=>c.postMessage('prise-annule'))):file(e.registration.id,x=>({...x,bgr:'annule'})).then(previens)));
self.addEventListener('backgroundfetchclick',e=>e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>L[0]?L[0].focus():self.clients.openWindow('./'))));
