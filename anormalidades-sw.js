// Só cuida da página Anormalidades.html. Busca sempre a versão nova; sem internet, abre a última salva.
const CAIXA='anormalidades-app-1';
const PAGINA=new URL('Anormalidades.html',self.location).href;
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CAIXA).then(c=>c.add(new Request(PAGINA,{cache:'reload'}))));});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.mode!=='navigate'||u.origin+u.pathname!==PAGINA)return;
  e.respondWith((async()=>{
    const c=await caches.open(CAIXA);
    try{const r=await fetch(PAGINA,{cache:'no-cache'});if(r.ok)await c.put(PAGINA,r.clone());return r;}
    catch(erro){return (await c.match(PAGINA))||Response.error();}
  })());
});
