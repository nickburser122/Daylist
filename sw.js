const VERSION='3'
const CACHE=`daylist-${VERSION}`
const shell=['./','style.css','app.js','controls.js','capture.js','weight.js','team.js','worker.js','formats.js','csv.js','display.woff2','sans.woff2','favicon.svg','manifest.webmanifest']
const heavy=['xlsx.full.min.js']
const at=path=>new URL(path,registration.scope).href
const home=at('./'),known=new Set([...shell,...heavy].map(at))

self.addEventListener('install',e=>{
 e.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(shell.map(path=>new Request(at(path),{cache:'reload'})))))
})
self.addEventListener('activate',e=>{
 e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('daylist-')&&k!==CACHE).map(k=>caches.delete(k)))))
})
self.addEventListener('message',e=>{
 if(e.data==='activate')self.skipWaiting()
})

async function answer(request,key){
 const cache=await caches.open(CACHE),hit=await cache.match(key,{ignoreVary:true})
 if(hit)return hit
 const response=await fetch(request)
 if(response.ok&&!response.redirected&&key!==home)await cache.put(key,response.clone())
 return response
}
self.addEventListener('fetch',e=>{
 const {request}=e
 if(request.method!=='GET')return
 const url=new URL(request.url),path=url.origin+url.pathname
 if(request.mode==='navigate'){
  if(path===home||path===at('index.html'))e.respondWith(answer(request,home))
 }else if(known.has(url.href))e.respondWith(answer(request,url.href))
})
