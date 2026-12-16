'use strict';
import{
FLAG_RELIEF_2D,
FLAG_ENABLE_DOF,
FLAG_ENABLE_REFL,
FLAG_ENABLE_BLOOM,
FLAG_DEEP_3D,
FRACTALS,
FRACTAL_NOVA,
FRACTAL_MANDELBOX,
FRACTAL_KLEINIAN,
FRACTAL_MENGER_KIFS,
FRACTAL_JULIABULB,
is3DFractal,
effective3DMaxIter,
splitDoubleDF,
bigFixedToDouble,
bigFixedToDF,
} from './engine.2a25c30c.js';
import{
build2DComputeWGSL,
build3DComputeWGSL,
BLOOM_COMPUTE_WGSL,
POST_RENDER_WGSL,
registerExtra3DWGSL,
hasExtra3DWGSL,
} from './webgpu_shaders.ecc65d73.js';
import{
registerExtra3DCPU,
hasExtra3DCPU,
} from './extra_3d_catalog.6c5b8ad7.js';
const DEG_TO_RAD = Math.PI / 180.0;
function clamp(v, lo, hi){
return v < lo ? lo :(v > hi ? hi : v);
}
function feNorm(m, e){
if(!m || !Number.isFinite(m)) return{ m: 0.0, e: 0};
const neg = m < 0;
const am = neg ? -m : m;
let de = Math.floor(Math.log2(am)) + 1;
let nm = am * Math.pow(2, -de);
if(nm >= 1.0){ nm *= 0.5; de += 1;}
else if(nm < 0.5){ nm *= 2.0; de -= 1;}
return{ m: neg ? -nm : nm, e:(e | 0) + de};
}
function feFromLog2(log2Val){
const eFloor = Math.floor(log2Val);
const frac = log2Val - eFloor;
return feNorm(Math.pow(2, frac - 1.0), eFloor + 1);
}
function feToFloat(a){
if(a.m === 0.0 || a.e < -125) return 0.0;
if(a.e > 127) return a.m < 0 ? -1e38 : 1e38;
return a.m * Math.pow(2, a.e);
}
function align256(n){
return(n + 255) & ~255;
}
export class WebGPUFractalRenderer{
constructor({ canvas, adapter, device, context, format, adapterName, hasTimestampQuery, options}){
this.canvas = canvas;
this.adapter = adapter;
this.device = device;
this.context = context;
this.format = format;
this.adapterName = adapterName;
this.hasTimestampQuery = hasTimestampQuery;
this.options = options ||{};
this._destroyed = false;
this._reinitAttempted = false;
this._reinitInFlight = false;
this.activeRef = null;
this.blaType = 0;
this.blaNumLevels = 0;
this.lastGpuMs = 0.0;
this.lastFrameMs = 0.0;
this.smoothFrameMs = 0.0;
this.sampleCount = 0;
this.usingScaledFP32 = false;
this.usingDeep3D = false;
this.rtW = 0;
this.rtH = 0;
this.bloomW = 0;
this.bloomH = 0;
this.accum =[null, null];
this.bloomA = null;
this.bloomB = null;
this._extra3DLoadPromise = null;
this._initGpuResources();
this._attachDeviceLostHandler(device);
}
static async create(canvas, options ={}){
if(typeof navigator === 'undefined' || !navigator.gpu || !canvas){
return null;
}
try{
const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance'});
if(!adapter) return null;
const hasTimestampQuery = adapter.features.has('timestamp-query');
const requiredFeatures = hasTimestampQuery ?['timestamp-query'] :[];
let adapterInfo = adapter.info;
if(!adapterInfo && typeof adapter.requestAdapterInfo === 'function'){
try{
adapterInfo = await adapter.requestAdapterInfo();
} catch(_){
adapterInfo = null;
}
}
const adapterName =(adapterInfo &&(adapterInfo.description || adapterInfo.device || adapterInfo.vendor))
?[adapterInfo.vendor, adapterInfo.architecture || adapterInfo.device, adapterInfo.description].filter(Boolean).join(' ')
: 'WebGPU Adapter';
const device = await adapter.requestDevice({ requiredFeatures});
if(!device) return null;
const context = canvas.getContext('webgpu');
if(!context){
device.destroy();
return null;
}
const format = navigator.gpu.getPreferredCanvasFormat();
WebGPUFractalRenderer._configureContext(context, device, format);
return new WebGPUFractalRenderer({
canvas,
adapter,
device,
context,
format,
adapterName,
hasTimestampQuery,
options,
});
} catch(_){
return null;
}
}
static _configureContext(context, device, format){
const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC;
try{
context.configure({
device,
format,
usage,
alphaMode: 'opaque',
colorSpace: 'display-p3',
});
} catch(_){
context.configure({
device,
format,
usage,
alphaMode: 'opaque',
});
}
}
_initGpuResources(){
const device = this.device;
this.pipelines2D = new Map();
this.pipelines3D = new Map();
this.bloomPipeline = null;
this.postPipeline = null;
this.postExportPipeline = null;
this.params2DBuf = device.createBuffer({
size: 160,
usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
});
this.params3DBuf = device.createBuffer({
size: 176,
usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
});
this.bloomHorizBuf = device.createBuffer({
size: 32,
usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
});
this.bloomVertBuf = device.createBuffer({
size: 32,
usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
});
this.postParamsBuf = device.createBuffer({
size: 48,
usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
});
this.orbitBufSize = 64;
this.orbitBuf = device.createBuffer({
size: this.orbitBufSize,
usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
});
this.blaBufSize = 64;
this.blaBuf = device.createBuffer({
size: this.blaBufSize,
usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
});
this.blaLevelsBufSize = 32;
this.blaLevelsBuf = device.createBuffer({
size: this.blaLevelsBufSize,
usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
});
this.linearSampler = device.createSampler({
magFilter: 'linear',
minFilter: 'linear',
addressModeU: 'clamp-to-edge',
addressModeV: 'clamp-to-edge',
});
this.bgl2D = device.createBindGroupLayout({
entries:[
{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer:{ type: 'uniform'}},
{ binding: 1, visibility: GPUShaderStage.COMPUTE, texture:{ sampleType: 'float'}},
{ binding: 2, visibility: GPUShaderStage.COMPUTE, storageTexture:{ access: 'write-only', format: 'rgba16float'}},
{ binding: 3, visibility: GPUShaderStage.COMPUTE, buffer:{ type: 'read-only-storage'}},
{ binding: 4, visibility: GPUShaderStage.COMPUTE, buffer:{ type: 'read-only-storage'}},
{ binding: 5, visibility: GPUShaderStage.COMPUTE, buffer:{ type: 'read-only-storage'}},
],
});
this.bgl3D = device.createBindGroupLayout({
entries:[
{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer:{ type: 'uniform'}},
{ binding: 1, visibility: GPUShaderStage.COMPUTE, texture:{ sampleType: 'float'}},
{ binding: 2, visibility: GPUShaderStage.COMPUTE, storageTexture:{ access: 'write-only', format: 'rgba16float'}},
],
});
this.bglBloom = device.createBindGroupLayout({
entries:[
{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer:{ type: 'uniform'}},
{ binding: 1, visibility: GPUShaderStage.COMPUTE, texture:{ sampleType: 'float'}},
{ binding: 2, visibility: GPUShaderStage.COMPUTE, sampler:{ type: 'filtering'}},
{ binding: 3, visibility: GPUShaderStage.COMPUTE, storageTexture:{ access: 'write-only', format: 'rgba16float'}},
],
});
this.bglPost = device.createBindGroupLayout({
entries:[
{ binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer:{ type: 'uniform'}},
{ binding: 1, visibility: GPUShaderStage.FRAGMENT, texture:{ sampleType: 'float'}},
{ binding: 2, visibility: GPUShaderStage.FRAGMENT, texture:{ sampleType: 'float'}},
{ binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler:{ type: 'filtering'}},
],
});
this.querySet = null;
this.resolveBuf = null;
this.tsReadRing =[];
this.tsSlotIdx = 0;
if(this.hasTimestampQuery){
try{
this.querySet = device.createQuerySet({ type: 'timestamp', count: 2});
this.resolveBuf = device.createBuffer({
size: 16,
usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
});
this.tsReadRing =[0, 1].map(() =>({
buf: device.createBuffer({
size: 16,
usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
}),
pending: false,
}));
} catch(_){
this.hasTimestampQuery = false;
this.querySet = null;
}
}
}
_attachDeviceLostHandler(device){
device.lost.then(async(info) =>{
if(this._destroyed || info.reason === 'destroyed') return;
if(this._reinitAttempted || this._reinitInFlight){
this.options.onDeviceLostFallback?.(info.message || 'WebGPU device lost');
return;
}
this._reinitAttempted = true;
this._reinitInFlight = true;
try{
const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance'});
if(!adapter) throw new Error('No WebGPU adapter on recovery');
const hasTS = adapter.features.has('timestamp-query');
const newDevice = await adapter.requestDevice({
requiredFeatures: hasTS ?['timestamp-query'] :[],
});
this.adapter = adapter;
this.device = newDevice;
this.hasTimestampQuery = hasTS;
this.rtW = 0;
this.rtH = 0;
this.bloomW = 0;
this.bloomH = 0;
this.accum =[null, null];
this.bloomA = null;
this.bloomB = null;
WebGPUFractalRenderer._configureContext(this.context, newDevice, this.format);
this._initGpuResources();
if(this.activeRef){
this.uploadReference(this.activeRef);
}
this._attachDeviceLostHandler(newDevice);
} catch(err){
this.options.onDeviceLostFallback?.(err?.message || info.message || 'WebGPU device lost');
} finally{
this._reinitInFlight = false;
}
});
}
_get2DPipeline(fractalType, useScaled){
const key = `${fractalType}_${useScaled ? 1 : 0}`;
let p = this.pipelines2D.get(key);
if(!p){
const code = build2DComputeWGSL(fractalType, useScaled);
const module = this.device.createShaderModule({ code});
p = this.device.createComputePipeline({
layout: this.device.createPipelineLayout({ bindGroupLayouts:[this.bgl2D]}),
compute:{ module, entryPoint: 'cs_main'},
});
this.pipelines2D.set(key, p);
}
return p;
}
_get3DPipeline(fractalType, useDeepDf32){
const key = `${fractalType}_${useDeepDf32 ? 1 : 0}`;
let p = this.pipelines3D.get(key);
if(!p){
const code = build3DComputeWGSL(fractalType, useDeepDf32);
const module = this.device.createShaderModule({ code});
p = this.device.createComputePipeline({
layout: this.device.createPipelineLayout({ bindGroupLayouts:[this.bgl3D]}),
compute:{ module, entryPoint: 'cs_main'},
});
this.pipelines3D.set(key, p);
}
return p;
}
_getBloomPipeline(){
if(!this.bloomPipeline){
const module = this.device.createShaderModule({ code: BLOOM_COMPUTE_WGSL});
this.bloomPipeline = this.device.createComputePipeline({
layout: this.device.createPipelineLayout({ bindGroupLayouts:[this.bglBloom]}),
compute:{ module, entryPoint: 'cs_main'},
});
}
return this.bloomPipeline;
}
_getPostPipeline(targetFormat){
const isExport = targetFormat === 'rgba8unorm' && this.format !== 'rgba8unorm';
if(isExport){
if(!this.postExportPipeline){
const module = this.device.createShaderModule({ code: POST_RENDER_WGSL});
this.postExportPipeline = this.device.createRenderPipeline({
layout: this.device.createPipelineLayout({ bindGroupLayouts:[this.bglPost]}),
vertex:{ module, entryPoint: 'vs_main'},
fragment:{
module,
entryPoint: 'fs_main',
targets:[{ format: 'rgba8unorm'}],
},
primitive:{ topology: 'triangle-list'},
});
}
return this.postExportPipeline;
}
if(!this.postPipeline){
const module = this.device.createShaderModule({ code: POST_RENDER_WGSL});
this.postPipeline = this.device.createRenderPipeline({
layout: this.device.createPipelineLayout({ bindGroupLayouts:[this.bglPost]}),
vertex:{ module, entryPoint: 'vs_main'},
fragment:{
module,
entryPoint: 'fs_main',
targets:[{ format: this.format}],
},
primitive:{ topology: 'triangle-list'},
});
}
return this.postPipeline;
}
_createAccumTexture(w, h){
const tex = this.device.createTexture({
size:{ width: w, height: h},
format: 'rgba16float',
usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
});
return{ tex, view: tex.createView(), w, h};
}
_destroyTex(rt){
if(rt && rt.tex) rt.tex.destroy();
}
_ensureTargets(cw, ch){
const bw = Math.max(1, Math.floor(cw / 4));
const bh = Math.max(1, Math.floor(ch / 4));
if(this.rtW !== cw || this.rtH !== ch){
this._destroyTex(this.accum[0]);
this._destroyTex(this.accum[1]);
this.accum[0] = this._createAccumTexture(cw, ch);
this.accum[1] = this._createAccumTexture(cw, ch);
this.rtW = cw;
this.rtH = ch;
}
if(this.bloomW !== bw || this.bloomH !== bh){
this._destroyTex(this.bloomA);
this._destroyTex(this.bloomB);
this.bloomA = this._createAccumTexture(bw, bh);
this.bloomB = this._createAccumTexture(bw, bh);
this.bloomW = bw;
this.bloomH = bh;
}
}
uploadReference(ref){
if(!ref || !ref.orbitData || this._destroyed) return;
const device = this.device;
const orbitSrc = ref.orbitData instanceof Float32Array
? ref.orbitData
: new Float32Array(ref.orbitData);
const orbitBytes = Math.max(64, align256(orbitSrc.byteLength));
if(orbitBytes > this.orbitBufSize){
this.orbitBuf.destroy();
this.orbitBuf = device.createBuffer({
size: orbitBytes,
usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
});
this.orbitBufSize = orbitBytes;
}
device.queue.writeBuffer(this.orbitBuf, 0, orbitSrc.buffer, orbitSrc.byteOffset, orbitSrc.byteLength);
if(ref.blaData && ref.blaData.byteLength > 0 && ref.blaLevels && ref.blaLevels.byteLength > 0){
const blaSrc = ref.blaData instanceof Uint32Array ? ref.blaData : new Uint32Array(ref.blaData);
const blaBytes = Math.max(64, align256(blaSrc.byteLength));
if(blaBytes > this.blaBufSize){
this.blaBuf.destroy();
this.blaBuf = device.createBuffer({
size: blaBytes,
usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
});
this.blaBufSize = blaBytes;
}
device.queue.writeBuffer(this.blaBuf, 0, blaSrc.buffer, blaSrc.byteOffset, blaSrc.byteLength);
const lvlSrc = ref.blaLevels instanceof Uint32Array ? ref.blaLevels : new Uint32Array(ref.blaLevels);
const lvlBytes = Math.max(32, align256(lvlSrc.byteLength));
if(lvlBytes > this.blaLevelsBufSize){
this.blaLevelsBuf.destroy();
this.blaLevelsBuf = device.createBuffer({
size: lvlBytes,
usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
});
this.blaLevelsBufSize = lvlBytes;
}
device.queue.writeBuffer(this.blaLevelsBuf, 0, lvlSrc.buffer, lvlSrc.byteOffset, lvlSrc.byteLength);
this.blaType = ref.blaType | 0;
this.blaNumLevels = ref.blaNumLevels ||(lvlSrc.length >> 1);
} else{
this.blaType = 0;
this.blaNumLevels = 0;
}
this.activeRef = ref;
}
_buildFlags(cam, extraFlags, deep3D){
const is3d = is3DFractal(cam.fractal);
let flags = extraFlags | 0;
if(!is3d && cam.relief2D) flags |= FLAG_RELIEF_2D;
if(is3d && cam.cam3d.enableDof) flags |= FLAG_ENABLE_DOF;
if(is3d && cam.cam3d.enableRefl) flags |= FLAG_ENABLE_REFL;
if(cam.enableBloom) flags |= FLAG_ENABLE_BLOOM;
if(is3d && deep3D) flags |= FLAG_DEEP_3D;
return flags;
}
_write2DUniforms(cam, ref, passW, passH, fullW, fullH, tileOffX, tileOffY, sampleIndex, flags){
const viewOff = cam.fractal === FRACTAL_NOVA
?{ reM: 0.0, reE: 0, imM: 0.0, imE: 0}
: cam.computeViewOffsetFE(ref);
const pxFE = feFromLog2(cam.log2PixelSize);
const viewOffReF = feToFloat({ m: viewOff.reM, e: viewOff.reE});
const viewOffImF = feToFloat({ m: viewOff.imM, e: viewOff.imE});
const pxSizeF = feToFloat(pxFE);
const refReF = ref && ref.refReBig !== undefined ? bigFixedToDouble(ref.refReBig, ref.fracBits ?? cam.fracBits) : 0.0;
const refImF = ref && ref.refImBig !== undefined ? bigFixedToDouble(ref.refImBig, ref.fracBits ?? cam.fracBits) : 0.0;
const[paramX, paramY] = cam.getJuliaParamsFloat();
const[cReHi, cReLo] = bigFixedToDF(cam.centerReBig, cam.fracBits);
const[cImHi, cImLo] = bigFixedToDF(cam.centerImBig, cam.fracBits);
const[pxHi, pxLo] = splitDoubleDF(Math.pow(2, cam.log2PixelSize));
const buf = new ArrayBuffer(160);
const f32 = new Float32Array(buf);
const i32 = new Int32Array(buf);
f32[0] = passW; f32[1] = passH; f32[2] = fullW; f32[3] = fullH;
f32[4] = tileOffX; f32[5] = tileOffY; f32[6] = cam.log2PixelSize; f32[7] = pxSizeF;
f32[8] = viewOffReF; f32[9] = viewOffImF; f32[10] = viewOff.reM; f32[11] = viewOff.imM;
f32[12] = refReF; f32[13] = refImF; f32[14] = paramX; f32[15] = paramY;
f32[16] = cReHi; f32[17] = cReLo; f32[18] = cImHi; f32[19] = cImLo;
f32[20] = pxHi; f32[21] = pxLo; f32[22] = pxFE.m; f32[23] = 0.0;
i32[24] = viewOff.reE | 0; i32[25] = viewOff.imE | 0; i32[26] = pxFE.e | 0; i32[27] = cam.effectiveMaxIter() | 0;
i32[28] = sampleIndex | 0; i32[29] =(cam.paletteId & 7); i32[30] = flags | 0; i32[31] = ref ?(ref.refLen | 0) : 0;
i32[32] = ref ?(ref.critOffset | 0) : 0;
i32[33] = ref ?(ref.critLen | 0) : 0;
i32[34] = this.blaType | 0;
i32[35] = this.blaNumLevels | 0;
this.device.queue.writeBuffer(this.params2DBuf, 0, buf);
}
async ensureFractalReady(fractalType){
if(fractalType < 14 ||(hasExtra3DWGSL() && hasExtra3DCPU())) return true;
if(!this._extra3DLoadPromise){
this._extra3DLoadPromise = Promise.all([
hasExtra3DWGSL() ? Promise.resolve(null) : import('./webgpu_extra_3d.cd7e1509.js'),
hasExtra3DCPU() ? Promise.resolve(null) : import('./extra_3d_cpu.e52fe100.js'),
]).then(([wgslMod, cpuMod]) =>{
if(wgslMod) registerExtra3DWGSL(wgslMod.getExtra3DWGSL);
if(cpuMod) registerExtra3DCPU(cpuMod.evalExtra3DDEImpl);
return true;
});
}
return this._extra3DLoadPromise;
}
_write3DUniforms(cam, passW, passH, fullW, fullH, tileOffX, tileOffY, sampleIndex, motionDivisor, flags, deep3D){
const{ pos, right, up, fwd} = cam.cam3d.basis();
const[pxHi, pxLo] = splitDoubleDF(pos[0]);
const[pyHi, pyLo] = splitDoubleDF(pos[1]);
const[pzHi, pzLo] = splitDoubleDF(pos[2]);
const fovTan = Math.tan(0.5 * cam.cam3d.fovDeg * DEG_TO_RAD);
const pixelCone =(2.0 * fovTan) / Math.max(fullH, 1);
const autoIt = effective3DMaxIter(cam.fractal, cam.cam3d, cam.iterScale);
const maxIter = cam.explicitMaxIter > 0 ? cam.explicitMaxIter : autoIt;
const maxSteps = motionDivisor > 1
?((passW * passH) < 260000 ? 120 : 160)
: 280;
let paramA = cam.cam3d.bulbPower;
let qc =[cam.cam3d.quatC[0], cam.cam3d.quatC[1], cam.cam3d.quatC[2], cam.cam3d.quatC[3]];
if(cam.fractal >= 14){
paramA = cam.cam3d.extraParam;
} else if(cam.fractal === FRACTAL_MANDELBOX){
paramA = cam.cam3d.boxScale;
} else if(cam.fractal === FRACTAL_MENGER_KIFS){
paramA = cam.cam3d.mengerScale;
qc =[cam.cam3d.mengerRot[0], cam.cam3d.mengerRot[1], 0.0, 0.0];
} else if(cam.fractal === FRACTAL_KLEINIAN){
paramA = cam.cam3d.kleinR;
qc =[cam.cam3d.kleinCSize[0], cam.cam3d.kleinCSize[1], cam.cam3d.kleinCSize[2], cam.cam3d.kleinR];
} else if(cam.fractal === FRACTAL_JULIABULB){
paramA = cam.cam3d.bulbPower;
qc =[cam.cam3d.juliabulbC[0], cam.cam3d.juliabulbC[1], cam.cam3d.juliabulbC[2], 0.0];
}
const maxDist = cam.fractal === FRACTAL_MANDELBOX ? 35.0 : 20.0;
const detailScale = motionDivisor > 1 ? 1.40 : 1.0;
const camDE = Math.max(cam.cam3d.surfaceDE, 1e-10);
const minNear = deep3D ? 1e-11 : 1e-7;
const nearT = clamp(camDE * 0.01, minNear, 0.0005);
const focusDist = Math.max(cam.cam3d.orbitDist, camDE * 0.8);
const dofAperture = clamp(cam.cam3d.orbitDist * 0.010, 1e-10, 0.045);
const matId =((cam.cam3d.materialId | 0) % 5 + 5) % 5;
const glowStrength = matId === 3 ? 0.95 :(matId === 4 ? 0.62 : 0.48);
const buf = new ArrayBuffer(176);
const f32 = new Float32Array(buf);
const i32 = new Int32Array(buf);
f32[0] = passW; f32[1] = passH; f32[2] = fullW; f32[3] = fullH;
f32[4] = tileOffX; f32[5] = tileOffY; f32[6] = fovTan; f32[7] = pixelCone;
f32[8] = pxHi; f32[9] = pyHi; f32[10] = pzHi; f32[11] = paramA;
f32[12] = pxLo; f32[13] = pyLo; f32[14] = pzLo; f32[15] = maxDist;
f32[16] = right[0]; f32[17] = right[1]; f32[18] = right[2]; f32[19] = detailScale;
f32[20] = up[0]; f32[21] = up[1]; f32[22] = up[2]; f32[23] = nearT;
f32[24] = fwd[0]; f32[25] = fwd[1]; f32[26] = fwd[2]; f32[27] = camDE;
f32[28] = qc[0]; f32[29] = qc[1]; f32[30] = qc[2]; f32[31] = qc[3];
f32[32] = focusDist; f32[33] = dofAperture; f32[34] = glowStrength; f32[35] = 0.0;
i32[36] = maxIter | 0; i32[37] = maxSteps | 0; i32[38] = sampleIndex | 0; i32[39] =(cam.paletteId & 7);
i32[40] = matId; i32[41] = flags | 0; i32[42] = 0; i32[43] = 0;
this.device.queue.writeBuffer(this.params3DBuf, 0, buf);
}
_encodeMainPass(encoder, cam, prevView, outView, passW, passH, useScaled, deep3D, tsWrites){
const is3d = is3DFractal(cam.fractal);
const passDesc = tsWrites ?{ timestampWrites: tsWrites} :{};
const pass = encoder.beginComputePass(passDesc);
if(is3d){
const pipe = this._get3DPipeline(cam.fractal, deep3D);
const bg = this.device.createBindGroup({
layout: this.bgl3D,
entries:[
{ binding: 0, resource:{ buffer: this.params3DBuf}},
{ binding: 1, resource: prevView},
{ binding: 2, resource: outView},
],
});
pass.setPipeline(pipe);
pass.setBindGroup(0, bg);
} else{
const pipe = this._get2DPipeline(cam.fractal, useScaled);
const bg = this.device.createBindGroup({
layout: this.bgl2D,
entries:[
{ binding: 0, resource:{ buffer: this.params2DBuf}},
{ binding: 1, resource: prevView},
{ binding: 2, resource: outView},
{ binding: 3, resource:{ buffer: this.orbitBuf}},
{ binding: 4, resource:{ buffer: this.blaBuf}},
{ binding: 5, resource:{ buffer: this.blaLevelsBuf}},
],
});
pass.setPipeline(pipe);
pass.setBindGroup(0, bg);
}
pass.dispatchWorkgroups(Math.ceil(passW / 8), Math.ceil(passH / 8), 1);
pass.end();
}
_encodeBloomAndPost(encoder, srcTex, bloomA, bloomB, dstView, dstFormat, dstW, dstH, cam, flags, inMotion){
const device = this.device;
if(cam.enableBloom && bloomA && bloomB){
const bp = this._getBloomPipeline();
const bh = new ArrayBuffer(32);
const bhf = new Float32Array(bh);
const bhi = new Int32Array(bh);
bhf[0] = bloomA.w; bhf[1] = bloomA.h; bhf[2] = 0.85; bhf[3] = 0.45;
bhi[4] = 1;
device.queue.writeBuffer(this.bloomHorizBuf, 0, bh);
const bv = new ArrayBuffer(32);
const bvf = new Float32Array(bv);
const bvi = new Int32Array(bv);
bvf[0] = bloomB.w; bvf[1] = bloomB.h; bvf[2] = 0.85; bvf[3] = 0.45;
bvi[4] = 0;
device.queue.writeBuffer(this.bloomVertBuf, 0, bv);
const bgH = device.createBindGroup({
layout: this.bglBloom,
entries:[
{ binding: 0, resource:{ buffer: this.bloomHorizBuf}},
{ binding: 1, resource: srcTex.view},
{ binding: 2, resource: this.linearSampler},
{ binding: 3, resource: bloomA.view},
],
});
const bgV = device.createBindGroup({
layout: this.bglBloom,
entries:[
{ binding: 0, resource:{ buffer: this.bloomVertBuf}},
{ binding: 1, resource: bloomA.view},
{ binding: 2, resource: this.linearSampler},
{ binding: 3, resource: bloomB.view},
],
});
const pass = encoder.beginComputePass();
pass.setPipeline(bp);
pass.setBindGroup(0, bgH);
pass.dispatchWorkgroups(Math.ceil(bloomA.w / 8), Math.ceil(bloomA.h / 8), 1);
pass.setBindGroup(0, bgV);
pass.dispatchWorkgroups(Math.ceil(bloomB.w / 8), Math.ceil(bloomB.h / 8), 1);
pass.end();
}
const pb = new ArrayBuffer(48);
const pbf = new Float32Array(pb);
const pbi = new Int32Array(pb);
pbf[0] = srcTex.w; pbf[1] = srcTex.h; pbf[2] = dstW; pbf[3] = dstH;
pbf[4] = cam.exposure;
pbf[5] = cam.enableBloom ? 0.24 : 0.0;
pbf[6] = inMotion ? 0.82 : 0.22;
pbf[7] = 0.0;
pbi[8] = flags | 0;
device.queue.writeBuffer(this.postParamsBuf, 0, pb);
const postPipe = this._getPostPipeline(dstFormat);
const bgPost = device.createBindGroup({
layout: this.bglPost,
entries:[
{ binding: 0, resource:{ buffer: this.postParamsBuf}},
{ binding: 1, resource: srcTex.view},
{ binding: 2, resource:(cam.enableBloom && bloomB) ? bloomB.view : srcTex.view},
{ binding: 3, resource: this.linearSampler},
],
});
const rpass = encoder.beginRenderPass({
colorAttachments:[{
view: dstView,
loadOp: 'clear',
storeOp: 'store',
clearValue:{ r: 0, g: 0, b: 0, a: 1},
}],
});
rpass.setPipeline(postPipe);
rpass.setBindGroup(0, bgPost);
rpass.draw(3, 1, 0, 0);
rpass.end();
}
renderFrame(cam, sampleIndex, motionDivisor = 1, extraFlags = 0, targetScaleOverride = null){
if(this._destroyed || this._reinitInFlight) return;
const is3d = is3DFractal(cam.fractal);
if(is3d && cam.fractal >= 14 && !hasExtra3DWGSL()){
this.ensureFractalReady(cam.fractal);
return;
}
if(!is3d && cam.fractal !== FRACTAL_NOVA && !this.activeRef){
return;
}
const t0 = performance.now();
const w = Math.max(1, this.canvas.width);
const h = Math.max(1, this.canvas.height);
const div = Math.max(1, motionDivisor | 0);
let cw;
let ch;
let effDiv = div;
if(typeof targetScaleOverride === 'number' && Number.isFinite(targetScaleOverride) && targetScaleOverride > 0){
cw = Math.max(1, Math.floor(w * targetScaleOverride));
ch = Math.max(1, Math.floor(h * targetScaleOverride));
if(targetScaleOverride < 0.99){
effDiv = Math.max(div, 1.0 / targetScaleOverride);
}
} else{
cw = Math.max(1, Math.floor(w / div));
ch = Math.max(1, Math.floor(h / div));
}
this._ensureTargets(cw, ch);
const effSample = effDiv > 1.01 ? 0 :(sampleIndex | 0);
const writeIdx = effSample & 1;
const readIdx = 1 - writeIdx;
const deep3D = is3d &&(cam.cam3d.usesDeepDf32() ||((extraFlags & FLAG_DEEP_3D) !== 0));
const useScaled = !is3d && cam.fractal !== FRACTAL_NOVA &&(
cam.log2PixelSize < -90.0 ||
(this.activeRef && this.activeRef.builtLog2PixelSize < -90.0)
);
const flags = this._buildFlags(cam, extraFlags, deep3D);
this.usingDeep3D = deep3D;
this.usingScaledFP32 = useScaled;
if(is3d){
this._write3DUniforms(cam, cw, ch, cw, ch, 0, 0, effSample, effDiv, flags, deep3D);
} else{
this._write2DUniforms(cam, this.activeRef, cw, ch, cw, ch, 0, 0, effSample, flags);
}
const encoder = this.device.createCommandEncoder();
let tsSlot = null;
let tsWrites = null;
if(this.hasTimestampQuery && this.querySet && this.tsReadRing.length > 0){
const cand = this.tsReadRing[this.tsSlotIdx & 1];
this.tsSlotIdx =(this.tsSlotIdx + 1) & 1;
if(!cand.pending){
tsSlot = cand;
tsWrites ={
querySet: this.querySet,
beginningOfPassWriteIndex: 0,
endOfPassWriteIndex: 1,
};
}
}
this._encodeMainPass(
encoder,
cam,
this.accum[readIdx].view,
this.accum[writeIdx].view,
cw,
ch,
useScaled,
deep3D,
tsWrites
);
if(tsSlot){
encoder.resolveQuerySet(this.querySet, 0, 2, this.resolveBuf, 0);
encoder.copyBufferToBuffer(this.resolveBuf, 0, tsSlot.buf, 0, 16);
}
const swapView = this.context.getCurrentTexture().createView();
this._encodeBloomAndPost(
encoder,
this.accum[writeIdx],
this.bloomA,
this.bloomB,
swapView,
this.format,
w,
h,
cam,
flags,
div > 1 ||(cw < w || ch < h)
);
this.device.queue.submit([encoder.finish()]);
if(tsSlot){
tsSlot.pending = true;
tsSlot.buf.mapAsync(GPUMapMode.READ).then(() =>{
if(this._destroyed) return;
try{
const times = new BigUint64Array(tsSlot.buf.getMappedRange());
const deltaNs = Number(times[1] - times[0]);
if(Number.isFinite(deltaNs) && deltaNs >= 0 && deltaNs < 60_000_000_000){
const ms = deltaNs * 1e-6;
this.lastGpuMs = ms;
this.lastFrameMs = ms;
this.smoothFrameMs = this.smoothFrameMs === 0.0 ? ms :(0.85 * this.smoothFrameMs + 0.15 * ms);
}
} finally{
tsSlot.buf.unmap();
tsSlot.pending = false;
}
}).catch(() =>{
tsSlot.pending = false;
});
} else if(!this.hasTimestampQuery){
const elapsed = performance.now() - t0;
this.lastFrameMs = elapsed;
this.smoothFrameMs = this.smoothFrameMs === 0.0 ? elapsed :(0.85 * this.smoothFrameMs + 0.15 * elapsed);
}
this.sampleCount = effSample + 1;
}
async export4KPNG(cam, activeRef, onProgress){
const is3d = is3DFractal(cam.fractal);
if(is3d && cam.fractal >= 14 && !hasExtra3DWGSL()){
await this.ensureFractalReady(cam.fractal);
}
if(!is3d && cam.fractal !== FRACTAL_NOVA && !activeRef){
throw new Error('Reference orbit not ready yet.');
}
if(!is3d && activeRef && this.activeRef !== activeRef){
this.uploadReference(activeRef);
}
const device = this.device;
const fullW = 3840;
const fullH = 2160;
const tilesX = 4;
const tilesY = 4;
const tileW = fullW / tilesX;
const tileH = fullH / tilesY;
const bw = Math.max(1, Math.floor(tileW / 4));
const bh = Math.max(1, Math.floor(tileH / 4));
const spp = 8;
const tileAccum =[
this._createAccumTexture(tileW, tileH),
this._createAccumTexture(tileW, tileH),
];
const tileBloomA = this._createAccumTexture(bw, bh);
const tileBloomB = this._createAccumTexture(bw, bh);
const tileOutTex = device.createTexture({
size:{ width: tileW, height: tileH},
format: 'rgba8unorm',
usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
});
const tileOutView = tileOutTex.createView();
const rowBytes = tileW * 4;
const paddedBytesPerRow = align256(rowBytes);
const readbackBuf = device.createBuffer({
size: paddedBytesPerRow * tileH,
usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
});
const exportCanvas = document.createElement('canvas');
exportCanvas.width = fullW;
exportCanvas.height = fullH;
const ctx = exportCanvas.getContext('2d');
const imgData = ctx.createImageData(tileW, tileH);
const deep3D = is3d && cam.cam3d.usesDeepDf32();
const useScaled = !is3d && cam.fractal !== FRACTAL_NOVA &&(
cam.log2PixelSize < -90.0 ||
(activeRef && activeRef.builtLog2PixelSize < -90.0)
);
const flags = this._buildFlags(cam, 0, deep3D);
try{
for(let ty = 0; ty < tilesY; ty++){
for(let tx = 0; tx < tilesX; tx++){
const tileX = tx * tileW;
const tileY = ty * tileH;
for(let s = 0; s < spp; s++){
const writeIdx = s & 1;
const readIdx = 1 - writeIdx;
if(is3d){
this._write3DUniforms(cam, tileW, tileH, fullW, fullH, tileX, tileY, s, 1, flags, deep3D);
} else{
this._write2DUniforms(cam, activeRef, tileW, tileH, fullW, fullH, tileX, tileY, s, flags);
}
const enc = device.createCommandEncoder();
this._encodeMainPass(
enc,
cam,
tileAccum[readIdx].view,
tileAccum[writeIdx].view,
tileW,
tileH,
useScaled,
deep3D,
null
);
device.queue.submit([enc.finish()]);
}
const finalSrc = tileAccum[(spp - 1) & 1];
const encPost = device.createCommandEncoder();
this._encodeBloomAndPost(
encPost,
finalSrc,
tileBloomA,
tileBloomB,
tileOutView,
'rgba8unorm',
tileW,
tileH,
cam,
flags,
false
);
encPost.copyTextureToBuffer(
{ texture: tileOutTex},
{ buffer: readbackBuf, bytesPerRow: paddedBytesPerRow, rowsPerImage: tileH},
{ width: tileW, height: tileH, depthOrArrayLayers: 1}
);
device.queue.submit([encPost.finish()]);
await readbackBuf.mapAsync(GPUMapMode.READ);
const mapped = new Uint8Array(readbackBuf.getMappedRange());
for(let row = 0; row < tileH; row++){
const srcOff = row * paddedBytesPerRow;
imgData.data.set(mapped.subarray(srcOff, srcOff + rowBytes), row * rowBytes);
}
readbackBuf.unmap();
ctx.putImageData(imgData, tileX, tileY);
const done = ty * tilesX + tx + 1;
onProgress?.(done /(tilesX * tilesY), done, tilesX * tilesY);
}
}
} finally{
this._destroyTex(tileAccum[0]);
this._destroyTex(tileAccum[1]);
this._destroyTex(tileBloomA);
this._destroyTex(tileBloomB);
tileOutTex.destroy();
readbackBuf.destroy();
}
const blob = await new Promise((resolve, reject) =>{
exportCanvas.toBlob((b) =>(b ? resolve(b) : reject(new Error('PNG encoding failed.'))), 'image/png');
});
const meta = FRACTALS[cam.fractal] ||{ slug: 'fractal'};
const filename = `fractol_${meta.slug}_4k.png`;
const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = filename;
document.body.appendChild(a);
a.click();
a.remove();
setTimeout(() => URL.revokeObjectURL(url), 4000);
return filename;
}
getTelemetry(){
return{
backend: 'WebGPU',
adapterName: this.adapterName,
hasTimestampQuery: this.hasTimestampQuery,
lastGpuMs: this.lastGpuMs,
smoothFrameMs: this.smoothFrameMs,
sampleCount: this.sampleCount,
usingScaledFP32: this.usingScaledFP32,
usingDeep3D: this.usingDeep3D,
blaType: this.blaType,
};
}
destroy(){
this._destroyed = true;
this._destroyTex(this.accum[0]);
this._destroyTex(this.accum[1]);
this._destroyTex(this.bloomA);
this._destroyTex(this.bloomB);
this.params2DBuf?.destroy();
this.params3DBuf?.destroy();
this.bloomHorizBuf?.destroy();
this.bloomVertBuf?.destroy();
this.postParamsBuf?.destroy();
this.orbitBuf?.destroy();
this.blaBuf?.destroy();
this.blaLevelsBuf?.destroy();
this.resolveBuf?.destroy();
this.querySet?.destroy();
for(const slot of this.tsReadRing) slot.buf?.destroy();
try{
this.device?.destroy();
} catch(_){
}
}
}
