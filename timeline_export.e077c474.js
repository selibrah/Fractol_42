'use strict';
import{
FRACTALS,
FRACTAL_NOVA,
FRACTAL_MANDELBOX,
FRACTAL_KLEINIAN,
FRACTAL_MENGER_KIFS,
is3DFractal,
pow2ToBigFixed,
floatToBigFixed,
} from './engine.2a25c30c.js';
const TAU = 2.0 * Math.PI;
function clamp(v, lo, hi){
return v < lo ? lo :(v > hi ? hi : v);
}
function remainderTau(angle){
return angle - Math.round(angle / TAU) * TAU;
}
function unwrapAngle(ref, angle){
return ref + remainderTau(angle - ref);
}
function catmullRom(p0, p1, p2, p3, t){
const t2 = t * t;
const t3 = t2 * t;
return 0.5 *(
(2.0 * p1) +
(-p0 + p2) * t +
(2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2 +
(-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
);
}
function catmullRomPositiveLog(p0, p1, p2, p3, t, minVal = 1e-10){
const l0 = Math.log(Math.max(p0, minVal));
const l1 = Math.log(Math.max(p1, minVal));
const l2 = Math.log(Math.max(p2, minVal));
const l3 = Math.log(Math.max(p3, minVal));
return Math.max(minVal, Math.exp(catmullRom(l0, l1, l2, l3, t)));
}
function deriveParamA(fractal, c3){
if(typeof c3.paramA === 'number' && Number.isFinite(c3.paramA)) return c3.paramA;
if(fractal === FRACTAL_MANDELBOX) return c3.boxScale ?? -2.0;
if(fractal === FRACTAL_MENGER_KIFS) return c3.mengerScale ?? 3.0;
if(fractal === FRACTAL_KLEINIAN) return c3.kleinR ?? 1.0;
return c3.bulbPower ?? 8.0;
}
function snapshotCamera(cam, label){
const c3 = cam.cam3d ||{};
const pos =(c3.pos ?? c3.eye ??[0, 0.9, 2.6]).slice(0, 3);
const fov = c3.fov ?? c3.fovDeg ?? 48.0;
const focusDist = c3.focusDist ?? c3.orbitDist ?? 2.65;
const baseScale = c3.baseScale ?? c3.baseDist ?? 2.65;
const dofAperture = c3.dofAperture ?? clamp(focusDist * 0.01, 1e-10, 0.045);
const matId =((c3.materialId | 0) % 5 + 5) % 5;
const glowStrength = c3.glowStrength ??(matId === 3 ? 0.95 :(matId === 4 ? 0.62 : 0.48));
return{
label: label || '',
fractal: cam.fractal | 0,
paletteId:(cam.paletteId | 0) & 7,
exposure: cam.exposure ?? 1.05,
iterScale: cam.iterScale ?? 1.0,
explicitMaxIter: cam.explicitMaxIter | 0,
deStrength: cam.deStrength ?? 1.0,
dePixelScale: cam.dePixelScale ?? 1.0,
relief2D: Boolean(cam.relief2D),
enableBloom: Boolean(cam.enableBloom),
fracBits: Math.max(64, cam.fracBits | 0),
log2PixelSize: cam.log2PixelSize,
centerReBig: BigInt(cam.centerReBig ?? 0n),
centerImBig: BigInt(cam.centerImBig ?? 0n),
juliaReBig: BigInt(cam.juliaReBig ?? 0n),
juliaImBig: BigInt(cam.juliaImBig ?? 0n),
cam3d:{
pos,
yaw: c3.yaw ?? 0.78,
pitch: c3.pitch ?? 0.52,
roll: c3.roll ?? 0.0,
fov,
paramA: deriveParamA(cam.fractal, c3),
quatC:(c3.quatC ??[-0.2, 0.6, 0.2, -0.2]).slice(0, 4),
materialId: matId,
enableDof: Boolean(c3.enableDof),
enableRefl: Boolean(c3.enableRefl),
focusDist,
dofAperture,
glowStrength,
surfaceDE: c3.surfaceDE ?? 1.5,
baseScale,
bulbPower: c3.bulbPower ?? 8.0,
boxScale: c3.boxScale ?? -2.0,
kleinCSize:(c3.kleinCSize ??[0.92436, 0.90756, 0.92436]).slice(0, 3),
kleinR: c3.kleinR ?? 1.0,
mengerRot:(c3.mengerRot ??[0.16, 0.10]).slice(0, 2),
mengerScale: c3.mengerScale ?? 3.0,
juliabulbC:(c3.juliabulbC ??[-0.48, 0.52, 0.24]).slice(0, 3),
},
};
}
function applySnapshotToCamera(kf, cam){
cam.fractal = kf.fractal;
cam.paletteId = kf.paletteId;
cam.exposure = kf.exposure;
cam.iterScale = kf.iterScale;
cam.explicitMaxIter = kf.explicitMaxIter;
cam.deStrength = kf.deStrength;
cam.dePixelScale = kf.dePixelScale;
cam.relief2D = kf.relief2D;
cam.enableBloom = kf.enableBloom;
cam.fracBits = kf.fracBits;
cam.log2PixelSize = kf.log2PixelSize;
cam.centerReBig = kf.centerReBig;
cam.centerImBig = kf.centerImBig;
cam.juliaReBig = kf.juliaReBig;
cam.juliaImBig = kf.juliaImBig;
if(!cam.cam3d) cam.cam3d ={};
const dst = cam.cam3d;
const src = kf.cam3d;
dst.eye = src.pos.slice();
if('pos' in dst) dst.pos = src.pos.slice();
dst.yaw = src.yaw;
dst.pitch = src.pitch;
dst.roll = src.roll;
dst.fovDeg = src.fov;
if('fov' in dst) dst.fov = src.fov;
dst.orbitDist = src.focusDist;
dst.focusDist = src.focusDist;
dst.baseDist = src.baseScale;
dst.baseScale = src.baseScale;
dst.surfaceDE = src.surfaceDE;
dst.dofAperture = src.dofAperture;
dst.glowStrength = src.glowStrength;
dst.paramA = src.paramA;
dst.quatC = src.quatC.slice();
dst.materialId = src.materialId;
dst.enableDof = src.enableDof;
dst.enableRefl = src.enableRefl;
dst.bulbPower = src.bulbPower;
dst.boxScale = src.boxScale;
dst.kleinCSize = src.kleinCSize.slice();
dst.kleinR = src.kleinR;
dst.mengerRot = src.mengerRot.slice();
dst.mengerScale = src.mengerScale;
dst.juliabulbC = src.juliabulbC.slice();
}
function interpolateBigIntZoom(aBig, aBits, bBig, bBits, targetBits, log2PxA, log2PxB, log2PxCur, uFallback){
const workBits = Math.max(aBits, bBits, targetBits);
const aAligned = workBits > aBits ?(aBig << BigInt(workBits - aBits)) : aBig;
const bAligned = workBits > bBits ?(bBig << BigInt(workBits - bBits)) : bBig;
const diff = bAligned - aAligned;
let resAligned;
if(diff === 0n){
resAligned = aAligned;
} else{
const deltaLog = log2PxB - log2PxA;
if(Math.abs(deltaLog) < 1e-6){
const w53 = BigInt(Math.round(clamp(uFallback, 0.0, 1.0) * 9007199254740992));
resAligned = aAligned +((diff * w53) >> 53n);
} else if(deltaLog < 0.0){
const curRel = clamp(log2PxCur - log2PxA, deltaLog, 0.0);
const remLog = deltaLog - curRel;
const numFactor = remLog < -60.0 ? 1.0 :(1.0 - Math.pow(2.0, remLog));
const denFactor = deltaLog < -60.0 ? 1.0 :(1.0 - Math.pow(2.0, deltaLog));
if(numFactor <= 0.0){
resAligned = bAligned;
} else{
const log2OneMinusW = curRel + Math.log2(numFactor) - Math.log2(denFactor);
if(log2OneMinusW >= -1e-12){
resAligned = aAligned;
} else{
const scaleBits = Math.max(64, Math.ceil(-log2OneMinusW) + 64);
const oneMinusWBig = pow2ToBigFixed(log2OneMinusW, scaleBits);
resAligned = bAligned -((diff * oneMinusWBig) >> BigInt(scaleBits));
}
}
} else{
const curFromEnd = clamp(log2PxCur - log2PxB, -deltaLog, 0.0);
const startFromCur = -deltaLog - curFromEnd;
const numFactor = startFromCur < -60.0 ? 1.0 :(1.0 - Math.pow(2.0, startFromCur));
const denFactor = -deltaLog < -60.0 ? 1.0 :(1.0 - Math.pow(2.0, -deltaLog));
if(numFactor <= 0.0){
resAligned = aAligned;
} else{
const log2W = curFromEnd + Math.log2(numFactor) - Math.log2(denFactor);
if(log2W >= -1e-12){
resAligned = bAligned;
} else{
const scaleBits = Math.max(64, Math.ceil(-log2W) + 64);
const wBig = pow2ToBigFixed(log2W, scaleBits);
resAligned = aAligned +((diff * wBig) >> BigInt(scaleBits));
}
}
}
}
if(workBits === targetBits) return resAligned;
return workBits > targetBits
?(resAligned >> BigInt(workBits - targetBits))
:(resAligned << BigInt(targetBits - workBits));
}
function interpolateBigIntLinear(aBig, aBits, bBig, bBits, targetBits, t){
const workBits = Math.max(aBits, bBits, targetBits);
const aAligned = workBits > aBits ?(aBig << BigInt(workBits - aBits)) : aBig;
const bAligned = workBits > bBits ?(bBig << BigInt(workBits - bBits)) : bBig;
const diff = bAligned - aAligned;
const wBig = floatToBigFixed(clamp(t, 0.0, 1.0), 53);
const resAligned = aAligned +((diff * wBig) >> 53n);
if(workBits === targetBits) return resAligned;
return workBits > targetBits
?(resAligned >> BigInt(workBits - targetBits))
:(resAligned << BigInt(targetBits - workBits));
}
function smoothLog2Cubic(l0, l1, l2, l3, u){
const d0 = l1 - l0;
const d1 = l2 - l1;
const d2 = l3 - l2;
let m1 =(d0 * d1 > 0.0) ?(2.0 * d0 * d1) /(d0 + d1) : 0.0;
let m2 =(d1 * d2 > 0.0) ?(2.0 * d1 * d2) /(d1 + d2) : 0.0;
if(l0 === l1 && d1 !== 0.0) m1 = d1;
if(l2 === l3 && d1 !== 0.0) m2 = d1;
const u2 = u * u;
const u3 = u2 * u;
const h00 = 2.0 * u3 - 3.0 * u2 + 1.0;
const h10 = u3 - 2.0 * u2 + u;
const h01 = -2.0 * u3 + 3.0 * u2;
const h11 = u3 - u2;
const val = h00 * l1 + h10 * m1 + h01 * l2 + h11 * m2;
return clamp(val, Math.min(l1, l2), Math.max(l1, l2));
}
export class CameraTimeline{
constructor(){
this._keyframes =[];
}
addKeyframe(cam, label = ''){
const idx = this._keyframes.length;
const snap = snapshotCamera(cam, label || `KF ${idx + 1}`);
this._keyframes.push(snap);
return idx;
}
removeKeyframe(idx){
if(idx < 0 || idx >= this._keyframes.length) return false;
this._keyframes.splice(idx, 1);
return true;
}
clear(){
this._keyframes.length = 0;
}
getKeyframes(){
return this._keyframes.slice();
}
applyKeyframe(idx, cam){
if(idx < 0 || idx >= this._keyframes.length) return false;
applySnapshotToCamera(this._keyframes[idx], cam);
return true;
}
sampleAt(tNorm, cam){
const n = this._keyframes.length;
if(n === 0) return false;
if(n === 1){
applySnapshotToCamera(this._keyframes[0], cam);
return true;
}
const t = clamp(tNorm, 0.0, 1.0);
const scaled = t *(n - 1);
const i = Math.min(n - 2, Math.floor(scaled));
const u = scaled - i;
const k0 = this._keyframes[Math.max(0, i - 1)];
const k1 = this._keyframes[i];
const k2 = this._keyframes[i + 1];
const k3 = this._keyframes[Math.min(n - 1, i + 2)];
const baseKf = u < 0.5 ? k1 : k2;
cam.fractal = k1.fractal;
cam.paletteId = baseKf.paletteId;
cam.relief2D = baseKf.relief2D;
cam.enableBloom = baseKf.enableBloom;
cam.explicitMaxIter = Math.round(k1.explicitMaxIter +(k2.explicitMaxIter - k1.explicitMaxIter) * u);
cam.exposure = Math.max(0.05, catmullRom(k0.exposure, k1.exposure, k2.exposure, k3.exposure, u));
cam.iterScale = Math.max(0.1, catmullRom(k0.iterScale, k1.iterScale, k2.iterScale, k3.iterScale, u));
cam.deStrength = Math.max(0.0, catmullRom(k0.deStrength, k1.deStrength, k2.deStrength, k3.deStrength, u));
cam.dePixelScale = Math.max(0.1, catmullRom(k0.dePixelScale, k1.dePixelScale, k2.dePixelScale, k3.dePixelScale, u));
if(!is3DFractal(cam.fractal)){
const log2Px = smoothLog2Cubic(k0.log2PixelSize, k1.log2PixelSize, k2.log2PixelSize, k3.log2PixelSize, u);
cam.log2PixelSize = log2Px;
const targetBits = Math.max(
128,
Math.ceil(-log2Px) + 96,
k1.fracBits,
k2.fracBits
);
cam.fracBits = targetBits;
cam.centerReBig = interpolateBigIntZoom(
k1.centerReBig, k1.fracBits,
k2.centerReBig, k2.fracBits,
targetBits,
k1.log2PixelSize, k2.log2PixelSize, log2Px, u
);
cam.centerImBig = interpolateBigIntZoom(
k1.centerImBig, k1.fracBits,
k2.centerImBig, k2.fracBits,
targetBits,
k1.log2PixelSize, k2.log2PixelSize, log2Px, u
);
cam.juliaReBig = interpolateBigIntLinear(k1.juliaReBig, k1.fracBits, k2.juliaReBig, k2.fracBits, targetBits, u);
cam.juliaImBig = interpolateBigIntLinear(k1.juliaImBig, k1.fracBits, k2.juliaImBig, k2.fracBits, targetBits, u);
}
const c0 = k0.cam3d;
const c1 = k1.cam3d;
const c2 = k2.cam3d;
const c3 = k3.cam3d;
if(!cam.cam3d) cam.cam3d ={};
const dst = cam.cam3d;
const pos =[
catmullRom(c0.pos[0], c1.pos[0], c2.pos[0], c3.pos[0], u),
catmullRom(c0.pos[1], c1.pos[1], c2.pos[1], c3.pos[1], u),
catmullRom(c0.pos[2], c1.pos[2], c2.pos[2], c3.pos[2], u),
];
dst.eye = pos;
if('pos' in dst) dst.pos = pos.slice();
const y1 = c1.yaw;
const y0 = unwrapAngle(y1, c0.yaw);
const y2 = unwrapAngle(y1, c2.yaw);
const y3 = unwrapAngle(y2, c3.yaw);
dst.yaw = remainderTau(catmullRom(y0, y1, y2, y3, u));
const p1 = c1.pitch;
const p0 = unwrapAngle(p1, c0.pitch);
const p2 = unwrapAngle(p1, c2.pitch);
const p3 = unwrapAngle(p2, c3.pitch);
dst.pitch = clamp(catmullRom(p0, p1, p2, p3, u), -1.55, 1.55);
const r1 = c1.roll;
const r0 = unwrapAngle(r1, c0.roll);
const r2 = unwrapAngle(r1, c2.roll);
const r3 = unwrapAngle(r2, c3.roll);
dst.roll = remainderTau(catmullRom(r0, r1, r2, r3, u));
const fov = clamp(catmullRom(c0.fov, c1.fov, c2.fov, c3.fov, u), 10.0, 140.0);
dst.fovDeg = fov;
if('fov' in dst) dst.fov = fov;
dst.paramA = catmullRom(c0.paramA, c1.paramA, c2.paramA, c3.paramA, u);
dst.bulbPower = catmullRom(c0.bulbPower, c1.bulbPower, c2.bulbPower, c3.bulbPower, u);
dst.boxScale = catmullRom(c0.boxScale, c1.boxScale, c2.boxScale, c3.boxScale, u);
dst.kleinR = catmullRom(c0.kleinR, c1.kleinR, c2.kleinR, c3.kleinR, u);
dst.mengerScale = catmullRom(c0.mengerScale, c1.mengerScale, c2.mengerScale, c3.mengerScale, u);
dst.quatC =[0, 1, 2, 3].map((idx) => catmullRom(c0.quatC[idx], c1.quatC[idx], c2.quatC[idx], c3.quatC[idx], u));
dst.kleinCSize =[0, 1, 2].map((idx) => catmullRom(c0.kleinCSize[idx], c1.kleinCSize[idx], c2.kleinCSize[idx], c3.kleinCSize[idx], u));
dst.mengerRot =[0, 1].map((idx) => catmullRom(c0.mengerRot[idx], c1.mengerRot[idx], c2.mengerRot[idx], c3.mengerRot[idx], u));
dst.juliabulbC =[0, 1, 2].map((idx) => catmullRom(c0.juliabulbC[idx], c1.juliabulbC[idx], c2.juliabulbC[idx], c3.juliabulbC[idx], u));
const focusDist = catmullRomPositiveLog(c0.focusDist, c1.focusDist, c2.focusDist, c3.focusDist, u, 1e-10);
dst.orbitDist = focusDist;
dst.focusDist = focusDist;
dst.surfaceDE = catmullRomPositiveLog(c0.surfaceDE, c1.surfaceDE, c2.surfaceDE, c3.surfaceDE, u, 1e-10);
dst.baseDist = catmullRomPositiveLog(c0.baseScale, c1.baseScale, c2.baseScale, c3.baseScale, u, 1e-10);
dst.baseScale = dst.baseDist;
dst.dofAperture = clamp(catmullRom(c0.dofAperture, c1.dofAperture, c2.dofAperture, c3.dofAperture, u), 0.0, 0.2);
dst.glowStrength = clamp(catmullRom(c0.glowStrength, c1.glowStrength, c2.glowStrength, c3.glowStrength, u), 0.0, 4.0);
const matSrc = baseKf.cam3d;
dst.materialId = matSrc.materialId;
dst.enableDof = matSrc.enableDof;
dst.enableRefl = matSrc.enableRefl;
return true;
}
}
const UTF8 = new TextEncoder();
function ebmlUInt(val){
let n = BigInt(val);
if(n < 0n) n = 0n;
const bytes =[];
do{
bytes.unshift(Number(n & 0xFFn));
n >>= 8n;
} while(n > 0n);
return new Uint8Array(bytes);
}
function ebmlFloat64(val){
const buf = new ArrayBuffer(8);
new DataView(buf).setFloat64(0, val, false);
return new Uint8Array(buf);
}
function ebmlString(str){
return UTF8.encode(str);
}
function ebmlVintSize(len){
const n = BigInt(len);
for(let width = 1; width <= 8; width++){
const maxVal =(1n << BigInt(7 * width)) - 2n;
if(n <= maxVal){
const out = new Uint8Array(width);
let rem = n;
for(let i = width - 1; i >= 0; i--){
out[i] = Number(rem & 0xFFn);
rem >>= 8n;
}
out[0] |= 1 <<(8 - width);
return out;
}
}
throw new Error('EBML element too large');
}
function concatBytes(parts){
let total = 0;
for(let i = 0; i < parts.length; i++) total += parts[i].length;
const out = new Uint8Array(total);
let off = 0;
for(let i = 0; i < parts.length; i++){
out.set(parts[i], off);
off += parts[i].length;
}
return out;
}
function ebmlEl(idBytes, data){
const sizeBytes = ebmlVintSize(data.length);
return concatBytes([new Uint8Array(idBytes), sizeBytes, data]);
}
class WebMMuxer{
constructor({ width, height, fps, codecId, durationMs}){
this.width = width | 0;
this.height = height | 0;
this.fps = fps;
this.codecId = codecId;
this.durationMs = durationMs;
this.clusters =[];
this.curClusterTimeMs = 0;
this.curBlocks =[];
}
addEncodedChunk(dataBytes, timestampUs, isKey){
const tsMs = Math.max(0, Math.round(timestampUs / 1000));
if(
this.curBlocks.length === 0 ||
(isKey && tsMs - this.curClusterTimeMs >= 2000) ||
tsMs - this.curClusterTimeMs >= 30000
){
this._flushCluster();
this.curClusterTimeMs = tsMs;
}
const relMs = clamp(tsMs - this.curClusterTimeMs, -32768, 32767);
const hdr = new Uint8Array(4);
hdr[0] = 0x81;
new DataView(hdr.buffer).setInt16(1, relMs, false);
hdr[3] = isKey ? 0x80 : 0x00;
const blockData = concatBytes([hdr, dataBytes]);
this.curBlocks.push(ebmlEl([0xA3], blockData));
}
_flushCluster(){
if(this.curBlocks.length === 0) return;
const timecodeEl = ebmlEl([0xE7], ebmlUInt(this.curClusterTimeMs));
const clusterPayload = concatBytes([timecodeEl, ...this.curBlocks]);
this.clusters.push(ebmlEl([0x1F, 0x43, 0xB6, 0x75], clusterPayload));
this.curBlocks =[];
}
finalizeBlob(){
this._flushCluster();
const ebmlHeader = ebmlEl([0x1A, 0x45, 0xDF, 0xA3], concatBytes([
ebmlEl([0x42, 0x86], ebmlUInt(1)),
ebmlEl([0x42, 0xF7], ebmlUInt(1)),
ebmlEl([0x42, 0xF2], ebmlUInt(4)),
ebmlEl([0x42, 0xF3], ebmlUInt(8)),
ebmlEl([0x42, 0x82], ebmlString('webm')),
ebmlEl([0x42, 0x87], ebmlUInt(4)),
ebmlEl([0x42, 0x85], ebmlUInt(2)),
]));
const infoEl = ebmlEl([0x15, 0x49, 0xA9, 0x66], concatBytes([
ebmlEl([0x2A, 0xD7, 0xB1], ebmlUInt(1000000)),
ebmlEl([0x4D, 0x80], ebmlString('Fractol42WebM')),
ebmlEl([0x57, 0x41], ebmlString('Fractol42WebM')),
ebmlEl([0x44, 0x89], ebmlFloat64(this.durationMs)),
]));
const videoEl = ebmlEl([0xE0], concatBytes([
ebmlEl([0xB0], ebmlUInt(this.width)),
ebmlEl([0xBA], ebmlUInt(this.height)),
]));
const defaultDurNs = Math.max(1, Math.round(1_000_000_000 / Math.max(1, this.fps)));
const trackEntryEl = ebmlEl([0xAE], concatBytes([
ebmlEl([0xD7], ebmlUInt(1)),
ebmlEl([0x73, 0xC5], ebmlUInt(1)),
ebmlEl([0x83], ebmlUInt(1)),
ebmlEl([0x9C], ebmlUInt(0)),
ebmlEl([0x86], ebmlString(this.codecId)),
ebmlEl([0x23, 0xE3, 0x83], ebmlUInt(defaultDurNs)),
videoEl,
]));
const tracksEl = ebmlEl([0x16, 0x54, 0xAE, 0x6B], trackEntryEl);
const segmentPayload = concatBytes([infoEl, tracksEl, ...this.clusters]);
const segmentEl = ebmlEl([0x18, 0x53, 0x80, 0x67], segmentPayload);
return new Blob([ebmlHeader, segmentEl],{ type: 'video/webm'});
}
}
function triggerDownload(blob, filename){
if(typeof document === 'undefined') return;
const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = filename;
document.body.appendChild(a);
a.click();
a.remove();
setTimeout(() => URL.revokeObjectURL(url), 4000);
}
async function selectWebCodecsConfig(width, height, fps){
if(typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined'){
return null;
}
const bitrate = Math.max(1_200_000, Math.round(width * height * fps * 0.18));
const candidates =[
{ codec: 'vp8', webmCodecId: 'V_VP8', hardwareAcceleration: 'prefer-software', latencyMode: 'realtime'},
{ codec: 'vp09.00.10.08', webmCodecId: 'V_VP9', hardwareAcceleration: 'prefer-software', latencyMode: 'realtime'},
{ codec: 'vp8', webmCodecId: 'V_VP8', latencyMode: 'realtime'},
{ codec: 'vp09.00.10.08', webmCodecId: 'V_VP9', latencyMode: 'quality'},
];
for(const cand of candidates){
try{
const cfg ={
codec: cand.codec,
width,
height,
bitrate,
framerate: fps,
latencyMode: cand.latencyMode,
};
if(cand.hardwareAcceleration) cfg.hardwareAcceleration = cand.hardwareAcceleration;
const support = await VideoEncoder.isConfigSupported(cfg);
if(support && support.supported){
return{ config: cfg, webmCodecId: cand.webmCodecId};
}
} catch(_){
}
}
return null;
}
async function exportWithMediaRecorder({
timeline,
renderer,
cam,
requestOrbitSync,
totalFrames,
fps,
filename,
onProgress,
}){
const canvas = renderer.canvas;
if(typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined'){
throw new Error('Neither WebCodecs VideoEncoder nor MediaRecorder is available in this browser.');
}
const mimeCandidates =[
'video/webm;codecs=vp9',
'video/webm;codecs=vp8',
'video/webm',
];
let mimeType = '';
for(const m of mimeCandidates){
if(MediaRecorder.isTypeSupported(m)){
mimeType = m;
break;
}
}
const stream = canvas.captureStream(fps);
const recorder = mimeType ? new MediaRecorder(stream,{ mimeType}) : new MediaRecorder(stream);
const chunks =[];
recorder.ondataavailable =(ev) =>{
if(ev.data && ev.data.size > 0) chunks.push(ev.data);
};
const stopPromise = new Promise((resolve) =>{
recorder.onstop =() => resolve();
});
recorder.start();
const frameDelayMs = Math.max(1, Math.round(1000 / fps));
for(let i = 0; i < totalFrames; i++){
const tNorm = totalFrames > 1 ? i /(totalFrames - 1) : 0.0;
timeline.sampleAt(tNorm, cam);
if(!is3DFractal(cam.fractal) && cam.fractal !== FRACTAL_NOVA && typeof requestOrbitSync === 'function'){
const ref = await requestOrbitSync(cam);
if(ref && renderer.uploadReference) renderer.uploadReference(ref);
}
renderer.renderFrame(cam, 0, 1, 0);
if(renderer.device?.queue?.onSubmittedWorkDone){
await renderer.device.queue.onSubmittedWorkDone();
}
onProgress?.((i + 1) / totalFrames, i + 1, totalFrames);
await new Promise((r) => setTimeout(r, frameDelayMs));
}
recorder.stop();
await stopPromise;
const blob = new Blob(chunks,{ type: mimeType || 'video/webm'});
triggerDownload(blob, filename);
return{ filename, frames: totalFrames, bytes: blob.size, codec: mimeType || 'MediaRecorder'};
}
export async function exportTimelineVideo({
timeline,
renderer,
cam,
requestOrbitSync,
durationSec = 6,
fps = 30,
width,
height,
onProgress,
}){
if(!timeline || timeline.getKeyframes().length === 0){
throw new Error('Timeline has no keyframes to export.');
}
if(!renderer || !renderer.canvas){
throw new Error('Renderer canvas is unavailable.');
}
const canvas = renderer.canvas;
const targetW = Math.max(64,(width || canvas.width || 1280) & ~1);
const targetH = Math.max(64,(height || canvas.height || 720) & ~1);
const effFps = clamp(Math.round(fps || 30), 1, 120);
const effDur = Math.max(0.1, Number(durationSec) || 6);
const totalFrames = Math.max(1, Math.round(effDur * effFps));
const savedW = canvas.width;
const savedH = canvas.height;
const savedSnap = snapshotCamera(cam, 'restore');
const meta = FRACTALS[cam.fractal] ||{ slug: 'fractal'};
const filename = `fractol_timeline_${meta.slug}.webm`;
try{
canvas.width = targetW;
canvas.height = targetH;
const selected = await selectWebCodecsConfig(targetW, targetH, effFps);
if(!selected){
return await exportWithMediaRecorder({
timeline,
renderer,
cam,
requestOrbitSync,
totalFrames,
fps: effFps,
filename,
onProgress,
});
}
const muxer = new WebMMuxer({
width: targetW,
height: targetH,
fps: effFps,
codecId: selected.webmCodecId,
durationMs:(totalFrames / effFps) * 1000.0,
});
let encoderError = null;
const encoder = new VideoEncoder({
output:(chunk) =>{
const buf = new Uint8Array(chunk.byteLength);
chunk.copyTo(buf);
muxer.addEncodedChunk(buf, chunk.timestamp, chunk.type === 'key');
},
error:(err) =>{
encoderError = err;
},
});
encoder.configure(selected.config);
const frameDurUs = Math.round(1_000_000 / effFps);
const keyInterval = Math.max(1, Math.round(effFps * 2));
const stageCanvas = document.createElement('canvas');
stageCanvas.width = targetW;
stageCanvas.height = targetH;
const stageCtx = stageCanvas.getContext('2d',{ willReadFrequently: false});
for(let i = 0; i < totalFrames; i++){
if(encoderError) throw encoderError;
const tNorm = totalFrames > 1 ? i /(totalFrames - 1) : 0.0;
timeline.sampleAt(tNorm, cam);
if(!is3DFractal(cam.fractal) && cam.fractal !== FRACTAL_NOVA && typeof requestOrbitSync === 'function'){
const ref = await requestOrbitSync(cam);
if(ref && renderer.uploadReference) renderer.uploadReference(ref);
}
const spp = is3DFractal(cam.fractal) ? 2 : 1;
for(let s = 0; s < spp; s++){
renderer.renderFrame(cam, s, 1, 0);
}
if(stageCtx){
stageCtx.drawImage(canvas, 0, 0, targetW, targetH);
}
if(renderer.device?.queue?.onSubmittedWorkDone){
await renderer.device.queue.onSubmittedWorkDone();
}
while(encoder.encodeQueueSize > 8){
if(encoderError) throw encoderError;
await new Promise((r) => setTimeout(r, 4));
}
const frame = new VideoFrame(stageCtx ? stageCanvas : canvas,{
timestamp: i * frameDurUs,
duration: frameDurUs,
});
try{
encoder.encode(frame,{ keyFrame:(i % keyInterval) === 0});
} finally{
frame.close();
}
onProgress?.((i + 1) / totalFrames, i + 1, totalFrames);
if((i & 3) === 3){
await new Promise((r) => setTimeout(r, 0));
}
}
await encoder.flush();
encoder.close();
if(encoderError) throw encoderError;
const blob = muxer.finalizeBlob();
triggerDownload(blob, filename);
return{
filename,
frames: totalFrames,
bytes: blob.size,
codec: selected.config.codec,
};
} finally{
canvas.width = savedW;
canvas.height = savedH;
applySnapshotToCamera(savedSnap, cam);
}
}
