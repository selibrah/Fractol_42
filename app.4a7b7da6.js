import{
FRACTALS,
EXTRA_3D_BY_ID,
PALETTE_NAMES,
MATERIAL_NAMES,
FLAG_DISABLE_DE,
FRACTAL_MANDELBROT,
FRACTAL_JULIA,
FRACTAL_PHOENIX,
FRACTAL_NOVA,
FRACTAL_MANDELBULB,
FRACTAL_MANDELBOX,
FRACTAL_QUAT_JULIA,
FRACTAL_KLEINIAN,
FRACTAL_MENGER_KIFS,
FRACTAL_JULIABULB,
CameraState,
PidResolutionController,
WebGLFractalRenderer,
is3DFractal,
usesReferenceOrbit2D,
effective3DMaxIter,
cpuEval3DDE,
findBoundarySteeringTarget2D,
floatToBigFixed,
} from './engine.2a25c30c.js';
import{ encodeSceneToHash, decodeSceneFromHash} from './scene_codec.388bbdcf.js';
const MAX_PROGRESSIVE_SAMPLES = 64;
const FRAME_HISTORY_LIMIT = 60;
const TIMELINE_DURATIONS =[4, 6, 10];
const KEY_FWD = 1 << 0;
const KEY_BACK = 1 << 1;
const KEY_LEFT = 1 << 2;
const KEY_RIGHT = 1 << 3;
const KEY_UP = 1 << 4;
const KEY_DOWN = 1 << 5;
function clamp(v, lo, hi){
return v < lo ? lo :(v > hi ? hi : v);
}
function parseDecimalToBigFixed(val, fracBits){
if(typeof val === 'bigint') return val;
if(typeof val === 'number') return floatToBigFixed(val, fracBits);
if(typeof val !== 'string') return 0n;
const s = val.trim();
if(!s) return 0n;
const neg = s[0] === '-';
const body =(s[0] === '-' || s[0] === '+') ? s.slice(1) : s;
const[mantStr, expStr] = body.toLowerCase().split('e');
const exp10 = expStr ? parseInt(expStr, 10) : 0;
const parts = mantStr.split('.');
const intPart = parts[0] || '0';
const fracPart = parts[1] || '';
const digits =(intPart + fracPart).replace(/^0+/, '') || '0';
const decScale = fracPart.length -(Number.isFinite(exp10) ? exp10 : 0);
let mag = BigInt(digits) << BigInt(fracBits);
if(decScale > 0){
const den = 10n ** BigInt(decScale);
mag =(mag +(den >> 1n)) / den;
} else if(decScale < 0){
mag *= 10n ** BigInt(-decScale);
}
return neg ? -mag : mag;
}
const FRACTAL_SLUG_MAP =(() =>{
const map = Object.create(null);
for(const f of FRACTALS){
if(f.shortName){
map[f.shortName.toLowerCase().replace(/[\s-]+/g, '_')] = f.id;
}
}
for(const f of FRACTALS){
map[f.name.toLowerCase().replace(/[\s-]+/g, '_')] = f.id;
map[f.slug] = f.id;
}
Object.assign(map,{
bulb: FRACTAL_MANDELBULB,
mandelbulb: FRACTAL_MANDELBULB,
box: FRACTAL_MANDELBOX,
mandelbox: FRACTAL_MANDELBOX,
quat: FRACTAL_QUAT_JULIA,
quat_julia: FRACTAL_QUAT_JULIA,
quaternion: FRACTAL_QUAT_JULIA,
kleinian: FRACTAL_KLEINIAN,
pseudo_kleinian: FRACTAL_KLEINIAN,
menger: FRACTAL_MENGER_KIFS,
menger_kifs: FRACTAL_MENGER_KIFS,
juliabulb: FRACTAL_JULIABULB,
ship: 2,
burning_ship: 2,
nova: FRACTAL_NOVA,
});
return map;
})();
function resolveInitialFractal(){
const params = new URLSearchParams(window.location.search);
const fParam = params.get('f') ?? params.get('fractal');
if(!fParam) return FRACTAL_KLEINIAN;
const trimmed = fParam.trim().toLowerCase();
if(/^\d+$/.test(trimmed)){
const idx = parseInt(trimmed, 10);
if(idx >= 0 && idx < FRACTALS.length) return idx;
}
const normalized = trimmed.replace(/[\s-]+/g, '_');
if(normalized in FRACTAL_SLUG_MAP) return FRACTAL_SLUG_MAP[normalized];
return FRACTAL_KLEINIAN;
}
const MATERIAL_SHORT =['Marble', 'Gold', 'Opal', 'Bio', 'Jade'];
const PALETTE_SWATCHES =[
'linear-gradient(135deg,#38BDF8,#6366F1)',
'linear-gradient(135deg,#FBBF24,#EA580C)',
'linear-gradient(135deg,#2DD4BF,#0284C7)',
'linear-gradient(135deg,#E879F9,#7C3AED)',
'linear-gradient(135deg,#F472B6,#6366F1)',
'linear-gradient(135deg,#34D399,#B45309)',
'linear-gradient(135deg,#E2E8F0,#64748B)',
'linear-gradient(135deg,#F8FAFC,#CBD5E1)',
];
class FractolApp{
constructor(){
this.canvas = document.getElementById('glCanvas');
this.topChrome = document.getElementById('topChrome');
this.topHud = document.getElementById('topHud');
this.topToolbar = document.getElementById('topToolbar');
this.bottomWrap = document.getElementById('bottomWrap');
this.bottomHud = document.getElementById('bottomHud');
this.btnRestoreHud = document.getElementById('btnRestoreHud');
this.matLabel = document.getElementById('matLabel');
this.paletteSwatch = document.getElementById('paletteSwatch');
this.hudTitle = document.getElementById('hudTitle');
this.hudModePill = document.getElementById('hudModePill');
this.hudBackendPill = document.getElementById('hudBackendPill');
this.statZoom = document.getElementById('statZoom');
this.statDepthLabel = document.getElementById('statDepthLabel');
this.statDepth = document.getElementById('statDepth');
this.statLook = document.getElementById('statLook');
this.statTime = document.getElementById('statTime');
this.statSpp = document.getElementById('statSpp');
this.hudToast = document.getElementById('hudToast');
this.hudHint = document.getElementById('hudHint');
this.btnMode2D = document.getElementById('btnMode2D');
this.btnMode3D = document.getElementById('btnMode3D');
this.fractalList2D = document.getElementById('fractalList2D');
this.fractal3DWrap = document.getElementById('fractal3DWrap');
this.btnPrev3D = document.getElementById('btnPrev3D');
this.btnNext3D = document.getElementById('btnNext3D');
this.fractalList3D = document.getElementById('fractalList3D');
this.timelineDrawer = document.getElementById('timelineDrawer');
this.btnAddKf = document.getElementById('btnAddKf');
this.timelineChips = document.getElementById('timelineChips');
this.btnTlDur = document.getElementById('btnTlDur');
this.btnTlPlay = document.getElementById('btnTlPlay');
this.btnTlExport = document.getElementById('btnTlExport');
this.btnTlClear = document.getElementById('btnTlClear');
this.btnAutoDive = document.getElementById('btnAutoDive');
this.btnRelief = document.getElementById('btnRelief');
this.btnMaterial = document.getElementById('btnMaterial');
this.btnBokeh = document.getElementById('btnBokeh');
this.btnPalette = document.getElementById('btnPalette');
this.btnBloom = document.getElementById('btnBloom');
this.btnShare = document.getElementById('btnShare');
this.btnTimeline = document.getElementById('btnTimeline');
this.btnSave4K = document.getElementById('btnSave4K');
this.btnReset = document.getElementById('btnReset');
this.btnHide = document.getElementById('btnHide');
this.errorOverlay = document.getElementById('webglErrorOverlay');
this.errorMessage = document.getElementById('webglErrorMessage');
this.renderer = null;
this.ready = false;
this.cam = new CameraState();
const initialId = resolveInitialFractal();
this.last2D = is3DFractal(initialId) ? FRACTAL_MANDELBROT : initialId;
this.last3D = is3DFractal(initialId) ? initialId : FRACTAL_KLEINIAN;
const isTouchDevice = typeof window.matchMedia === 'function' &&
window.matchMedia('(pointer: coarse)').matches;
this.pid = new PidResolutionController({
targetMs: isTouchDevice ? 8.5 : 7.5,
minScale: isTouchDevice ? 0.14 : 0.35,
kp: isTouchDevice ? 0.028 : 0.018,
ki: isTouchDevice ? 0.008 : 0.004,
});
this.frameHistory =[];
this.timelineMod = null;
this.timeline = null;
this.timelineOpen = false;
this.timelinePlaying = false;
this.timelinePlayStart = 0;
this.timelineDurationIdx = 1;
this.activeKeyframeIdx = -1;
this.hudVisible = true;
this.sampleIndex = 0;
this.extraFlags = 0;
this.autopilot = false;
this.autopilotLocked = false;
this.steerVx = 0.0;
this.steerVy = 0.0;
this.autopilotTick = 0;
this.frameCounter = 0;
this.dirtyOrbit = false;
this.needsRender = true;
this.motionFrames = 0;
this.exporting = false;
this.heldKeys = 0;
this.flyFwdVel = 0.0;
this.flyRightVel = 0.0;
this.flyUpVel = 0.0;
this.orbitGen = 0;
this.workerBusy = false;
this.pendingMeta = new Map();
this.pendingSyncResolvers = new Map();
this.activeRef = null;
this.worker = null;
this.fractalButtons = new Map();
this.toastTimer = null;
this.lastFrameTime = performance.now();
this.dragButton = -1;
this.lastPointerX = 0;
this.lastPointerY = 0;
this.activeTouches = new Map();
this.prevPinchDist = 0;
this.buildFractalButtons();
this.bindUI();
this.bindWindowEvents();
this.bindCanvasEvents();
this.resizeCanvas();
this.readyPromise = this.init(initialId);
this._installDiagnosticHook();
}
async init(defaultFractalId){
this._registerServiceWorker();
this.resizeCanvas();
const params = new URLSearchParams(window.location.search);
const forceWebGL2 = params.get('backend') === 'webgl2';
if(!forceWebGL2 && typeof navigator !== 'undefined' && navigator.gpu){
try{
const{ WebGPUFractalRenderer} = await import('./webgpu_renderer.28659091.js');
this.renderer = await WebGPUFractalRenderer.create(this.canvas,{
onDeviceLostFallback:(reason) => this.fallbackToWebGL2(reason),
});
} catch(_){
this.renderer = null;
}
}
if(!this.renderer){
if(!forceWebGL2 && typeof navigator !== 'undefined' && navigator.gpu){
this._replaceCanvas();
}
try{
this.renderer = await WebGLFractalRenderer.create(this.canvas);
} catch(err){
this.showFatalError(err.message || 'Neither WebGPU nor WebGL2 is available.');
return;
}
}
let restoredFromHash = false;
if(window.location.hash && window.location.hash.startsWith('#s=')){
const dec = decodeSceneFromHash(window.location.hash, this.cam);
if(dec.ok){
restoredFromHash = true;
this.extraFlags = dec.extraFlags | 0;
if(is3DFractal(dec.fractal)){
this.last3D = dec.fractal;
} else{
this.last2D = dec.fractal;
}
this.activeRef = null;
this.dirtyOrbit = usesReferenceOrbit2D(dec.fractal);
this.sampleIndex = 0;
this.needsRender = true;
this.motionFrames = 0;
if(this.dirtyOrbit){
this.requestOrbit();
}
if(dec.fractal >= 14 && this.renderer?.ensureFractalReady){
await this.renderer.ensureFractalReady(dec.fractal);
}
this.syncHUD();
this.updateTelemetry(true);
}
}
if(!restoredFromHash){
this.switchToFractal(defaultFractalId);
}
this.ready = true;
this.lastFrameTime = performance.now();
requestAnimationFrame((t) => this.loop(t));
}
_registerServiceWorker(){
if(
typeof navigator !== 'undefined' &&
'serviceWorker' in navigator &&
(window.isSecureContext || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
){
navigator.serviceWorker.register('./sw.js').catch(() =>{});
}
}
_replaceCanvas(){
const oldCanvas = this.canvas;
const fresh = document.createElement('canvas');
fresh.id = 'glCanvas';
oldCanvas.replaceWith(fresh);
this.canvas = fresh;
this.activeTouches.clear();
this.dragButton = -1;
this.prevPinchDist = 0;
this.bindCanvasEvents();
this.resizeCanvas();
}
async fallbackToWebGL2(reason = 'device lost'){
if(this.renderer && this.renderer.backend === 'WebGL2') return;
try{
this.renderer?.destroy?.();
} catch(_){
}
this._replaceCanvas();
try{
this.renderer = await WebGLFractalRenderer.create(this.canvas);
} catch(err){
this.showFatalError(err.message || 'WebGL2 fallback initialization failed.');
return;
}
if(this.activeRef){
this.renderer.uploadReference(this.activeRef);
}
this.pid.reset();
this.sampleIndex = 0;
this.needsRender = true;
this.syncHUD();
this.updateTelemetry(true);
this.showToast(`Switched to WebGL2 (${reason})`, 3500);
}
showFatalError(msg){
this.errorMessage.textContent = msg;
this.errorOverlay.classList.remove('hidden');
}
showToast(msg, durationMs = 2800){
if(this.toastTimer){
clearTimeout(this.toastTimer);
this.toastTimer = null;
}
this.hudToast.textContent = msg;
this.hudToast.classList.remove('hidden');
if(durationMs > 0){
this.toastTimer = setTimeout(() =>{
this.hudToast.classList.add('hidden');
this.toastTimer = null;
}, durationMs);
}
}
buildFractalButtons(){
for(const f of FRACTALS){
const btn = document.createElement('button');
btn.type = 'button';
btn.className = 'ctrl-btn';
btn.innerHTML = f.keyNum != null ? `<kbd>${f.keyNum}</kbd> ${f.shortName}` : f.shortName;
btn.addEventListener('click',() => this.switchToFractal(f.id));
this.fractalButtons.set(f.id, btn);
if(f.is3D){
this.fractalList3D.appendChild(btn);
} else{
this.fractalList2D.appendChild(btn);
}
}
}
bindUI(){
this.btnMode2D.addEventListener('click',() =>{
if(is3DFractal(this.cam.fractal)) this.switchToFractal(this.last2D);
});
this.btnMode3D.addEventListener('click',() =>{
if(!is3DFractal(this.cam.fractal)) this.switchToFractal(this.last3D);
});
this.btnPrev3D?.addEventListener('click',() => this.stepFractal(-1));
this.btnNext3D?.addEventListener('click',() => this.stepFractal(1));
this.fractalList3D?.addEventListener('wheel',(e) =>{
e.preventDefault();
this.fractalList3D.scrollLeft += e.deltaY + e.deltaX;
},{ passive: false});
this.btnAutoDive.addEventListener('click',() => this.toggleAutoDive());
this.btnRelief.addEventListener('click',() => this.toggleRelief());
this.btnMaterial.addEventListener('click',() => this.cycleMaterial());
this.btnBokeh.addEventListener('click',() => this.toggleBokeh());
this.btnPalette.addEventListener('click',() => this.cyclePalette());
this.btnBloom.addEventListener('click',() => this.toggleBloom());
this.btnShare.addEventListener('click',() => this.shareScene());
this.btnTimeline.addEventListener('click',() => this.toggleTimeline());
this.btnSave4K.addEventListener('click',() => this.export4KSnapshot());
this.btnReset.addEventListener('click',() => this.switchToFractal(this.cam.fractal));
this.btnHide.addEventListener('click',() => this.toggleHUD());
this.btnRestoreHud.addEventListener('click',() => this.toggleHUD());
this.btnAddKf.addEventListener('click',() => this.addKeyframe());
this.btnTlDur.addEventListener('click',() => this.cycleTimelineDuration());
this.btnTlPlay.addEventListener('click',() => this.toggleTimelinePlay());
this.btnTlExport.addEventListener('click',() => this.exportTimelineVideoFlow());
this.btnTlClear.addEventListener('click',() => this.clearTimeline());
this.initToolbarAccessibility();
}
initToolbarAccessibility(){
const bar = this.topToolbar;
if(!bar) return;
if(!('focusGroup' in HTMLElement.prototype)){
const visibleItems =() => Array.from(bar.querySelectorAll('button')).filter((b) => !b.classList.contains('hidden'));
const initItems = visibleItems();
initItems.forEach((b, i) =>{ b.tabIndex = i === 0 ? 0 : -1;});
bar.addEventListener('focusin',(e) =>{
const items = visibleItems();
if(items.includes(e.target)){
items.forEach((b) =>{ b.tabIndex = b === e.target ? 0 : -1;});
}
});
bar.addEventListener('keydown',(e) =>{
const items = visibleItems();
const idx = items.indexOf(document.activeElement);
if(idx === -1 || !items.length) return;
const rtl = getComputedStyle(bar).direction === 'rtl';
let next = -1;
if(e.key === 'ArrowRight') next =(idx +(rtl ? -1 : 1) + items.length) % items.length;
else if(e.key === 'ArrowLeft') next =(idx +(rtl ? 1 : -1) + items.length) % items.length;
else if(e.key === 'Home') next = 0;
else if(e.key === 'End') next = items.length - 1;
if(next >= 0){
e.preventDefault();
items[next].focus();
}
});
}
if('interestForElement' in HTMLButtonElement.prototype && CSS.supports('position-area', 'block-end')){
this._hintTips = new Map();
bar.querySelectorAll('button[title]').forEach((b, i) =>{
const tip = document.createElement('div');
tip.id = `tb-tip-${i}`;
tip.className = 'hud-hint-tip';
tip.textContent = b.title;
tip.popover = 'hint';
const label =(b.getAttribute('aria-label') || '').trim();
if(label !== b.title.trim()){
tip.setAttribute('role', 'tooltip');
b.setAttribute('aria-describedby', tip.id);
}
b.setAttribute('interestfor', tip.id);
b.removeAttribute('title');
document.body.append(tip);
this._hintTips.set(b, tip);
});
}
}
bindWindowEvents(){
window.addEventListener('resize',() => this.resizeCanvas());
window.addEventListener('blur',() =>{
this.heldKeys = 0;
this.dragButton = -1;
});
window.addEventListener('mousemove',(e) =>{
if(this.dragButton === -1) return;
const dx = e.clientX - this.lastPointerX;
const dy = e.clientY - this.lastPointerY;
this.lastPointerX = e.clientX;
this.lastPointerY = e.clientY;
if(dx === 0 && dy === 0) return;
this.handleDrag(dx, dy, this.dragButton === 2);
});
window.addEventListener('mouseup',() =>{
this.dragButton = -1;
});
window.addEventListener('keydown',(e) => this.handleKeyDown(e));
window.addEventListener('keyup',(e) => this.handleKeyUp(e));
}
bindCanvasEvents(){
this.canvas.addEventListener('contextmenu',(e) => e.preventDefault());
this.canvas.addEventListener('mousedown',(e) =>{
if(e.button !== 0 && e.button !== 2) return;
this.dragButton = e.button;
this.lastPointerX = e.clientX;
this.lastPointerY = e.clientY;
});
this.canvas.addEventListener('dblclick',(e) =>{
const rect = this.canvas.getBoundingClientRect();
const dpr = this.canvas.width / Math.max(1, rect.width);
const px =(e.clientX - rect.left) * dpr;
const py =(e.clientY - rect.top) * dpr;
this.handleDoubleClick(px, py);
});
this.canvas.addEventListener('wheel',(e) =>{
e.preventDefault();
const rect = this.canvas.getBoundingClientRect();
const dpr = this.canvas.width / Math.max(1, rect.width);
const px =(e.clientX - rect.left) * dpr;
const py =(e.clientY - rect.top) * dpr;
this.handleWheel(e, px, py);
},{ passive: false});
this.canvas.addEventListener('touchstart',(e) =>{
e.preventDefault();
for(const t of e.changedTouches){
this.activeTouches.set(t.identifier,{ x: t.clientX, y: t.clientY});
}
if(this.activeTouches.size === 2){
this.prevPinchDist = this.getTouchDistance();
}
},{ passive: false});
this.canvas.addEventListener('touchmove',(e) =>{
e.preventDefault();
const prevTouches = new Map(this.activeTouches);
for(const t of e.changedTouches){
this.activeTouches.set(t.identifier,{ x: t.clientX, y: t.clientY});
}
if(this.activeTouches.size === 1){
const[id, cur] = this.activeTouches.entries().next().value;
const prev = prevTouches.get(id);
if(prev){
this.handleDrag(cur.x - prev.x, cur.y - prev.y, false);
}
} else if(this.activeTouches.size === 2){
const dist = this.getTouchDistance();
const mid = this.getTouchMidpoint();
if(this.prevPinchDist > 4 && dist > 4){
const ratio = dist / this.prevPinchDist;
const rect = this.canvas.getBoundingClientRect();
const dpr = this.canvas.width / Math.max(1, rect.width);
const px =(mid.x - rect.left) * dpr;
const py =(mid.y - rect.top) * dpr;
this.handlePinch(ratio, px, py);
}
this.prevPinchDist = dist;
}
},{ passive: false});
const endTouch =(e) =>{
for(const t of e.changedTouches){
this.activeTouches.delete(t.identifier);
}
if(this.activeTouches.size < 2){
this.prevPinchDist = 0;
}
};
this.canvas.addEventListener('touchend', endTouch);
this.canvas.addEventListener('touchcancel', endTouch);
}
getTouchDistance(){
const pts = Array.from(this.activeTouches.values());
if(pts.length < 2) return 0;
return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
}
getTouchMidpoint(){
const pts = Array.from(this.activeTouches.values());
if(pts.length < 2) return pts[0] ||{ x: 0, y: 0};
return{ x: 0.5 *(pts[0].x + pts[1].x), y: 0.5 *(pts[0].y + pts[1].y)};
}
resizeCanvas(){
const rect = this.canvas.getBoundingClientRect();
const dpr = Math.min(window.devicePixelRatio || 1, 2);
const w = Math.max(1, Math.round(rect.width * dpr));
const h = Math.max(1, Math.round(rect.height * dpr));
if(this.canvas.width !== w || this.canvas.height !== h){
this.canvas.width = w;
this.canvas.height = h;
this.sampleIndex = 0;
this.needsRender = true;
if(usesReferenceOrbit2D(this.cam.fractal)){
this.dirtyOrbit = true;
}
}
}
markCameraMoved(orbitChanged = true){
this.sampleIndex = 0;
this.needsRender = true;
this.motionFrames = 5;
if(orbitChanged && usesReferenceOrbit2D(this.cam.fractal)){
this.dirtyOrbit = true;
}
}
_ensureWorker(){
if(this.worker) return this.worker;
this.worker = new Worker('./orbit_worker.c098d431.js');
this.worker.onmessage =(e) => this.onOrbitWorkerMessage(e.data);
this.worker.onerror =(err) =>{
this.workerBusy = false;
for(const resolve of this.pendingSyncResolvers.values()){
resolve(null);
}
this.pendingSyncResolvers.clear();
this.showToast(`Orbit worker error: ${err.message || 'unknown'}`, 3500);
};
return this.worker;
}
async _ensureTimeline(){
if(!this.timelineMod){
this.timelineMod = await import('./timeline_export.e077c474.js');
}
if(!this.timeline){
this.timeline = new this.timelineMod.CameraTimeline();
}
return this.timeline;
}
_postOrbitJob(cam = this.cam){
const worker = this._ensureWorker();
const gen = ++this.orbitGen;
this.workerBusy = true;
this.dirtyOrbit = false;
this.pendingMeta.set(gen,{ log2Px: cam.log2PixelSize});
worker.postMessage({
gen,
fractal: cam.fractal,
centerReBig: cam.centerReBig,
centerImBig: cam.centerImBig,
fracBits: cam.fracBits,
juliaReBig: cam.juliaReBig,
juliaImBig: cam.juliaImBig,
log2Px: cam.log2PixelSize,
maxIter: cam.effectiveMaxIter(),
width: Math.max(1, this.canvas.width),
height: Math.max(1, this.canvas.height),
});
return gen;
}
requestOrbit(){
if(!usesReferenceOrbit2D(this.cam.fractal)) return;
if(this.workerBusy){
this.dirtyOrbit = true;
return;
}
this._postOrbitJob(this.cam);
}
async requestOrbitSync(cam = this.cam){
if(!usesReferenceOrbit2D(cam.fractal)) return null;
while(this.workerBusy){
await new Promise((r) => setTimeout(r, 4));
}
return new Promise((resolve) =>{
const gen = this._postOrbitJob(cam);
this.pendingSyncResolvers.set(gen, resolve);
});
}
onOrbitWorkerMessage(msg){
this.workerBusy = false;
const meta = this.pendingMeta.get(msg.gen);
this.pendingMeta.delete(msg.gen);
msg.builtLog2PixelSize = meta ? meta.log2Px : this.cam.log2PixelSize;
const syncResolve = this.pendingSyncResolvers.get(msg.gen);
if(syncResolve){
this.pendingSyncResolvers.delete(msg.gen);
syncResolve(msg);
}
if(msg.fractal === this.cam.fractal && msg.gen >=(this.activeRef ? this.activeRef.gen : 0)){
this.activeRef = msg;
this.renderer?.uploadReference?.(msg);
if(!this.autopilotLocked){
this.sampleIndex = 0;
}
this.needsRender = true;
}
if(this.dirtyOrbit && usesReferenceOrbit2D(this.cam.fractal)){
this.requestOrbit();
}
}
stepFractal(delta){
if(is3DFractal(this.cam.fractal)){
const minId = FRACTAL_MANDELBULB;
const count = FRACTALS.length - minId;
const idx =((this.cam.fractal - minId + delta) % count + count) % count;
this.switchToFractal(minId + idx);
} else{
const count = FRACTAL_MANDELBULB;
const idx =((this.cam.fractal + delta) % count + count) % count;
this.switchToFractal(idx);
}
}
switchToFractal(type){
if(is3DFractal(type)){
this.last3D = type;
} else{
this.last2D = type;
}
this.autopilot = false;
this.autopilotLocked = false;
this.steerVx = 0.0;
this.steerVy = 0.0;
this.autopilotTick = 0;
this.heldKeys = 0;
this.flyFwdVel = 0.0;
this.flyRightVel = 0.0;
this.flyUpVel = 0.0;
this.cam.reset(type, this.canvas.height);
this.activeRef = null;
this.dirtyOrbit = usesReferenceOrbit2D(type);
this.sampleIndex = 0;
this.needsRender = true;
this.motionFrames = 0;
if(this.dirtyOrbit){
this.requestOrbit();
}
this.syncHUD();
this.updateTelemetry(true);
const activeBtn = this.fractalButtons.get(type);
if(activeBtn && is3DFractal(type) && typeof activeBtn.scrollIntoView === 'function'){
activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest'});
}
if(type >= 14 && this.renderer?.ensureFractalReady){
return this.renderer.ensureFractalReady(type).then(() =>{
this.sampleIndex = 0;
this.needsRender = true;
});
}
}
toggleAutoDive(){
this.autopilot = !this.autopilot;
this.autopilotLocked = false;
this.steerVx = 0.0;
this.steerVy = 0.0;
this.autopilotTick = 0;
this.cam.cam3d.autoYawVel = 0.0;
this.cam.cam3d.autoPitchVel = 0.0;
this.sampleIndex = 0;
this.needsRender = true;
this.syncHUD();
}
toggleRelief(){
if(is3DFractal(this.cam.fractal)) return;
this.cam.relief2D = !this.cam.relief2D;
this.markCameraMoved(false);
this.syncHUD();
}
cycleMaterial(){
if(!is3DFractal(this.cam.fractal)) return;
const n = MATERIAL_NAMES.length;
this.cam.cam3d.materialId =(((this.cam.cam3d.materialId | 0) + 1) % n + n) % n;
this.markCameraMoved(false);
this.syncHUD();
this.showToast(`Material: ${MATERIAL_NAMES[this.cam.cam3d.materialId]}`, 1400);
}
toggleBokeh(){
if(!is3DFractal(this.cam.fractal)) return;
this.cam.cam3d.enableDof = !this.cam.cam3d.enableDof;
this.markCameraMoved(false);
this.syncHUD();
}
cyclePalette(){
this.cam.paletteId =(this.cam.paletteId + 1) & 7;
this.markCameraMoved(false);
this.syncHUD();
}
toggleBloom(){
this.cam.enableBloom = !this.cam.enableBloom;
this.needsRender = true;
this.syncHUD();
}
toggleHUD(){
this.hudVisible = !this.hudVisible;
this.syncHUD();
}
async export4KSnapshot(){
if(this.exporting) return;
if(!is3DFractal(this.cam.fractal) && this.cam.fractal !== FRACTAL_NOVA && !this.activeRef){
this.showToast('Waiting for reference orbit before 4K export.', 2500);
return;
}
this.exporting = true;
this.btnSave4K.classList.add('is-busy');
this.showToast('Rendering 4K PNG (0/16 tiles)...', 0);
try{
const filename = await this.renderer.export4KPNG(this.cam, this.activeRef,(_pct, done, total) =>{
this.showToast(`Rendering 4K PNG (${done}/${total} tiles)...`, 0);
});
this.showToast(`Saved ${filename} (3840x2160)`, 3600);
} catch(err){
this.showToast(`Export failed: ${err.message || err}`, 4000);
} finally{
this.exporting = false;
this.btnSave4K.classList.remove('is-busy');
this.needsRender = true;
}
}
handleWheel(e, px, py){
const w = Math.max(1, this.canvas.width);
const h = Math.max(1, this.canvas.height);
let dyNorm;
if(e.ctrlKey){
dyNorm = e.deltaY * 0.14;
} else if(e.deltaMode === 1){
dyNorm = e.deltaY * 1.2;
} else{
dyNorm = e.deltaY * 0.05;
}
if(Math.abs(dyNorm) < 1e-4) return;
if(is3DFractal(this.cam.fractal)){
const ndcX = 2.0 *(px / w) - 1.0;
const ndcY = 1.0 - 2.0 *(py / h);
const aspect = w / h;
const amount = clamp(-dyNorm * 0.16, -0.38, 0.30);
const mit = effective3DMaxIter(this.cam.fractal, this.cam.cam3d, this.cam.iterScale);
this.cam.cam3d.zoomTowardsRay(ndcX, ndcY, aspect, amount, this.cam.fractal, mit);
this.markCameraMoved(false);
return;
}
this.autopilotLocked = false;
const deltaLog2 = clamp(dyNorm * 0.14, -1.5, 1.5);
this.cam.zoomAtPixel(px - 0.5 * w, py - 0.5 * h, deltaLog2);
this.markCameraMoved(true);
}
handlePinch(ratio, px, py){
const w = Math.max(1, this.canvas.width);
const h = Math.max(1, this.canvas.height);
if(is3DFractal(this.cam.fractal)){
const ndcX = 2.0 *(px / w) - 1.0;
const ndcY = 1.0 - 2.0 *(py / h);
const aspect = w / h;
const amount = clamp((ratio - 1.0) * 1.4, -0.40, 0.32);
const mit = effective3DMaxIter(this.cam.fractal, this.cam.cam3d, this.cam.iterScale);
this.cam.cam3d.zoomTowardsRay(ndcX, ndcY, aspect, amount, this.cam.fractal, mit);
this.markCameraMoved(false);
return;
}
this.autopilotLocked = false;
const deltaLog2 = clamp(-Math.log2(ratio), -1.5, 1.5);
this.cam.zoomAtPixel(px - 0.5 * w, py - 0.5 * h, deltaLog2);
this.markCameraMoved(true);
}
handleDoubleClick(px, py){
const w = Math.max(1, this.canvas.width);
const h = Math.max(1, this.canvas.height);
if(is3DFractal(this.cam.fractal)){
const ndcX = 2.0 *(px / w) - 1.0;
const ndcY = 1.0 - 2.0 *(py / h);
const aspect = w / h;
const mit = effective3DMaxIter(this.cam.fractal, this.cam.cam3d, this.cam.iterScale);
if(this.cam.cam3d.focusOnRay(ndcX, ndcY, aspect, this.cam.fractal, mit)){
this.markCameraMoved(false);
}
return;
}
this.autopilotLocked = false;
this.cam.zoomAtPixel(px - 0.5 * w, py - 0.5 * h, -2.0);
this.markCameraMoved(true);
}
handleDrag(dx, dy, isRight){
const rect = this.canvas.getBoundingClientRect();
const dpr = this.canvas.width / Math.max(1, rect.width);
if(is3DFractal(this.cam.fractal)){
const c3 = this.cam.cam3d;
const mit = effective3DMaxIter(this.cam.fractal, c3, this.cam.iterScale);
if(isRight){
if(this.cam.fractal >= 14){
const ex = EXTRA_3D_BY_ID.get(this.cam.fractal);
if(ex){
c3.extraParam = clamp(
c3.extraParam + dx *(ex.paramMax - ex.paramMin) * 0.0025,
ex.paramMin,
ex.paramMax
);
this.showToast(`${ex.paramLabel}: ${c3.extraParam.toFixed(2)}`, 1400);
}
} else if(this.cam.fractal === FRACTAL_MANDELBULB){
c3.bulbPower = clamp(c3.bulbPower + dx * 0.02, 2.0, 14.0);
} else if(this.cam.fractal === FRACTAL_MANDELBOX){
c3.boxScale = clamp(c3.boxScale + dx * 0.005, -3.2, -1.35);
} else if(this.cam.fractal === FRACTAL_KLEINIAN){
c3.kleinCSize[0] = clamp(c3.kleinCSize[0] + dx * 0.002, 0.65, 1.25);
c3.kleinCSize[2] = c3.kleinCSize[0];
c3.kleinR = clamp(c3.kleinR - dy * 0.002, 0.72, 1.35);
} else if(this.cam.fractal === FRACTAL_MENGER_KIFS){
c3.mengerRot[0] = clamp(c3.mengerRot[0] + dx * 0.004, -1.2, 1.2);
c3.mengerRot[1] = clamp(c3.mengerRot[1] + dy * 0.004, -1.2, 1.2);
} else if(this.cam.fractal === FRACTAL_JULIABULB){
c3.juliabulbC[0] = clamp(c3.juliabulbC[0] + dx * 0.003, -1.1, 1.1);
c3.juliabulbC[1] = clamp(c3.juliabulbC[1] - dy * 0.003, -1.1, 1.1);
} else{
c3.quatC[0] = clamp(c3.quatC[0] + dx * 0.003, -1.2, 1.2);
c3.quatC[1] = clamp(c3.quatC[1] - dy * 0.003, -1.2, 1.2);
}
c3.surfaceDE = Math.max(1e-10, cpuEval3DDE(this.cam.fractal, c3.eye[0], c3.eye[1], c3.eye[2], c3, mit));
} else{
c3.orbitAroundPivot(-dx * 0.006, dy * 0.006, this.cam.fractal, mit);
}
this.markCameraMoved(false);
return;
}
this.autopilotLocked = false;
if(isRight &&(this.cam.fractal === FRACTAL_JULIA || this.cam.fractal === FRACTAL_PHOENIX || this.cam.fractal === FRACTAL_NOVA)){
let[jr, ji] = this.cam.getJuliaParamsFloat();
jr += dx * 0.002;
ji -= dy * 0.002;
if(this.cam.fractal === FRACTAL_NOVA){
jr = clamp(jr, 0.3, 1.9);
ji = clamp(ji, -0.7, 0.7);
}
this.cam.setJuliaParams(jr, ji);
this.markCameraMoved(true);
return;
}
this.cam.panPixels(dx * dpr, dy * dpr);
this.markCameraMoved(true);
}
handleKeyDown(e){
if(e.metaKey || e.ctrlKey || e.altKey) return;
const key = e.key;
const ch = key.length === 1 ? key.toLowerCase() : '';
const is3d = is3DFractal(this.cam.fractal);
if(key === 'Tab'){
e.preventDefault();
this.switchToFractal(is3d ? this.last2D : this.last3D);
return;
}
if(ch >= '1' && ch <= '8'){
const idx = parseInt(ch, 10) - 1;
if(is3d){
if(idx < 6) this.switchToFractal(FRACTAL_MANDELBULB + idx);
} else{
if(idx < 8) this.switchToFractal(idx);
}
return;
}
if(key === ' ' || e.code === 'Space'){
e.preventDefault();
if(!e.repeat) this.toggleAutoDive();
return;
}
if(ch === 'h'){ this.toggleHUD(); return;}
if(ch === 'b'){ this.toggleBloom(); return;}
if(ch === 'c'){ this.cyclePalette(); return;}
if(ch === 'r'){ this.switchToFractal(this.cam.fractal); return;}
if(ch === 'p'){ if(!e.repeat) this.export4KSnapshot(); return;}
if(ch === 'u'){ if(!e.repeat) this.shareScene(); return;}
if(ch === 't'){ if(!e.repeat) this.toggleTimeline(); return;}
if(ch === 'k'){ if(!e.repeat) this.addKeyframe(); return;}
if(ch === 'v'){ if(!e.repeat) this.exportTimelineVideoFlow(); return;}
if(ch === 'm' && is3d){ this.cycleMaterial(); return;}
if(ch === 'f' && is3d){ this.toggleBokeh(); return;}
if(ch === 'l' && !is3d){ this.toggleRelief(); return;}
if(ch === ','){ this.stepFractal(-1); return;}
if(ch === '.'){ this.stepFractal(1); return;}
if(ch === '=' || ch === '+'){
this.cam.iterScale = Math.min(16.0, this.cam.iterScale * 1.25);
this.markCameraMoved(true);
return;
}
if(ch === '-'){
this.cam.iterScale = Math.max(0.25, this.cam.iterScale / 1.25);
this.markCameraMoved(true);
return;
}
if(ch === ']'){
this.cam.exposure = Math.min(4.0, this.cam.exposure * 1.15);
this.needsRender = true;
return;
}
if(ch === '['){
this.cam.exposure = Math.max(0.25, this.cam.exposure / 1.15);
this.needsRender = true;
return;
}
if(is3d){
if(ch === 'w' || key === 'ArrowUp') this.heldKeys |= KEY_FWD;
if(ch === 's' || key === 'ArrowDown') this.heldKeys |= KEY_BACK;
if(ch === 'a' || key === 'ArrowLeft') this.heldKeys |= KEY_LEFT;
if(ch === 'd' || key === 'ArrowRight') this.heldKeys |= KEY_RIGHT;
if(ch === 'x') this.heldKeys |= KEY_UP;
if(ch === 'z') this.heldKeys |= KEY_DOWN;
if(key.startsWith('Arrow')) e.preventDefault();
return;
}
if(ch === 'd'){
this.extraFlags ^= FLAG_DISABLE_DE;
this.markCameraMoved(false);
} else if(key.startsWith('Arrow')){
e.preventDefault();
this.autopilotLocked = false;
const step = 0.08 * this.canvas.height;
if(key === 'ArrowLeft') this.cam.panPixels(step, 0);
if(key === 'ArrowRight') this.cam.panPixels(-step, 0);
if(key === 'ArrowUp') this.cam.panPixels(0, step);
if(key === 'ArrowDown') this.cam.panPixels(0, -step);
this.markCameraMoved(true);
}
}
handleKeyUp(e){
const key = e.key;
const ch = key.length === 1 ? key.toLowerCase() : '';
if(ch === 'w' || key === 'ArrowUp') this.heldKeys &= ~KEY_FWD;
if(ch === 's' || key === 'ArrowDown') this.heldKeys &= ~KEY_BACK;
if(ch === 'a' || key === 'ArrowLeft') this.heldKeys &= ~KEY_LEFT;
if(ch === 'd' || key === 'ArrowRight') this.heldKeys &= ~KEY_RIGHT;
if(ch === 'x') this.heldKeys &= ~KEY_UP;
if(ch === 'z') this.heldKeys &= ~KEY_DOWN;
}
stepSmooth3DFlight(dtFrames){
if(!is3DFractal(this.cam.fractal)) return false;
const tf =((this.heldKeys & KEY_FWD) ? 1.0 : 0.0) -((this.heldKeys & KEY_BACK) ? 1.0 : 0.0);
const tr =((this.heldKeys & KEY_RIGHT) ? 1.0 : 0.0) -((this.heldKeys & KEY_LEFT) ? 1.0 : 0.0);
const tu =((this.heldKeys & KEY_UP) ? 1.0 : 0.0) -((this.heldKeys & KEY_DOWN) ? 1.0 : 0.0);
const decay = Math.pow(0.72, dtFrames);
const blend = 1.0 - decay;
this.flyFwdVel = decay * this.flyFwdVel + blend * tf;
this.flyRightVel = decay * this.flyRightVel + blend * tr;
this.flyUpVel = decay * this.flyUpVel + blend * tu;
const speed = Math.abs(this.flyFwdVel) + Math.abs(this.flyRightVel) + Math.abs(this.flyUpVel);
if(speed < 0.004){
this.flyFwdVel = this.flyRightVel = this.flyUpVel = 0.0;
return false;
}
const mit = effective3DMaxIter(this.cam.fractal, this.cam.cam3d, this.cam.iterScale);
this.cam.cam3d.flySafe(
this.flyFwdVel * 0.22 * dtFrames,
this.flyRightVel * 0.22 * dtFrames,
this.flyUpVel * 0.22 * dtFrames,
this.cam.fractal,
mit
);
this.sampleIndex = 0;
this.needsRender = true;
return true;
}
stepAutopilot(dtFrames){
const w = this.canvas.width;
const h = this.canvas.height;
if(is3DFractal(this.cam.fractal)){
if(!this.autopilot) return;
const mit = effective3DMaxIter(this.cam.fractal, this.cam.cam3d, this.cam.iterScale);
const steps = clamp(Math.round(dtFrames), 1, 3);
for(let i = 0; i < steps; ++i){
this.cam.cam3d.stepAutopilot3D(this.cam.fractal, mit, this.autopilotTick++);
}
this.sampleIndex = 0;
this.needsRender = true;
return;
}
if(!this.autopilot) return;
if(this.cam.fractal !== FRACTAL_NOVA && !this.activeRef) return;
const zoomStep = -0.045 * dtFrames;
if(this.autopilotLocked){
if((this.autopilotTick % 90) === 0){
const tgt = findBoundarySteeringTarget2D(this.cam, this.activeRef, w, h);
if(tgt.found && Math.hypot(tgt.dxPx, tgt.dyPx) > 0.08 * Math.min(w, h)){
this.autopilotLocked = false;
this.steerVx = -tgt.dxPx * 0.085;
this.steerVy = -tgt.dyPx * 0.085;
}
}
this.cam.zoomAtPixel(0.0, 0.0, zoomStep);
} else{
if((this.autopilotTick % 6) === 0){
const tgt = findBoundarySteeringTarget2D(this.cam, this.activeRef, w, h);
if(tgt.found){
const dist = Math.hypot(tgt.dxPx, tgt.dyPx);
if(dist < 10.0 && this.autopilotTick >= 18){
this.cam.panPixels(-tgt.dxPx, -tgt.dyPx);
this.steerVx = 0.0;
this.steerVy = 0.0;
this.autopilotLocked = true;
if(usesReferenceOrbit2D(this.cam.fractal)) this.dirtyOrbit = true;
} else{
this.steerVx = 0.72 * this.steerVx + 0.28 *(-tgt.dxPx * 0.085);
this.steerVy = 0.72 * this.steerVy + 0.28 *(-tgt.dyPx * 0.085);
}
}
}
if(!this.autopilotLocked){
this.cam.panPixels(this.steerVx * dtFrames, this.steerVy * dtFrames);
}
this.cam.zoomAtPixel(0.0, 0.0, zoomStep);
}
++this.autopilotTick;
this.sampleIndex = 0;
this.needsRender = true;
if(usesReferenceOrbit2D(this.cam.fractal) && !this.workerBusy && this.activeRef){
const dlog2 = Math.abs(this.cam.log2PixelSize -(this.activeRef.builtLog2PixelSize ?? this.cam.log2PixelSize));
const off = this.cam.computeViewOffsetFE(this.activeRef);
const offMagLog2 = Math.max(
off.reM === 0 ? -1e9 : Math.log2(Math.abs(off.reM)) + off.reE,
off.imM === 0 ? -1e9 : Math.log2(Math.abs(off.imM)) + off.imE
);
const threshLog2 = this.cam.log2PixelSize + Math.log2(0.18 * Math.min(w, h));
if(dlog2 > 2.0 || offMagLog2 > threshLog2){
this.dirtyOrbit = true;
}
}
}
async shareScene(){
const hash = encodeSceneToHash(this.cam, this.extraFlags);
try{
history.replaceState(null, '', hash);
} catch(_){
window.location.hash = hash;
}
try{
if(navigator.clipboard && typeof navigator.clipboard.writeText === 'function'){
await navigator.clipboard.writeText(window.location.href);
this.showToast('Scene link copied', 2600);
return hash;
}
} catch(_){
}
this.showToast('Scene link copied', 2600);
return hash;
}
toggleTimeline(forceOpen = null){
this.timelineOpen = forceOpen !== null ? Boolean(forceOpen) : !this.timelineOpen;
this.syncHUD();
}
renderTimelineChips(){
this.timelineChips.innerHTML = '';
const kfs = this.timeline ? this.timeline.getKeyframes() :[];
for(let i = 0; i < kfs.length; i++){
const chip = document.createElement('button');
chip.type = 'button';
chip.className = 'ctrl-btn kf-chip';
if(i === this.activeKeyframeIdx) chip.classList.add('is-active');
chip.textContent = kfs[i].label || `KF ${i + 1}`;
chip.addEventListener('click',() =>{
if(!this.timeline) return;
this.stopTimelinePlay();
this.activeKeyframeIdx = i;
this.timeline.applyKeyframe(i, this.cam);
if(is3DFractal(this.cam.fractal)){
this.last3D = this.cam.fractal;
} else{
this.last2D = this.cam.fractal;
this.activeRef = null;
this.dirtyOrbit = usesReferenceOrbit2D(this.cam.fractal);
if(this.dirtyOrbit) this.requestOrbit();
}
this.markCameraMoved(false);
this.renderTimelineChips();
this.syncHUD();
this.updateTelemetry(true);
});
this.timelineChips.appendChild(chip);
}
}
async addKeyframe(label = ''){
const tl = await this._ensureTimeline();
const idx = tl.addKeyframe(this.cam, label);
this.activeKeyframeIdx = idx;
if(!this.timelineOpen){
this.timelineOpen = true;
}
this.renderTimelineChips();
this.syncHUD();
this.showToast(`Keyframe ${idx + 1} added`, 2000);
return idx;
}
cycleTimelineDuration(){
this.timelineDurationIdx =(this.timelineDurationIdx + 1) % TIMELINE_DURATIONS.length;
this.syncHUD();
}
stopTimelinePlay(){
if(!this.timelinePlaying) return;
this.timelinePlaying = false;
this.syncHUD();
}
toggleTimelinePlay(){
if(this.timelinePlaying){
this.stopTimelinePlay();
return;
}
if(!this.timeline || this.timeline.getKeyframes().length < 2){
this.showToast('Add at least 2 keyframes to play', 2400);
return;
}
this.autopilot = false;
this.timelinePlaying = true;
this.timelinePlayStart = performance.now();
this.needsRender = true;
this.syncHUD();
}
clearTimeline(){
this.stopTimelinePlay();
if(this.timeline) this.timeline.clear();
this.activeKeyframeIdx = -1;
this.renderTimelineChips();
this.syncHUD();
this.showToast('Timeline cleared', 2000);
}
async exportTimelineVideoFlow(opts ={}){
if(this.exporting) return null;
const tl = await this._ensureTimeline();
if(tl.getKeyframes().length === 0){
this.showToast('Add at least 1 keyframe before exporting', 2600);
return null;
}
this.stopTimelinePlay();
this.exporting = true;
this.btnTlExport.classList.add('is-busy');
const dur = opts.durationSec ?? TIMELINE_DURATIONS[this.timelineDurationIdx];
this.showToast('Exporting WebM video...', 0);
try{
const res = await this.timelineMod.exportTimelineVideo({
timeline: tl,
renderer: this.renderer,
cam: this.cam,
requestOrbitSync:(c) => this.requestOrbitSync(c),
durationSec: dur,
fps: opts.fps ?? 30,
width: opts.width,
height: opts.height,
onProgress:(_pct, done, total) =>{
this.showToast(`Exporting WebM (${done}/${total})...`, 0);
},
});
if(usesReferenceOrbit2D(this.cam.fractal)){
this.dirtyOrbit = true;
this.requestOrbit();
}
this.showToast(`Saved ${res.filename} (${(res.bytes / 1024).toFixed(0)} KB)`, 3800);
return res;
} catch(err){
this.showToast(`Video export failed: ${err.message || err}`, 4000);
throw err;
} finally{
this.exporting = false;
this.btnTlExport.classList.remove('is-busy');
this.sampleIndex = 0;
this.needsRender = true;
}
}
_installDiagnosticHook(){
window.__FRACTOL__ ={
readyPromise: this.readyPromise,
fractalCount: FRACTALS.length,
getState:() =>{
const tel = this.renderer?.getTelemetry?.() || null;
return{
ready: this.ready,
backend: tel?.backend || null,
adapterName: tel?.adapterName || '',
hasTimestampQuery: Boolean(tel?.hasTimestampQuery),
fractal: this.cam.fractal,
fractalCount: FRACTALS.length,
is3D: is3DFractal(this.cam.fractal),
log2PixelSize: this.cam.log2PixelSize,
fracBits: this.cam.fracBits,
paletteId: this.cam.paletteId,
exposure: this.cam.exposure,
sampleIndex: this.sampleIndex,
activeRefEngine: this.activeRef?.engine || null,
blaType: this.activeRef?.blaType || 0,
canvasWidth: this.canvas.width,
canvasHeight: this.canvas.height,
keyframes: this.timeline ? this.timeline.getKeyframes().length : 0,
hash: encodeSceneToHash(this.cam, this.extraFlags),
telemetry: tel,
};
},
selectFractal:(id) =>{
return this.switchToFractal(id | 0);
},
setMaterial:(id) =>{
const n = MATERIAL_NAMES.length;
this.cam.cam3d.materialId =((id | 0) % n + n) % n;
this.sampleIndex = 0;
this.needsRender = true;
this.syncHUD();
this.updateTelemetry(true);
},
switchToFractal: async(id) =>{
const fid = id | 0;
const p = this.switchToFractal(fid);
if(p && typeof p.then === 'function') await p;
if(fid >= 14 && this.renderer?.ensureFractalReady){
await this.renderer.ensureFractalReady(fid);
}
},
setDeepZoom2D: async(reStr, imStr, log2Px, fracBits) =>{
const fb = Math.max(128,(fracBits | 0) || Math.ceil(-log2Px) + 96);
this.cam.fracBits = fb;
this.cam.log2PixelSize = Number(log2Px);
this.cam.centerReBig = parseDecimalToBigFixed(reStr, fb);
this.cam.centerImBig = parseDecimalToBigFixed(imStr, fb);
this.activeRef = null;
this.markCameraMoved(true);
if(usesReferenceOrbit2D(this.cam.fractal)){
await this.requestOrbitSync(this.cam);
}
this.syncHUD();
this.updateTelemetry(true);
},
encodeHash:() => encodeSceneToHash(this.cam, this.extraFlags),
decodeHash:(h) =>{
const dec = decodeSceneFromHash(h, this.cam);
if(dec.ok){
this.extraFlags = dec.extraFlags | 0;
if(is3DFractal(dec.fractal)){
this.last3D = dec.fractal;
} else{
this.last2D = dec.fractal;
}
this.activeRef = null;
this.dirtyOrbit = usesReferenceOrbit2D(dec.fractal);
if(this.dirtyOrbit) this.requestOrbit();
if(dec.fractal >= 14 && this.renderer?.ensureFractalReady){
this.renderer.ensureFractalReady(dec.fractal).then(() =>{
this.sampleIndex = 0;
this.needsRender = true;
});
}
this.markCameraMoved(false);
this.syncHUD();
this.updateTelemetry(true);
}
return dec;
},
addKeyframe:() => this.addKeyframe(),
getKeyframes:() =>(this.timeline ? this.timeline.getKeyframes() :[]),
exportVideoTest:(opts ={}) => this.exportTimelineVideoFlow(opts),
simulateDeviceLost:() => this.fallbackToWebGL2('simulated device lost'),
clearFrameHistory:() =>{ this.frameHistory.length = 0;},
getFrameHistory:() => this.frameHistory.slice(),
};
}
syncHUD(){
const is3d = is3DFractal(this.cam.fractal);
this.topChrome?.classList.toggle('hidden', !this.hudVisible);
this.bottomWrap?.classList.toggle('hidden', !this.hudVisible);
this.btnRestoreHud.classList.toggle('hidden', this.hudVisible);
this.timelineDrawer.classList.toggle('hidden', !this.timelineOpen);
this.btnTimeline.classList.toggle('is-active', this.timelineOpen);
this.btnTimeline.setAttribute('aria-pressed', String(this.timelineOpen));
this.btnTlDur.textContent = `${TIMELINE_DURATIONS[this.timelineDurationIdx]}s`;
this.btnTlPlay.textContent = this.timelinePlaying ? 'Stop' : 'Play';
this.btnTlPlay.classList.toggle('is-active', this.timelinePlaying);
this.btnMode2D.classList.toggle('is-active-2d', !is3d);
this.btnMode3D.classList.toggle('is-active-3d', is3d);
this.btnMode2D.setAttribute('aria-pressed', String(!is3d));
this.btnMode3D.setAttribute('aria-pressed', String(is3d));
this.fractalList2D.classList.toggle('hidden', is3d);
this.fractal3DWrap?.classList.toggle('hidden', !is3d);
this.fractalList3D.classList.toggle('hidden', !is3d);
for(const[id, btn] of this.fractalButtons.entries()){
const active = id === this.cam.fractal;
btn.classList.toggle('is-active-3d', active && is3d);
btn.classList.toggle('is-active-2d', active && !is3d);
}
this.btnRelief.classList.toggle('hidden', is3d);
this.btnMaterial.classList.toggle('hidden', !is3d);
this.btnBokeh.classList.toggle('hidden', !is3d);
const reliefOn = !is3d && this.cam.relief2D;
const bokehOn = is3d && this.cam.cam3d.enableDof;
this.btnAutoDive.classList.toggle('is-active', this.autopilot);
this.btnAutoDive.setAttribute('aria-pressed', String(this.autopilot));
this.btnRelief.classList.toggle('is-active', reliefOn);
this.btnRelief.setAttribute('aria-pressed', String(reliefOn));
this.btnBokeh.classList.toggle('is-active', bokehOn);
this.btnBokeh.setAttribute('aria-pressed', String(bokehOn));
this.btnBloom.classList.toggle('is-active', this.cam.enableBloom);
this.btnBloom.setAttribute('aria-pressed', String(this.cam.enableBloom));
const matIdx =((this.cam.cam3d.materialId | 0) % MATERIAL_NAMES.length + MATERIAL_NAMES.length) % MATERIAL_NAMES.length;
if(this.matLabel) this.matLabel.textContent = MATERIAL_SHORT[matIdx];
const matTip = `Material: ${MATERIAL_NAMES[matIdx]} (M)`;
if(this._hintTips?.has(this.btnMaterial)) this._hintTips.get(this.btnMaterial).textContent = matTip;
else this.btnMaterial.title = matTip;
const palIdx = this.cam.paletteId & 7;
if(this.paletteSwatch) this.paletteSwatch.style.background = PALETTE_SWATCHES[palIdx];
const palTip = `Palette: ${PALETTE_NAMES[palIdx]} (C)`;
if(this._hintTips?.has(this.btnPalette)) this._hintTips.get(this.btnPalette).textContent = palTip;
else this.btnPalette.title = palTip;
const meta = FRACTALS[this.cam.fractal];
const parts = is3d
?['Left-drag orbit', 'Scroll zoom to cursor', 'Double-click focus', 'WASD / ZX fly']
:['Left-drag pan', 'Scroll zoom to cursor', 'Double-click 4x dive', 'Arrows pan'];
if(meta && meta.rightDragHint){
parts.push(meta.rightDragHint);
}
this.hudHint.innerHTML = parts
.map((p) => `<span>${p}</span>`)
.join('<span class="hairline-v"></span>');
}
updateTelemetry(force = false){
if(!this.renderer) return;
if(!force &&(this.frameCounter % 6) !== 0) return;
const tel = this.renderer.getTelemetry ? this.renderer.getTelemetry() :{
backend: 'WebGL2',
hasTimestampQuery: false,
lastGpuMs: this.renderer.lastFrameMs || 0,
smoothFrameMs: this.renderer.smoothFrameMs || 0,
sampleCount: this.renderer.sampleCount || 0,
usingScaledFP32: this.renderer.usingScaledFP32,
usingDeep3D: this.renderer.usingDeep3D,
blaType: 0,
};
const meta = FRACTALS[this.cam.fractal];
const is3d = is3DFractal(this.cam.fractal);
const fname = meta ? meta.name : 'Fractal';
const pname = PALETTE_NAMES[this.cam.paletteId & 7];
this.hudTitle.textContent = fname;
this.hudModePill.classList.toggle('is-3d', is3d);
this.hudModePill.classList.toggle('is-2d', !is3d);
const isWebGPU = tel.backend === 'WebGPU';
this.hudBackendPill.textContent = isWebGPU
?(tel.hasTimestampQuery ? 'WebGPU HW' : 'WebGPU')
: 'WebGL2';
this.hudBackendPill.classList.toggle('is-webgpu', isWebGPU);
if(is3d){
const zm = this.cam.cam3d.approxZoom();
const modeText = this.autopilot
?(this.cam.cam3d.autoPullback ? 'Auto-Arc' : 'Auto-Dive')
:(tel.usingDeep3D ? '3D FP64' : '3D PBR');
this.hudModePill.textContent = modeText;
this.statZoom.textContent = `${zm.toFixed(1)}x`;
this.statDepthLabel.textContent = 'DE';
this.statDepth.textContent = this.cam.cam3d.surfaceDE.toExponential(2);
const matIdx =((this.cam.cam3d.materialId | 0) % MATERIAL_NAMES.length + MATERIAL_NAMES.length) % MATERIAL_NAMES.length;
this.statLook.textContent = `${MATERIAL_NAMES[matIdx]} / ${pname}`;
document.title = `Fractol v3 — ${fname} (${zm.toFixed(1)}x)`;
} else{
const zoomStr = this.cam.zoomDisplayString(this.canvas.height);
const hasWasmBla = this.activeRef && this.activeRef.engine === 'wasm-simd' &&(this.activeRef.blaType || 0) > 0;
const modeText = this.autopilot
? 'Auto-Dive'
:(this.cam.fractal === FRACTAL_NOVA
? 'DF32 Nova'
:(hasWasmBla
? 'WASM BLA'
:(tel.usingScaledFP32 ? 'BigInt Deep' : 'FP32')));
this.hudModePill.textContent = modeText;
this.statZoom.textContent = zoomStr;
this.statDepthLabel.textContent = 'Precision';
this.statDepth.textContent = `${this.cam.fracBits}-bit`;
this.statLook.textContent = pname;
document.title = `Fractol v3 — ${fname} (${zoomStr})`;
}
const displayMs =(tel.hasTimestampQuery && tel.lastGpuMs > 0)
? tel.lastGpuMs
: tel.smoothFrameMs;
this.statTime.textContent = `${displayMs.toFixed(1)} ms`;
this.statSpp.textContent = `${tel.sampleCount} spp`;
}
loop(now){
requestAnimationFrame((t) => this.loop(t));
if(this.exporting || !this.renderer) return;
const dt = Math.min(0.05, Math.max(0.001,(now - this.lastFrameTime) / 1000.0));
this.lastFrameTime = now;
const dtFrames = clamp(dt * 120.0, 0.25, 3.0);
if(this.timelinePlaying){
const durSec = TIMELINE_DURATIONS[this.timelineDurationIdx];
const tNorm = clamp((now - this.timelinePlayStart) /(durSec * 1000.0), 0.0, 1.0);
const prevFrac = this.cam.fractal;
this.timeline.sampleAt(tNorm, this.cam);
if(this.cam.fractal !== prevFrac){
this.activeRef = null;
if(usesReferenceOrbit2D(this.cam.fractal)) this.dirtyOrbit = true;
this.syncHUD();
} else if(usesReferenceOrbit2D(this.cam.fractal) && !this.workerBusy && this.activeRef){
const w = Math.max(1, this.canvas.width);
const h = Math.max(1, this.canvas.height);
const dlog2 = Math.abs(this.cam.log2PixelSize -(this.activeRef.builtLog2PixelSize ?? this.cam.log2PixelSize));
const off = this.cam.computeViewOffsetFE(this.activeRef);
const offMagLog2 = Math.max(
off.reM === 0 ? -1e9 : Math.log2(Math.abs(off.reM)) + off.reE,
off.imM === 0 ? -1e9 : Math.log2(Math.abs(off.imM)) + off.imE
);
const threshLog2 = this.cam.log2PixelSize + Math.log2(0.18 * Math.min(w, h));
if(dlog2 > 2.0 || offMagLog2 > threshLog2){
this.dirtyOrbit = true;
}
}
this.sampleIndex = 0;
this.needsRender = true;
if(tNorm >= 1.0){
this.stopTimelinePlay();
}
}
const is3d = is3DFractal(this.cam.fractal);
if(!is3d && this.dirtyOrbit && !this.workerBusy){
this.requestOrbit();
}
const flying = this.stepSmooth3DFlight(dtFrames);
if(this.autopilot){
this.stepAutopilot(dtFrames);
}
const inMotion = this.autopilot || flying || this.motionFrames > 0 || this.timelinePlaying;
if(this.motionFrames > 0){
--this.motionFrames;
this.needsRender = true;
this.sampleIndex = 0;
}
const tel = this.renderer.getTelemetry ? this.renderer.getTelemetry() :{
hasTimestampQuery: false,
lastGpuMs: this.renderer.lastFrameMs || 0,
smoothFrameMs: this.renderer.smoothFrameMs || 0,
};
let targetSpp = MAX_PROGRESSIVE_SAMPLES;
if(tel.smoothFrameMs >= 400.0) targetSpp = 1;
else if(tel.smoothFrameMs >= 100.0) targetSpp = 4;
else if(tel.smoothFrameMs >= 25.0) targetSpp = 16;
if(!this.needsRender && !inMotion && this.sampleIndex >= targetSpp){
return;
}
if(!is3d && this.cam.fractal !== FRACTAL_NOVA && !this.activeRef){
return;
}
const measuredMs =(tel.hasTimestampQuery && tel.lastGpuMs > 0) ? tel.lastGpuMs : tel.smoothFrameMs;
const pidScale = inMotion
? this.pid.update(measuredMs, true)
:(this.pid.update(measuredMs, false), 1.0);
const wallT0 = performance.now();
this.renderer.renderFrame(this.cam, this.sampleIndex, 1, this.extraFlags, pidScale);
const wallMs = performance.now() - wallT0;
const telAfter = this.renderer.getTelemetry ? this.renderer.getTelemetry() : tel;
const gpuMs =(telAfter.hasTimestampQuery && telAfter.lastGpuMs > 0)
? telAfter.lastGpuMs
:(telAfter.lastGpuMs > 0 ? telAfter.lastGpuMs : wallMs);
this.frameHistory.push({
gpuMs,
wallMs,
scale: pidScale,
spp: telAfter.sampleCount ??(this.sampleIndex + 1),
backend: telAfter.backend || 'WebGL2',
});
if(this.frameHistory.length > FRAME_HISTORY_LIMIT){
this.frameHistory.shift();
}
if(!inMotion) ++this.sampleIndex;
this.needsRender = false;
++this.frameCounter;
this.updateTelemetry(false);
}
}
window.addEventListener('DOMContentLoaded',() =>{
new FractolApp();
});
