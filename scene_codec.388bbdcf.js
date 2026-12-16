'use strict';
import{
FRACTALS,
EXTRA_3D_BY_ID,
is3DFractal,
} from './engine.2a25c30c.js';
const CODEC_VERSION = 1;
const MAX_HASH_LENGTH = 32768;
function bytesToBase64Url(bytes){
let bin = '';
const chunkSize = 0x8000;
for(let i = 0; i < bytes.length; i += chunkSize){
bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
}
return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function base64UrlToBytes(b64u){
const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
const pad =(4 -(b64.length & 3)) & 3;
const padded = b64 + '='.repeat(pad);
const bin = atob(padded);
const out = new Uint8Array(bin.length);
for(let i = 0; i < bin.length; i++){
out[i] = bin.charCodeAt(i);
}
return out;
}
function bigIntToSignedHex(v){
const big = typeof v === 'bigint' ? v : 0n;
if(big === 0n) return '0';
return big < 0n ? `-${(-big).toString(16)}` : big.toString(16);
}
function signedHexToBigInt(s){
if(typeof s !== 'string' || s.length === 0 || s.length > 4096){
throw new Error('Invalid BigInt hex string');
}
const neg = s.charCodeAt(0) === 45;
const body = neg ? s.slice(1) : s;
if(!/^[0-9a-fA-F]+$/.test(body)){
throw new Error('Malformed BigInt hex digits');
}
const val = BigInt(`0x${body}`);
return neg ? -val : val;
}
function finiteNum(v, fallback){
return(typeof v === 'number' && Number.isFinite(v)) ? v : fallback;
}
function finiteVec(arr, len, fallback){
if(!Array.isArray(arr) || arr.length < len) return fallback.slice();
const out = new Array(len);
for(let i = 0; i < len; i++){
if(typeof arr[i] !== 'number' || !Number.isFinite(arr[i])){
return fallback.slice();
}
out[i] = arr[i];
}
return out;
}
function deriveParamA(fractal, c3){
if(fractal >= 14){
return finiteNum(c3.extraParam, EXTRA_3D_BY_ID.get(fractal)?.paramDefault ?? 1.0);
}
if(typeof c3.paramA === 'number' && Number.isFinite(c3.paramA)) return c3.paramA;
if(fractal === 9) return finiteNum(c3.boxScale, -2.0);
if(fractal === 12) return finiteNum(c3.mengerScale, 3.0);
if(fractal === 11) return finiteNum(c3.kleinR, 1.0);
return finiteNum(c3.bulbPower, 8.0);
}
export function encodeSceneToHash(cam, extraFlags = 0){
const c3 = cam.cam3d ||{};
const pos = finiteVec(c3.pos ?? c3.eye, 3,[0.0, 0.9, 2.6]);
const fov = finiteNum(c3.fov ?? c3.fovDeg, 48.0);
const paramA = deriveParamA(cam.fractal, c3);
const surfaceDE = finiteNum(c3.surfaceDE, 1.5);
const focusDist = finiteNum(c3.focusDist ?? c3.orbitDist, 2.65);
const baseScale = finiteNum(c3.baseScale ?? c3.baseDist, 2.65);
const dofAperture = finiteNum(
c3.dofAperture,
Math.min(0.045, Math.max(1e-10, focusDist * 0.01))
);
const matId =((c3.materialId | 0) % 5 + 5) % 5;
const glowStrength = finiteNum(c3.glowStrength, matId === 3 ? 0.95 :(matId === 4 ? 0.62 : 0.48));
const payload ={
v: CODEC_VERSION,
f: cam.fractal | 0,
p: cam.paletteId | 0,
e: finiteNum(cam.exposure, 1.05),
is: finiteNum(cam.iterScale, 1.0),
ei: cam.explicitMaxIter | 0,
ds: finiteNum(cam.deStrength, 1.0),
dp: finiteNum(cam.dePixelScale, 1.0),
r2: Boolean(cam.relief2D),
bl: Boolean(cam.enableBloom),
xf: extraFlags | 0,
fb: Math.max(64, cam.fracBits | 0),
lp: finiteNum(cam.log2PixelSize, -8.0),
cr: bigIntToSignedHex(cam.centerReBig),
ci: bigIntToSignedHex(cam.centerImBig),
jr: bigIntToSignedHex(cam.juliaReBig),
ji: bigIntToSignedHex(cam.juliaImBig),
c3:{
pos,
yaw: finiteNum(c3.yaw, 0.78),
pitch: finiteNum(c3.pitch, 0.52),
roll: finiteNum(c3.roll, 0.0),
fov,
paramA,
quatC: finiteVec(c3.quatC, 4,[-0.2, 0.6, 0.2, -0.2]),
materialId: matId,
enableDof: Boolean(c3.enableDof),
enableRefl: Boolean(c3.enableRefl),
focusDist,
dofAperture,
glowStrength,
surfaceDE,
baseScale,
bulbPower: finiteNum(c3.bulbPower, 8.0),
boxScale: finiteNum(c3.boxScale, -2.0),
kleinCSize: finiteVec(c3.kleinCSize, 3,[0.92436, 0.90756, 0.92436]),
kleinR: finiteNum(c3.kleinR, 1.0),
mengerRot: finiteVec(c3.mengerRot, 2,[0.16, 0.10]),
mengerScale: finiteNum(c3.mengerScale, 3.0),
juliabulbC: finiteVec(c3.juliabulbC, 3,[-0.48, 0.52, 0.24]),
},
};
const json = JSON.stringify(payload);
const bytes = new TextEncoder().encode(json);
return `#s=${bytesToBase64Url(bytes)}`;
}
function extractSceneToken(hashStr){
if(typeof hashStr !== 'string' || hashStr.length === 0 || hashStr.length > MAX_HASH_LENGTH){
return null;
}
let raw = hashStr.trim();
const hashPos = raw.indexOf('#');
if(hashPos >= 0){
raw = raw.slice(hashPos + 1);
}
if(raw.startsWith('s=')){
return raw.slice(2);
}
if(raw.includes('s=')){
const params = new URLSearchParams(raw);
const s = params.get('s');
return s && s.length > 0 ? s : null;
}
return null;
}
export function decodeSceneFromHash(hashStr, cam){
const fallbackFractal = cam ?(cam.fractal | 0) : 0;
try{
const token = extractSceneToken(hashStr);
if(!token || !/^[A-Za-z0-9_-]+$/.test(token)){
return{ ok: false, extraFlags: 0, fractal: fallbackFractal};
}
const bytes = base64UrlToBytes(token);
const json = new TextDecoder('utf-8',{ fatal: true}).decode(bytes);
const data = JSON.parse(json);
if(!data || typeof data !== 'object' || data.v !== CODEC_VERSION){
return{ ok: false, extraFlags: 0, fractal: fallbackFractal};
}
const fractal = data.f | 0;
if(!Number.isInteger(data.f) || fractal < 0 || fractal >= FRACTALS.length){
return{ ok: false, extraFlags: 0, fractal: fallbackFractal};
}
const fracBits = data.fb | 0;
if(!Number.isInteger(data.fb) || fracBits < 64 || fracBits > 16384){
return{ ok: false, extraFlags: 0, fractal: fallbackFractal};
}
const log2PixelSize = data.lp;
if(typeof log2PixelSize !== 'number' || !Number.isFinite(log2PixelSize) || log2PixelSize > 16 || log2PixelSize < -16000){
return{ ok: false, extraFlags: 0, fractal: fallbackFractal};
}
const centerReBig = signedHexToBigInt(data.cr);
const centerImBig = signedHexToBigInt(data.ci);
const juliaReBig = signedHexToBigInt(data.jr);
const juliaImBig = signedHexToBigInt(data.ji);
const c3 = data.c3;
if(!c3 || typeof c3 !== 'object'){
return{ ok: false, extraFlags: 0, fractal: fallbackFractal};
}
const pos = finiteVec(c3.pos, 3, null);
const quatC = finiteVec(c3.quatC, 4, null);
if(!pos || !quatC){
return{ ok: false, extraFlags: 0, fractal: fallbackFractal};
}
if(
typeof c3.yaw !== 'number' || !Number.isFinite(c3.yaw) ||
typeof c3.pitch !== 'number' || !Number.isFinite(c3.pitch) ||
typeof c3.fov !== 'number' || !Number.isFinite(c3.fov)
){
return{ ok: false, extraFlags: 0, fractal: fallbackFractal};
}
const extraFlags =(data.xf | 0);
if(cam){
cam.fractal = fractal;
cam.paletteId =(data.p | 0) & 7;
cam.exposure = Math.max(0.05, finiteNum(data.e, 1.05));
cam.iterScale = Math.max(0.1, finiteNum(data.is, 1.0));
cam.explicitMaxIter = Math.max(0, data.ei | 0);
cam.deStrength = finiteNum(data.ds, 1.0);
cam.dePixelScale = finiteNum(data.dp, 1.0);
cam.relief2D = Boolean(data.r2);
cam.enableBloom = Boolean(data.bl);
cam.fracBits = fracBits;
cam.log2PixelSize = log2PixelSize;
cam.centerReBig = centerReBig;
cam.centerImBig = centerImBig;
cam.juliaReBig = juliaReBig;
cam.juliaImBig = juliaImBig;
if(!cam.cam3d) cam.cam3d ={};
const dst3 = cam.cam3d;
dst3.eye = pos.slice();
if('pos' in dst3) dst3.pos = pos.slice();
dst3.yaw = c3.yaw;
dst3.pitch = c3.pitch;
dst3.roll = finiteNum(c3.roll, 0.0);
dst3.fovDeg = c3.fov;
if('fov' in dst3) dst3.fov = c3.fov;
dst3.orbitDist = Math.max(1e-10, finiteNum(c3.focusDist, 2.65));
dst3.focusDist = dst3.orbitDist;
dst3.baseDist = Math.max(1e-10, finiteNum(c3.baseScale, 2.65));
dst3.baseScale = dst3.baseDist;
dst3.surfaceDE = Math.max(1e-10, finiteNum(c3.surfaceDE, 1.5));
dst3.dofAperture = finiteNum(c3.dofAperture, Math.min(0.045, Math.max(1e-10, dst3.orbitDist * 0.01)));
const matId =((c3.materialId | 0) % 5 + 5) % 5;
dst3.glowStrength = finiteNum(c3.glowStrength, matId === 3 ? 0.95 :(matId === 4 ? 0.62 : 0.48));
const defExtra = fractal >= 14 ?(EXTRA_3D_BY_ID.get(fractal)?.paramDefault ?? 1.0) : 8.0;
dst3.paramA = finiteNum(c3.paramA, defExtra);
dst3.quatC = quatC.slice();
dst3.materialId = matId;
dst3.enableDof = Boolean(c3.enableDof);
dst3.enableRefl = Boolean(c3.enableRefl);
dst3.bulbPower = finiteNum(c3.bulbPower, fractal === 8 || fractal === 13 ? dst3.paramA : 8.0);
dst3.boxScale = finiteNum(c3.boxScale, fractal === 9 ? dst3.paramA : -2.0);
dst3.kleinCSize = finiteVec(c3.kleinCSize, 3,[0.92436, 0.90756, 0.92436]);
dst3.kleinR = finiteNum(c3.kleinR, fractal === 11 ? dst3.paramA : 1.0);
dst3.mengerRot = finiteVec(c3.mengerRot, 2,[0.16, 0.10]);
dst3.mengerScale = finiteNum(c3.mengerScale, fractal === 12 ? dst3.paramA : 3.0);
dst3.juliabulbC = finiteVec(c3.juliabulbC, 3,[-0.48, 0.52, 0.24]);
dst3.extraParam = fractal >= 14 ? dst3.paramA : finiteNum(c3.extraParam, 1.0);
}
return{ ok: true, extraFlags, fractal};
} catch(_){
return{ ok: false, extraFlags: 0, fractal: fallbackFractal};
}
}
