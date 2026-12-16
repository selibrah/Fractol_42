'use strict';
const ORBIT_TEX_W = 1024;
const DISABLED_R_SQ_E = -1000000000;
let wasmExports = null;
let wasmInitPromise = null;
let wasmFailed = false;
let inBufPtr = 0;
let inBufBytes = 0;
async function ensureWasm(){
if(wasmExports) return wasmExports;
if(wasmFailed) return null;
if(!wasmInitPromise){
wasmInitPromise =(async() =>{
try{
const wasmUrl =(typeof self !== 'undefined' && self.location && self.location.href)
? new URL('./perturbation_simd.9c81f628.wasm', self.location.href)
: './perturbation_simd.9c81f628.wasm';
let inst;
if(typeof WebAssembly.instantiateStreaming === 'function'){
try{
inst = await WebAssembly.instantiateStreaming(fetch(wasmUrl),{});
} catch(_){
const resp = await fetch(wasmUrl);
if(!resp.ok) throw new Error(`HTTP ${resp.status}`);
const bytes = await resp.arrayBuffer();
inst = await WebAssembly.instantiate(bytes,{});
}
} else{
const resp = await fetch(wasmUrl);
if(!resp.ok) throw new Error(`HTTP ${resp.status}`);
const bytes = await resp.arrayBuffer();
inst = await WebAssembly.instantiate(bytes,{});
}
wasmExports = inst.instance.exports;
return wasmExports;
} catch(_err){
wasmFailed = true;
return null;
}
})();
}
return wasmInitPromise;
}
function bigIntToLimbs(big, limbCount, outArr, outOffset){
outArr.fill(0, outOffset, outOffset + limbCount);
if(big === 0n) return 0;
const sign = big < 0n ? 1 : 0;
const abs = sign ? -big : big;
const hex = abs.toString(16);
let end = hex.length;
for(let i = 0; i < limbCount && end > 0; i++){
const start = Math.max(0, end - 8);
outArr[outOffset + i] = parseInt(hex.slice(start, end), 16) >>> 0;
end = start;
}
return sign;
}
function limbsToBigInt(u32View, sign){
let hi = u32View.length - 1;
while(hi >= 0 && u32View[hi] === 0) hi--;
if(hi < 0) return 0n;
let hex = u32View[hi].toString(16);
for(let i = hi - 1; i >= 0; i--){
hex += u32View[i].toString(16).padStart(8, '0');
}
const mag = BigInt('0x' + hex);
return sign ? -mag : mag;
}
function runWasmReference(wasm, params){
const t0 = performance.now();
const{
gen,
fractal,
centerReBig,
centerImBig,
fracBits,
juliaReBig,
juliaImBig,
log2Px,
maxIter,
width,
height
} = params;
const fb = Math.max(64, fracBits | 0);
const limbCount =(fb + 63) >> 5;
const neededBytes = 4 * limbCount * 4;
if(neededBytes > inBufBytes){
if(inBufPtr !== 0){
wasm.wasm_free(inBufPtr, inBufBytes);
}
inBufPtr = wasm.wasm_alloc(neededBytes);
inBufBytes = neededBytes;
}
const memU32 = new Uint32Array(wasm.memory.buffer);
const baseIdx = inBufPtr >>> 2;
const cReOff = baseIdx;
const cImOff = baseIdx + limbCount;
const jReOff = baseIdx + limbCount * 2;
const jImOff = baseIdx + limbCount * 3;
const cReSign = bigIntToLimbs(centerReBig, limbCount, memU32, cReOff);
const cImSign = bigIntToLimbs(centerImBig, limbCount, memU32, cImOff);
const jReSign = bigIntToLimbs(juliaReBig, limbCount, memU32, jReOff);
const jImSign = bigIntToLimbs(juliaImBig, limbCount, memU32, jImOff);
const resPtr = wasm.compute_reference(
fractal >>> 0,
cReOff << 2,
cReSign >>> 0,
cImOff << 2,
cImSign >>> 0,
jReOff << 2,
jReSign >>> 0,
jImOff << 2,
jImSign >>> 0,
limbCount >>> 0,
fb >>> 0,
log2Px,
maxIter >>> 0,
width >>> 0,
height >>> 0
);
const buf = wasm.memory.buffer;
const hdrU32 = new Uint32Array(buf, resPtr, 19);
const hdrI32 = new Int32Array(buf, resPtr, 19);
const refRePtr = hdrU32[0];
const refImPtr = hdrU32[1];
const refLimbsLen = hdrU32[2];
const refReSign = hdrU32[3];
const refImSign = hdrU32[4];
const orbitPtr = hdrU32[5];
const orbitLen = hdrU32[6];
const blaPtr = hdrU32[7];
const blaLen = hdrU32[8];
const blaLevelsPtr = hdrU32[9];
const blaLevelsLen = hdrU32[10];
const refLen = hdrU32[11];
const critOffset = hdrU32[12];
const critLen = hdrU32[13];
const detectedPeriod = hdrU32[14];
const blaType = hdrU32[15];
const blaNumLevels = hdrU32[17];
const blaMaxRSqE = hdrI32[18];
const refReBig = limbsToBigInt(new Uint32Array(buf, refRePtr, refLimbsLen), refReSign);
const refImBig = limbsToBigInt(new Uint32Array(buf, refImPtr, refLimbsLen), refImSign);
const totalPoints = orbitLen >>> 1;
const orbitTexH = Math.max(1, Math.ceil(totalPoints / ORBIT_TEX_W));
const orbitData = new Float32Array(ORBIT_TEX_W * orbitTexH * 2);
if(orbitLen > 0){
orbitData.set(new Float32Array(buf, orbitPtr, orbitLen));
}
const blaData = blaLen > 0
? new Uint32Array(buf, blaPtr, blaLen).slice()
: new Uint32Array(0);
const blaLevels = blaLevelsLen > 0
? new Uint32Array(buf, blaLevelsPtr, blaLevelsLen).slice()
: new Uint32Array(0);
const buildMs = performance.now() - t0;
return{
gen,
fractal,
refReBig,
refImBig,
fracBits,
refLen,
critOffset,
critLen,
detectedPeriod,
orbitData,
orbitTexW: ORBIT_TEX_W,
orbitTexH,
blaType,
blaData,
blaLevels,
blaNumLevels,
blaMaxRSqE,
engine: 'wasm-simd',
buildMs,
blaBuildMs: 0
};
}
function toFloat32(big, fracBits){
if(big === 0n) return 0;
const neg = big < 0n;
const abs = neg ? -big : big;
const hex = abs.toString(16);
const topNibble = parseInt(hex[0], 16);
const bitLen =(hex.length - 1) * 4 +(32 - Math.clz32(topNibble));
const trueExp = bitLen - fracBits;
if(trueExp < -150) return 0;
if(trueExp > 128) return neg ? -Infinity : Infinity;
const shift = bitLen - 53;
let mant;
if(shift > 0){
mant = Number(abs >> BigInt(shift));
} else if(shift < 0){
mant = Number(abs) * Math.pow(2, -shift);
} else{
mant = Number(abs);
}
const val = mant * Math.pow(2, trueExp - 53);
return Math.fround(neg ? -val : val);
}
function offsetToBigFixed(scaledCoeff, eFloor, fracBits){
if(scaledCoeff === 0) return 0n;
const neg = scaledCoeff < 0;
const abs = neg ? -scaledCoeff : scaledCoeff;
const mInt = BigInt(Math.round(abs * 1073741824));
if(mInt === 0n) return 0n;
const shift = fracBits + eFloor - 30;
const res = shift >= 0 ?(mInt << BigInt(shift)) :(mInt >> BigInt(-shift));
return neg ? -res : res;
}
function traceOrbitJS(fractal, z0Re, z0Im, cRe, cIm, maxIter, fracBits, periodBits, checkPeriod){
const fracBitsBig = BigInt(fracBits);
const escThresh = 65536n << fracBitsBig;
const periodShift = fracBits - periodBits;
const periodThresh =(checkPeriod && periodBits > 0 && periodShift > 0) ?(1n << BigInt(periodShift)) : 0n;
const pts =[];
let zr = z0Re;
let zi = z0Im;
pts.push(toFloat32(zr, fracBits), toFloat32(zi, fracBits));
let steps = 0;
let detectedPeriod = 0;
if(fractal === 6){
let pzr = 0n;
let pzi = 0n;
const cReal = cRe;
const pReal = cIm;
for(let i = 0; i < maxIter; i++){
const ax = zr < 0n ? -zr : zr;
const ay = zi < 0n ? -zi : zi;
const xr2 =(ax * ax) >> fracBitsBig;
const yi2 =(ay * ay) >> fracBitsBig;
const mag2 = xr2 + yi2;
if(mag2 > escThresh) break;
const sumAbs = ax + ay;
const s2 =(sumAbs * sumAbs) >> fracBitsBig;
let twoAbsXY = s2 - mag2;
if(twoAbsXY < 0n) twoAbsXY = 0n;
const sameSign =(zr >= 0n) ===(zi >= 0n);
const twoXY = sameSign ? twoAbsXY : -twoAbsXY;
const nzr =(xr2 - yi2) + cReal +((pReal * pzr) >> fracBitsBig);
const nzi = twoXY +((pReal * pzi) >> fracBitsBig);
pzr = zr;
pzi = zi;
zr = nzr;
zi = nzi;
steps++;
pts.push(toFloat32(zr, fracBits), toFloat32(zi, fracBits));
}
return{ pts, len: steps, period: 0};
}
for(let i = 0; i < maxIter; i++){
const ax = zr < 0n ? -zr : zr;
const ay = zi < 0n ? -zi : zi;
const xr2 =(ax * ax) >> fracBitsBig;
const yi2 =(ay * ay) >> fracBitsBig;
const mag2 = xr2 + yi2;
if(mag2 > escThresh) break;
const sumAbs = ax + ay;
const s2 =(sumAbs * sumAbs) >> fracBitsBig;
let twoAbsXY = s2 - mag2;
if(twoAbsXY < 0n) twoAbsXY = 0n;
let twoXY;
if(fractal === 2 || fractal === 5){
twoXY = twoAbsXY;
} else if(fractal === 3){
twoXY =((zr >= 0n) ===(zi >= 0n)) ? -twoAbsXY : twoAbsXY;
} else{
twoXY =((zr >= 0n) ===(zi >= 0n)) ? twoAbsXY : -twoAbsXY;
}
let diffXY = xr2 - yi2;
if(fractal === 4 || fractal === 5){
if(diffXY < 0n) diffXY = -diffXY;
}
zr = diffXY + cRe;
zi = twoXY + cIm;
steps++;
pts.push(toFloat32(zr, fracBits), toFloat32(zi, fracBits));
if(periodThresh > 0n && steps >= 4){
const azr = zr < 0n ? -zr : zr;
const azi = zi < 0n ? -zi : zi;
if(azr < periodThresh && azi < periodThresh){
detectedPeriod = steps;
break;
}
}
}
return{ pts, len: steps, period: detectedPeriod};
}
function runJSReference(params){
const t0 = performance.now();
const{
gen,
fractal,
centerReBig,
centerImBig,
fracBits,
juliaReBig,
juliaImBig,
log2Px,
maxIter,
width,
height
} = params;
const emptyBla = new Uint32Array(0);
const emptyLvls = new Uint32Array(0);
if(fractal === 7){
const orbitTexH = 1;
const orbitData = new Float32Array(ORBIT_TEX_W * orbitTexH * 2);
return{
gen,
fractal,
refReBig: centerReBig,
refImBig: centerImBig,
fracBits,
refLen: 1,
critOffset: 0,
critLen: 0,
detectedPeriod: 0,
orbitData,
orbitTexW: ORBIT_TEX_W,
orbitTexH,
blaType: 0,
blaData: emptyBla,
blaLevels: emptyLvls,
blaNumLevels: 0,
blaMaxRSqE: DISABLED_R_SQ_E,
engine: 'js-bigint',
buildMs: performance.now() - t0,
blaBuildMs: 0
};
}
const isJuliaLike =(fractal === 1 || fractal === 6);
const checkPeriod =(fractal !== 1 && fractal !== 6);
const periodBits = Math.max(64, Math.ceil(-log2Px) + 24);
let bestReBig = centerReBig;
let bestImBig = centerImBig;
let best = isJuliaLike
? traceOrbitJS(fractal, bestReBig, bestImBig, juliaReBig, juliaImBig, maxIter, fracBits, 0, false)
: traceOrbitJS(fractal, 0n, 0n, bestReBig, bestImBig, maxIter, fracBits, periodBits, checkPeriod);
if(best.period === 0 && best.len < maxIter &&(performance.now() - t0) < 25 && width >= 16 && height >= 16){
const offs =[-0.3, 0.0, 0.3];
const imSgn =(fractal === 2 || fractal === 5) ? 1.0 : -1.0;
const eFloor = Math.floor(log2Px);
const pxFrac = Math.pow(2, log2Px - eFloor);
for(let gy = 0; gy < 3 && best.period === 0 && best.len < maxIter; gy++){
for(let gx = 0; gx < 3 && best.period === 0 && best.len < maxIter; gx++){
if(gx === 1 && gy === 1) continue;
if((performance.now() - t0) >= 25) break;
const dxPx = offs[gx] * width;
const dyPx = offs[gy] * height * imSgn;
const candRe = centerReBig + offsetToBigFixed(dxPx * pxFrac, eFloor, fracBits);
const candIm = centerImBig + offsetToBigFixed(dyPx * pxFrac, eFloor, fracBits);
const cand = isJuliaLike
? traceOrbitJS(fractal, candRe, candIm, juliaReBig, juliaImBig, maxIter, fracBits, 0, false)
: traceOrbitJS(fractal, 0n, 0n, candRe, candIm, maxIter, fracBits, periodBits, checkPeriod);
if(cand.period > 0 || cand.len > best.len){
best = cand;
bestReBig = candRe;
bestImBig = candIm;
}
}
}
}
const refLen = best.len;
const detectedPeriod = best.period;
const allPts = best.pts;
let critOffset = 0;
let critLen = refLen;
if(fractal === 1){
critOffset = allPts.length >> 1;
const crit = traceOrbitJS(fractal, 0n, 0n, juliaReBig, juliaImBig, maxIter, fracBits, 0, false);
critLen = crit.len;
for(let i = 0; i < crit.pts.length; i++){
allPts.push(crit.pts[i]);
}
}
const totalPoints = allPts.length >> 1;
const orbitTexH = Math.max(1, Math.ceil(totalPoints / ORBIT_TEX_W));
const orbitData = new Float32Array(ORBIT_TEX_W * orbitTexH * 2);
orbitData.set(allPts);
return{
gen,
fractal,
refReBig: bestReBig,
refImBig: bestImBig,
fracBits,
refLen,
critOffset,
critLen,
detectedPeriod,
orbitData,
orbitTexW: ORBIT_TEX_W,
orbitTexH,
blaType: 0,
blaData: emptyBla,
blaLevels: emptyLvls,
blaNumLevels: 0,
blaMaxRSqE: DISABLED_R_SQ_E,
engine: 'js-bigint',
buildMs: performance.now() - t0,
blaBuildMs: 0
};
}
self.onmessage = async(e) =>{
const wasm = await ensureWasm();
const res = wasm ? runWasmReference(wasm, e.data) : runJSReference(e.data);
self.postMessage(res,[res.orbitData.buffer, res.blaData.buffer, res.blaLevels.buffer]);
};
