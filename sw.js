const PREFIX="rotary-night-v2-";
const CACHE=PREFIX+"001";

const THREE_URL=
 "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const LOCAL_FILES=[
 "./",
 "./index.html",
 "./game.js",
 "./physics.js",
 "./audio.js",
 "./manifest.webmanifest"
];

const REQUIRED=[
 ...LOCAL_FILES.map(path=>
  new URL(path,self.registration.scope).href
 ),
 THREE_URL
];

self.addEventListener("install",event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);

  const results=await Promise.allSettled(
   REQUIRED.map(async url=>{
    const response=await fetch(url,{
     cache:"reload",
     mode:"cors"
    });

    if(!response.ok){
     throw new Error("Missing resource: "+url);
    }

    const contentType=
     response.headers.get("content-type")||"";

    if(url.endsWith(".js")&&
     contentType.includes("text/html")){
     throw new Error("Invalid JavaScript response");
    }

    await cache.put(url,response);
   })
  );

  for(const result of results){
   if(result.status==="rejected"){
    console.warn("Cache incomplete:",result.reason);
   }
  }
 })());
});

self.addEventListener("activate",event=>{
 event.waitUntil((async()=>{
  const names=await caches.keys();

  const current=await caches.open(CACHE);
  const ready=await cacheReady(current);

  if(ready){
   await Promise.all(
    names.filter(name=>
     name.startsWith(PREFIX)&&name!==CACHE
    ).map(name=>caches.delete(name))
   );
  }

  await self.clients.claim();
 })());
});

async function cacheReady(cache){
 const checks=await Promise.all(
  REQUIRED.map(url=>cache.match(url))
 );
 return checks.every(Boolean);
}

self.addEventListener("message",event=>{
 if(event.data==="STATUS"){
  event.waitUntil((async()=>{
   const cache=await caches.open(CACHE);
   const ready=await cacheReady(cache);

   event.source?.postMessage({
    type:"CACHE_STATUS",
    ready
   });
  })());
 }
});

self.addEventListener("fetch",event=>{
 const request=event.request;

 if(request.method!=="GET")return;

 const url=new URL(request.url);

 const local=
  url.origin===self.location.origin&&
  url.href.startsWith(self.registration.scope);

 const library=request.url===THREE_URL;

 if(!local&&!library)return;

 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);

  if(library){
   const cached=await cache.match(request.url);
   if(cached)return cached;
  }

  try{
   const response=await fetch(request);

   if(response.ok){
    const type=response.headers.get("content-type")||"";

    if(url.pathname.endsWith(".js")&&
     type.includes("text/html")){
     throw new Error("Invalid JavaScript response");
    }

    try{
     await cache.put(request,response.clone());
    }catch{}

    return response;
   }

   const old=await cache.match(request);
   if(old)return old;

   return response;
  }catch{
   const cached=await cache.match(request);

   if(cached)return cached;

   if(request.mode==="navigate"){
    const home=await cache.match(
     new URL("./index.html",self.registration.scope).href
    );

    if(home)return home;

    return new Response(
     "<html lang='fa' dir='rtl'><meta charset='utf-8'>"+
     "<body style='background:#090914;color:white'>"+
     "<h2>فایل‌های بازی هنوز کامل ذخیره نشده‌اند.</h2>"+
     "<p>به اینترنت متصل شوید و دوباره تلاش کنید.</p>"+
     "</body></html>",
     {headers:{"Content-Type":"text/html;charset=utf-8"}}
    );
   }

   return Response.error();
  }
 })());
});
