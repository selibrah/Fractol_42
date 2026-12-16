const CACHE_NAME = 'fractol-v3-15121119';
const PRECACHE_URLS = ["./","./index.html","./app.4a7b7da6.js","./engine.2a25c30c.js","./extra_3d_catalog.6c5b8ad7.js","./extra_3d_cpu.e52fe100.js","./manifest.645bf226.webmanifest","./orbit_worker.c098d431.js","./perturbation_simd.9c81f628.wasm","./scene_codec.388bbdcf.js","./shaders.8f36ecf7.js","./styles.3b681ef8.css","./timeline_export.e077c474.js","./webgl_extra_3d.8ad67fd0.js","./webgpu_extra_3d.cd7e1509.js","./webgpu_renderer.28659091.js","./webgpu_shaders.ecc65d73.js"];
const SAFE_PRECACHE_URLS = Array.isArray(PRECACHE_URLS)
? PRECACHE_URLS
:['./', './index.html'];
const HASHED_ASSET_RE = /\.[a-f0-9]{8}\.(js|css|wasm|webmanifest)$/;
const NAV_TIMEOUT_MS = 2500;
self.addEventListener('install',(event) =>{
event.waitUntil(
caches.open(CACHE_NAME)
.then((cache) => cache.addAll(SAFE_PRECACHE_URLS))
.then(() => self.skipWaiting())
);
});
self.addEventListener('activate',(event) =>{
event.waitUntil(
caches.keys()
.then((keys) => Promise.all(
keys
.filter((key) => key.startsWith('fractol-v3-') && key !== CACHE_NAME)
.map((key) => caches.delete(key))
))
.then(() => self.clients.claim())
);
});
async function handleNavigation(request){
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), NAV_TIMEOUT_MS);
try{
const response = await fetch(request,{ signal: controller.signal});
if(response && response.ok){
const cache = await caches.open(CACHE_NAME);
await cache.put('./index.html', response.clone());
return response;
}
} catch{
} finally{
clearTimeout(timer);
}
const cachedShell = await caches.match('./index.html');
if(cachedShell) return cachedShell;
const cachedRoot = await caches.match('./');
if(cachedRoot) return cachedRoot;
return new Response('Offline — Fractol v3 shell not cached yet.',{
status: 503,
statusText: 'Service Unavailable',
headers:{ 'Content-Type': 'text/plain; charset=utf-8'},
});
}
async function handleHashedAsset(request){
const cached = await caches.match(request);
if(cached) return cached;
const response = await fetch(request);
if(response && response.ok && response.type === 'basic'){
const cache = await caches.open(CACHE_NAME);
await cache.put(request, response.clone());
}
return response;
}
async function handleRuntimeFallback(request){
try{
const response = await fetch(request);
if(response && response.ok && response.type === 'basic'){
const cache = await caches.open(CACHE_NAME);
await cache.put(request, response.clone());
}
return response;
} catch{
const cached = await caches.match(request);
if(cached) return cached;
return new Response('Offline',{
status: 503,
statusText: 'Service Unavailable',
headers:{ 'Content-Type': 'text/plain; charset=utf-8'},
});
}
}
self.addEventListener('fetch',(event) =>{
const{ request} = event;
if(request.method !== 'GET') return;
const url = new URL(request.url);
if(url.origin !== self.location.origin) return;
if(url.pathname === '/healthz' || url.pathname === '/metrics') return;
const isNavigation =
request.mode === 'navigate' ||
url.pathname === '/' ||
url.pathname.endsWith('/index.html');
if(isNavigation){
event.respondWith(handleNavigation(request));
return;
}
if(HASHED_ASSET_RE.test(url.pathname)){
event.respondWith(handleHashedAsset(request));
return;
}
event.respondWith(handleRuntimeFallback(request));
});
