// Cache just the Field Atlas shell. Maps, Firebase requests and GPS stay outside this cache.
const cacheName='field-atlas-shell-v6';
const shell=new URL('index.html',self.registration.scope).href;
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const response=await fetch(shell,{cache:'reload'});
 if(!response.ok||!(response.headers.get('Content-Type')||'').includes('text/html'))throw Error('Trip planner unavailable');
 const cache=await caches.open(cacheName);await cache.put(shell,response);await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('field-atlas-shell-')&&k!==cacheName)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url),base=new URL(self.registration.scope);
 if(req.mode!=='navigate'||u.origin!==base.origin||![base.pathname,new URL(shell).pathname].includes(u.pathname))return;
 event.respondWith((async()=>{try{const response=await fetch(req);
 if(!response.ok)throw Error();return response;
 }catch{return (await caches.match(shell))||Response.error();}})());
});
