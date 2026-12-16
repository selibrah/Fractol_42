import{
EXTRA_3D_FRACTALS,
EXTRA_3D_BY_ID,
evalExtra3DDE,
registerExtra3DCPU,
hasExtra3DCPU,
} from './extra_3d_catalog.6c5b8ad7.js';
export{ EXTRA_3D_BY_ID};
export const FLAG_RELIEF_2D = 1;
export const FLAG_ENABLE_DOF = 2;
export const FLAG_ENABLE_REFL = 4;
export const FLAG_ENABLE_BLOOM = 8;
export const FLAG_DEEP_3D = 16;
export const FLAG_DISABLE_DE = 32;
export const FRACTAL_MANDELBROT = 0;
export const FRACTAL_JULIA = 1;
export const FRACTAL_BURNING_SHIP = 2;
export const FRACTAL_TRICORN = 3;
export const FRACTAL_CELTIC = 4;
export const FRACTAL_BUFFALO = 5;
export const FRACTAL_PHOENIX = 6;
export const FRACTAL_NOVA = 7;
export const FRACTAL_MANDELBULB = 8;
export const FRACTAL_MANDELBOX = 9;
export const FRACTAL_QUAT_JULIA = 10;
export const FRACTAL_KLEINIAN = 11;
export const FRACTAL_MENGER_KIFS = 12;
export const FRACTAL_JULIABULB = 13;
export const FRACTALS =[
{ id: 0, slug: 'mandelbrot', name: 'Mandelbrot', shortName: 'Mandelbrot', is3D: false, keyNum: 1, rightDragHint: null},
{ id: 1, slug: 'julia', name: 'Julia', shortName: 'Julia', is3D: false, keyNum: 2, rightDragHint: 'Right-drag morphs Julia c'},
{ id: 2, slug: 'burning_ship', name: 'Burning Ship', shortName: 'Ship', is3D: false, keyNum: 3, rightDragHint: null},
{ id: 3, slug: 'tricorn', name: 'Tricorn', shortName: 'Tricorn', is3D: false, keyNum: 4, rightDragHint: null},
{ id: 4, slug: 'celtic', name: 'Celtic', shortName: 'Celtic', is3D: false, keyNum: 5, rightDragHint: null},
{ id: 5, slug: 'buffalo', name: 'Buffalo', shortName: 'Buffalo', is3D: false, keyNum: 6, rightDragHint: null},
{ id: 6, slug: 'phoenix', name: 'Phoenix', shortName: 'Phoenix', is3D: false, keyNum: 7, rightDragHint: 'Right-drag morphs Phoenix (c, p)'},
{ id: 7, slug: 'nova_newton', name: 'Nova Newton', shortName: 'Nova', is3D: false, keyNum: 8, rightDragHint: 'Right-drag morphs Nova relaxation'},
{ id: 8, slug: 'mandelbulb_3d', name: 'Mandelbulb 3D', shortName: 'Bulb 3D', is3D: true, keyNum: 1, rightDragHint: 'Right-drag morphs power'},
{ id: 9, slug: 'mandelbox_3d', name: 'Mandelbox 3D', shortName: 'Box 3D', is3D: true, keyNum: 2, rightDragHint: 'Right-drag morphs box scale'},
{ id: 10, slug: 'quat_julia_3d', name: 'Quaternion Julia 3D', shortName: 'Quat 3D', is3D: true, keyNum: 3, rightDragHint: 'Right-drag morphs 4D slice c'},
{ id: 11, slug: 'kleinian_3d', name: 'Pseudo-Kleinian 3D', shortName: 'Kleinian 3D', is3D: true, keyNum: 4, rightDragHint: 'Right-drag morphs Kleinian fold'},
{ id: 12, slug: 'menger_kifs_3d', name: 'Menger KIFS 3D', shortName: 'Menger KIFS', is3D: true, keyNum: 5, rightDragHint: 'Right-drag morphs KIFS twist'},
{ id: 13, slug: 'juliabulb_3d', name: 'Juliabulb 3D', shortName: 'Juliabulb 3D', is3D: true, keyNum: 6, rightDragHint: 'Right-drag morphs 3D c'},
...EXTRA_3D_FRACTALS,
];
export const PALETTE_NAMES =[
'Arctic Sapphire',
'Solar Gold',
'Jade Azure',
'Neon Ultraviolet',
'Sakura Indigo',
'Emerald Bronze',
'Liquid Mercury',
'Studio Alabaster',
];
export const MATERIAL_NAMES =[
'Veined Marble',
'Forged Gold',
'Iridescent Opal',
'Bioluminescent',
'Translucent Jade',
];
const POW2_52 = 4503599627370496;
const POW2_54 = 18014398509481984;
const DEG_TO_RAD = Math.PI / 180.0;
const LN2 = Math.LN2;
export function is3DFractal(id){
return id >= FRACTAL_MANDELBULB;
}
export function usesReferenceOrbit2D(id){
return id < FRACTAL_MANDELBULB && id !== FRACTAL_NOVA;
}
export function imAxisSign(id){
return(id === FRACTAL_BURNING_SHIP || id === FRACTAL_BUFFALO) ? 1 : -1;
}
function clamp(v, lo, hi){
return v < lo ? lo :(v > hi ? hi : v);
}
function remainderTau(angle){
const tau = 2.0 * Math.PI;
return angle - Math.round(angle / tau) * tau;
}
export function splitDoubleDF(v){
const hi = Math.fround(v);
const lo = Math.fround(v - hi);
return[hi, lo];
}
export function floatToBigFixed(x, fracBits){
if(!x || !Number.isFinite(x)) return 0n;
const neg = x < 0;
const ax = neg ? -x : x;
let e = Math.floor(Math.log2(ax));
let m = ax * Math.pow(2, -e);
if(m >= 2.0){ m *= 0.5; e += 1;}
else if(m < 1.0){ m *= 2.0; e -= 1;}
const int53 = BigInt(Math.round(m * POW2_52));
const shift =(e - 52) + fracBits;
const absFixed = shift >= 0 ?(int53 << BigInt(shift)) :(int53 >> BigInt(-shift));
return neg ? -absFixed : absFixed;
}
export function pow2ToBigFixed(log2Val, fracBits){
const eFloor = Math.floor(log2Val);
const frac = log2Val - eFloor;
const val = Math.pow(2, frac);
const int53 = BigInt(Math.round(val * POW2_52));
const shift =(eFloor - 52) + fracBits;
return shift >= 0 ?(int53 << BigInt(shift)) :(int53 >> BigInt(-shift));
}
function bigIntBitLength(absVal){
if(absVal === 0n) return 0;
const hex = absVal.toString(16);
const topNib = parseInt(hex[0], 16);
const topBits = topNib >= 8 ? 4 :(topNib >= 4 ? 3 :(topNib >= 2 ? 2 : 1));
return(hex.length - 1) * 4 + topBits;
}
export function bigFixedToFloatExp(valBig, fracBits){
if(valBig === 0n) return{ m: 0.0, e: 0};
const neg = valBig < 0n;
const absVal = neg ? -valBig : valBig;
const bitLen = bigIntBitLength(absVal);
let top;
if(bitLen > 54){
top = Number(absVal >> BigInt(bitLen - 54));
} else{
top = Number(absVal) * Math.pow(2, 54 - bitLen);
}
let m =(neg ? -1.0 : 1.0) *(top / POW2_54);
let e = bitLen - fracBits;
if(Math.abs(m) >= 1.0){
m *= 0.5;
e += 1;
}
return{ m, e};
}
export function bigFixedToDouble(valBig, fracBits){
const fe = bigFixedToFloatExp(valBig, fracBits);
if(fe.m === 0.0 || fe.e < -1020) return 0.0;
if(fe.e > 1020) return fe.m < 0 ? -Infinity : Infinity;
return fe.m * Math.pow(2, fe.e);
}
export function bigFixedToDF(valBig, fracBits){
const d = bigFixedToDouble(valBig, fracBits);
const hi = Math.fround(d);
const remBig = valBig - floatToBigFixed(hi, fracBits);
const lo = Math.fround(bigFixedToDouble(remBig, fracBits));
return[hi, lo];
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
function feFromNumber(v){
return feNorm(v, 0);
}
function feFromLog2(log2Val){
const eFloor = Math.floor(log2Val);
const frac = log2Val - eFloor;
return feNorm(Math.pow(2, frac - 1.0), eFloor + 1);
}
function feNeg(a){
return{ m: -a.m, e: a.e};
}
function feAbs(a){
return{ m: Math.abs(a.m), e: a.e};
}
function feMul2(a){
return a.m === 0.0 ? a :{ m: a.m, e: a.e + 1};
}
function feAdd(a, b){
if(a.m === 0.0) return b;
if(b.m === 0.0) return a;
const diff = a.e - b.e;
if(diff >= 0){
if(diff > 28) return a;
return feNorm(a.m + b.m * Math.pow(2, -diff), a.e);
}
if(diff < -28) return b;
return feNorm(b.m + a.m * Math.pow(2, diff), b.e);
}
function feSub(a, b){
return feAdd(a, feNeg(b));
}
function feMul(a, b){
return feNorm(a.m * b.m, a.e + b.e);
}
function feDiv(a, b){
if(a.m === 0.0 || b.m === 0.0) return{ m: 0.0, e: 0};
return feNorm(a.m / b.m, a.e - b.e);
}
function feSqrt(a){
if(a.m <= 0.0) return{ m: 0.0, e: 0};
let e = a.e;
let m = a.m;
if(e & 1){
m *= 2.0;
e -= 1;
}
return feNorm(Math.sqrt(m), e >> 1);
}
function feLt(a, b){
if(a.m === 0.0) return b.m > 0.0;
if(b.m === 0.0) return a.m < 0.0;
if((a.m < 0.0) !==(b.m < 0.0)) return a.m < b.m;
if(a.e !== b.e) return a.m > 0.0 ? a.e < b.e : a.e > b.e;
return a.m < b.m;
}
function feToFloat(a){
if(a.m === 0.0 || a.e < -125) return 0.0;
if(a.e > 127) return a.m < 0 ? -1e38 : 1e38;
return a.m * Math.pow(2, a.e);
}
function feLog2Abs(a){
if(a.m === 0.0) return -Infinity;
return Math.log2(Math.abs(a.m)) + a.e;
}
function fe2Zero(){
return{ re:{ m: 0.0, e: 0}, im:{ m: 0.0, e: 0}};
}
function fe2Add(a, b){
return{ re: feAdd(a.re, b.re), im: feAdd(a.im, b.im)};
}
function fe2Mul(a, b){
return{
re: feSub(feMul(a.re, b.re), feMul(a.im, b.im)),
im: feAdd(feMul(a.re, b.im), feMul(a.im, b.re)),
};
}
function fe2Norm2(a){
return feAdd(feMul(a.re, a.re), feMul(a.im, a.im));
}
function fe2Hypot(a){
return feSqrt(fe2Norm2(a));
}
function boundRadius3D(type){
const ex = EXTRA_3D_BY_ID.get(type);
if(ex) return ex.boundR;
switch(type){
case FRACTAL_MANDELBOX: return 6.8;
case FRACTAL_KLEINIAN: return 4.2;
case FRACTAL_MENGER_KIFS: return 3.2;
case FRACTAL_QUAT_JULIA: return 2.2;
case FRACTAL_JULIABULB: return 1.85;
default: return 1.65;
}
}
export function effective3DMaxIter(type, cam3d, iterScale = 1.0){
const refScale = type === FRACTAL_MANDELBOX ? 3.5 :(type === FRACTAL_KLEINIAN ? 2.4 : 1.5);
const dRef = Math.max(cam3d.surfaceDE, 1e-10);
const depthBits = Math.max(0.0, Math.log2(Math.max(1.0, refScale / dRef)));
if(EXTRA_3D_BY_ID.has(type)){
const ex = EXTRA_3D_BY_ID.get(type);
return Math.floor(clamp((ex.maxIter + 0.35 * depthBits) * iterScale, 6, ex.maxIter + 8));
}
let baseIt = 12.0 + 1.5 * depthBits;
let maxCap = 48.0;
if(type === FRACTAL_MANDELBOX){
baseIt = 15.0 + 1.45 * depthBits;
maxCap = 56.0;
} else if(type === FRACTAL_KLEINIAN){
baseIt = 9.0 + 0.72 * depthBits;
maxCap = 26.0;
} else if(type === FRACTAL_MENGER_KIFS){
baseIt = 8.0 + 0.65 * depthBits;
maxCap = 24.0;
} else if(type === FRACTAL_QUAT_JULIA){
baseIt = 14.0 + 1.4 * depthBits;
maxCap = 40.0;
} else{
baseIt = 12.0 + 1.3 * depthBits;
maxCap = 32.0;
}
return Math.floor(clamp(baseIt * iterScale, 8.0, maxCap));
}
export function cpuEval3DDE(type, x, y, z, cam3d, maxIter){
if(type >= 14){
return evalExtra3DDE(type, x, y, z, cam3d.extraParam);
}
if(type === FRACTAL_MANDELBULB || type === FRACTAL_JULIABULB){
let zx = x, zy = y, zz = z;
let dr = 1.0;
let r = 0.0;
const power = cam3d.bulbPower;
const isJb = type === FRACTAL_JULIABULB;
const cx = isJb ? cam3d.juliabulbC[0] : x;
const cy = isJb ? cam3d.juliabulbC[1] : y;
const cz = isJb ? cam3d.juliabulbC[2] : z;
for(let i = 0; i < maxIter; ++i){
r = Math.sqrt(zx * zx + zy * zy + zz * zz);
if(r > 2.5) break;
let theta = Math.acos(clamp(zz / Math.max(r, 1e-15), -1.0, 1.0));
let phi = Math.atan2(zy, zx);
dr = Math.pow(r, power - 1.0) * power * dr +(isJb ? 0.0 : 1.0);
const zr = Math.pow(r, power);
theta *= power;
phi *= power;
const st = Math.sin(theta);
zx = zr * st * Math.cos(phi) + cx;
zy = zr * st * Math.sin(phi) + cy;
zz = zr * Math.cos(theta) + cz;
}
r = Math.sqrt(zx * zx + zy * zy + zz * zz);
return 0.5 * Math.log(Math.max(r, 1e-12)) * r / Math.max(dr, 1e-12);
}
if(type === FRACTAL_MANDELBOX){
let qx = x, qy = y, qz = z, qw = 1.0;
const scale = cam3d.boxScale;
const absScale = Math.abs(scale);
for(let i = 0; i < maxIter; ++i){
qx = clamp(qx, -1.0, 1.0) * 2.0 - qx;
qy = clamp(qy, -1.0, 1.0) * 2.0 - qy;
qz = clamp(qz, -1.0, 1.0) * 2.0 - qz;
const r2 = qx * qx + qy * qy + qz * qz;
if(r2 < 0.25){
qx *= 4.0; qy *= 4.0; qz *= 4.0; qw *= 4.0;
} else if(r2 < 1.0){
const inv = 1.0 / r2;
qx *= inv; qy *= inv; qz *= inv; qw *= inv;
}
qx = qx * scale + x;
qy = qy * scale + y;
qz = qz * scale + z;
qw = qw * absScale + 1.0;
if(qx * qx + qy * qy + qz * qz > 1e6) break;
}
const r = Math.sqrt(qx * qx + qy * qy + qz * qz);
return(r - Math.abs(scale - 1.0)) / Math.max(Math.abs(qw), 1e-12) -
Math.pow(absScale, 1.0 - maxIter);
}
if(type === FRACTAL_KLEINIAN){
let px = x, py = y, pz = z;
let deFac = 1.0;
const cx = cam3d.kleinCSize[0];
const cy = cam3d.kleinCSize[1];
const cz = cam3d.kleinCSize[2];
const rVal = cam3d.kleinR;
for(let i = 0; i < maxIter; ++i){
px = 2.0 * clamp(px, -cx, cx) - px;
py = 2.0 * clamp(py, -cy, cy) - py;
pz = 2.0 * clamp(pz, -cz, cz) - pz;
const r2 = px * px + py * py + pz * pz;
const k = Math.max(rVal / Math.max(r2, 1e-24), 1.0);
px *= k; py *= k; pz *= k;
deFac *= k;
}
const rxy = Math.sqrt(px * px + py * py);
const r3 = Math.sqrt(rxy * rxy + pz * pz);
const dKlein = 0.85 * Math.max(rxy - 0.92784, Math.abs(rxy * pz) / Math.max(r3, 1e-12)) / Math.max(deFac, 1e-12);
const dEnv = Math.sqrt(x * x + y * y + z * z) - 2.45;
return Math.max(dKlein, dEnv);
}
if(type === FRACTAL_MENGER_KIFS){
let px = x, py = y, pz = z;
let dr = 1.0;
const sc = cam3d.mengerScale;
const c1 = Math.cos(cam3d.mengerRot[0]);
const s1 = Math.sin(cam3d.mengerRot[0]);
const c2 = Math.cos(cam3d.mengerRot[1]);
const s2 = Math.sin(cam3d.mengerRot[1]);
for(let i = 0; i < maxIter; ++i){
const nx = c1 * px - s1 * py;
const ny = s1 * px + c1 * py;
px = nx; py = ny;
const ny2 = c2 * py - s2 * pz;
const nz2 = s2 * py + c2 * pz;
py = ny2; pz = nz2;
px = Math.abs(px); py = Math.abs(py); pz = Math.abs(pz);
if(px < py){ const t = px; px = py; py = t;}
if(px < pz){ const t = px; px = pz; pz = t;}
if(py < pz){ const t = py; py = pz; pz = t;}
px = px * sc -(sc - 1.0);
py = py * sc -(sc - 1.0);
pz = pz * sc;
if(pz > 0.5 *(sc - 1.0)) pz -=(sc - 1.0);
dr *= sc;
}
const qx = Math.abs(px) - 1.0;
const qy = Math.abs(py) - 1.0;
const qz = Math.abs(pz) - 1.0;
const mx = Math.max(qx, 0.0), my = Math.max(qy, 0.0), mz = Math.max(qz, 0.0);
const boxD = Math.sqrt(mx * mx + my * my + mz * mz) + Math.min(Math.max(qx, Math.max(qy, qz)), 0.0);
return boxD / dr;
}
let qx = x, qy = y, qz = z, qw = 0.0;
let dr = 1.0;
const cx = cam3d.quatC[0];
const cy = cam3d.quatC[1];
const cz = cam3d.quatC[2];
const cw = cam3d.quatC[3];
for(let i = 0; i < maxIter; ++i){
const r2 = qx * qx + qy * qy + qz * qz + qw * qw;
if(r2 > 16.0) break;
dr = 2.0 * Math.sqrt(r2) * dr;
const nx = qx * qx - qy * qy - qz * qz - qw * qw + cx;
const ny = 2.0 * qx * qy + cy;
const nz = 2.0 * qx * qz + cz;
const nw = 2.0 * qx * qw + cw;
qx = nx; qy = ny; qz = nz; qw = nw;
}
const r = Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw);
return 0.5 * r * Math.log(Math.max(r, 1e-12)) / Math.max(dr, 1e-12);
}
function eval3DNormalCPU(type, cam3d, maxIter, p, eps){
const e = Math.max(eps, 1e-11);
const d1 = cpuEval3DDE(type, p[0] + e, p[1] - e, p[2] - e, cam3d, maxIter);
const d2 = cpuEval3DDE(type, p[0] - e, p[1] - e, p[2] + e, cam3d, maxIter);
const d3 = cpuEval3DDE(type, p[0] - e, p[1] + e, p[2] - e, cam3d, maxIter);
const d4 = cpuEval3DDE(type, p[0] + e, p[1] + e, p[2] + e, cam3d, maxIter);
const nx = d1 - d2 - d3 + d4;
const ny = -d1 - d2 + d3 + d4;
const nz = -d1 + d2 - d3 + d4;
const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
if(len > 1e-18) return[nx / len, ny / len, nz / len];
return[0.0, 1.0, 0.0];
}
export function cpuRaymarch3D(type, cam3d, maxIter, ro, rd, maxDist){
const boundR = boundRadius3D(type);
const b = ro[0] * rd[0] + ro[1] * rd[1] + ro[2] * rd[2];
const cSph = ro[0] * ro[0] + ro[1] * ro[1] + ro[2] * ro[2] - boundR * boundR;
const disc = b * b - cSph;
if(disc < 0.0) return{ hit: false, t: maxDist, steps: 0};
const sd = Math.sqrt(disc);
const tMin = Math.max(0.0, -b - sd);
const tMax = Math.min(maxDist, -b + sd);
if(tMax <= tMin) return{ hit: false, t: maxDist, steps: 0};
let t = tMin;
let steps = 0;
for(let i = 0; i < 200; ++i){
steps = i + 1;
const d = cpuEval3DDE(type, ro[0] + rd[0] * t, ro[1] + rd[1] * t, ro[2] + rd[2] * t, cam3d, maxIter);
const eps = Math.max(1e-11, t * 0.00045);
if(d < eps) return{ hit: true, t, steps};
t += d * 0.92;
if(t > tMax) break;
}
return{ hit: false, t, steps};
}
export class Camera3DState{
constructor(){
this.eye =[0.0, 0.9, 2.6];
this.yaw = 0.78;
this.pitch = 0.52;
this.orbitDist = 2.65;
this.surfaceDE = 1.5;
this.baseDist = 2.65;
this.fovDeg = 48.0;
this.bulbPower = 8.0;
this.boxScale = -2.0;
this.quatC =[-0.2, 0.6, 0.2, -0.2];
this.kleinCSize =[0.92436, 0.90756, 0.92436];
this.kleinR = 1.0;
this.mengerRot =[0.16, 0.10];
this.mengerScale = 3.0;
this.juliabulbC =[-0.48, 0.52, 0.24];
this.extraParam = 1.0;
this.materialId = 0;
this.enableDof = true;
this.enableRefl = true;
this.autoYawVel = 0.0;
this.autoPitchVel = 0.0;
this.autoPullback = false;
}
reset(type){
this.fovDeg = 48.0;
this.autoYawVel = 0.0;
this.autoPitchVel = 0.0;
this.autoPullback = false;
let initDist = 2.65;
let initYaw = 0.78;
let initPitch = 0.52;
const ex = EXTRA_3D_BY_ID.get(type);
if(ex){
initYaw = ex.initYaw;
initPitch = ex.initPitch;
initDist = ex.initDist;
this.extraParam = ex.paramDefault;
} else if(type === FRACTAL_MANDELBOX){
initYaw = 0.72;
initPitch = 0.42;
initDist = 7.2;
this.boxScale = -2.0;
} else if(type === FRACTAL_QUAT_JULIA){
initYaw = 0.55;
initPitch = 0.28;
initDist = 2.95;
this.quatC =[-0.2, 0.6, 0.2, -0.2];
} else if(type === FRACTAL_KLEINIAN){
initYaw = 0.35;
initPitch = 0.24;
initDist = 3.55;
this.kleinCSize =[0.92436, 0.90756, 0.92436];
this.kleinR = 1.0;
} else if(type === FRACTAL_MENGER_KIFS){
initYaw = 0.68;
initPitch = 0.46;
initDist = 3.45;
this.mengerRot =[0.16, 0.10];
this.mengerScale = 3.0;
} else if(type === FRACTAL_JULIABULB){
initYaw = 0.62;
initPitch = 0.36;
initDist = 2.85;
this.bulbPower = 8.0;
this.juliabulbC =[-0.48, 0.52, 0.24];
} else{
initYaw = 0.78;
initPitch = 0.52;
initDist = 2.65;
this.bulbPower = 8.0;
}
const cp = Math.cos(initPitch);
const sp = Math.sin(initPitch);
const cy = Math.cos(initYaw);
const sy = Math.sin(initYaw);
this.eye =[initDist * cp * sy, initDist * sp, initDist * cp * cy];
this.yaw = initYaw;
this.pitch = initPitch;
this.orbitDist = initDist;
this.baseDist = initDist;
const initIt =(type === FRACTAL_KLEINIAN || type === FRACTAL_MENGER_KIFS) ? 10 : 14;
this.surfaceDE = Math.max(0.05, cpuEval3DDE(type, this.eye[0], this.eye[1], this.eye[2], this, initIt));
}
basis(){
const pos =[this.eye[0], this.eye[1], this.eye[2]];
const cp = Math.cos(this.pitch);
const sp = Math.sin(this.pitch);
const cy = Math.cos(this.yaw);
const sy = Math.sin(this.yaw);
const fwd =[-cp * sy, -sp, -cp * cy];
const right =[cy, 0.0, -sy];
const up =[
right[1] * fwd[2] - right[2] * fwd[1],
right[2] * fwd[0] - right[0] * fwd[2],
right[0] * fwd[1] - right[1] * fwd[0],
];
return{ pos, right, up, fwd};
}
orbitAroundPivot(dYaw, dPitch, type, maxIter){
const{ fwd} = this.basis();
const pivot =[
this.eye[0] + fwd[0] * this.orbitDist,
this.eye[1] + fwd[1] * this.orbitDist,
this.eye[2] + fwd[2] * this.orbitDist,
];
const newYaw = this.yaw + dYaw;
const newPitch = clamp(this.pitch + dPitch, -1.52, 1.52);
const cp = Math.cos(newPitch), sp = Math.sin(newPitch);
const cy = Math.cos(newYaw), sy = Math.sin(newYaw);
const cand =[
pivot[0] + this.orbitDist * cp * sy,
pivot[1] + this.orbitDist * sp,
pivot[2] + this.orbitDist * cp * cy,
];
const minClear = Math.max(1e-10, this.surfaceDE * 0.15);
const candDE = cpuEval3DDE(type, cand[0], cand[1], cand[2], this, maxIter);
if(candDE > minClear){
this.eye = cand;
this.yaw = newYaw;
this.pitch = newPitch;
this.surfaceDE = candDE;
} else{
this.yaw = newYaw;
this.pitch = newPitch;
}
}
lookRotate(dYaw, dPitch){
this.yaw += dYaw;
this.pitch = clamp(this.pitch + dPitch, -1.52, 1.52);
}
zoomTowardsRay(ndcX, ndcY, aspect, amount, type, maxIter){
const{ pos, right, up, fwd} = this.basis();
const fovTan = Math.tan(0.5 * this.fovDeg * DEG_TO_RAD);
const rx = fwd[0] +(ndcX * aspect * fovTan) * right[0] +(ndcY * fovTan) * up[0];
const ry = fwd[1] +(ndcX * aspect * fovTan) * right[1] +(ndcY * fovTan) * up[1];
const rz = fwd[2] +(ndcX * aspect * fovTan) * right[2] +(ndcY * fovTan) * up[2];
const rlen = Math.sqrt(rx * rx + ry * ry + rz * rz);
const rd =[rx / rlen, ry / rlen, rz / rlen];
const maxD = type === FRACTAL_MANDELBOX ? 35.0 : 20.0;
const curDE = Math.max(1e-11, cpuEval3DDE(type, this.eye[0], this.eye[1], this.eye[2], this, maxIter));
this.surfaceDE = curDE;
const rm = cpuRaymarch3D(type, this, maxIter, pos, rd, maxD);
const stepRef = rm.hit ? Math.max(rm.t, curDE * 0.5) : Math.max(curDE * 1.5, this.orbitDist * 0.5);
let move = stepRef * clamp(amount, -0.45, 0.36);
if(move > 0.0){
const rayCap = rm.hit
? Math.max(0.0, rm.t - 2e-10) * 0.65
: Math.max(curDE * 0.85, this.orbitDist * 0.32);
move = Math.min(move, rayCap);
}
for(let attempt = 0; attempt < 6; ++attempt){
const cand =[
this.eye[0] + rd[0] * move,
this.eye[1] + rd[1] * move,
this.eye[2] + rd[2] * move,
];
const distOrigin = Math.sqrt(cand[0] * cand[0] + cand[1] * cand[1] + cand[2] * cand[2]);
if(distOrigin > 28.0) return;
const candDE = cpuEval3DDE(type, cand[0], cand[1], cand[2], this, maxIter);
if(candDE > 1e-10 || move < 0.0){
this.eye = cand;
this.surfaceDE = Math.max(1e-10, candDE);
if(rm.hit && move > 0.0){
this.orbitDist = clamp(rm.t - move, 2e-10, 20.0);
} else{
this.orbitDist = clamp(this.orbitDist - move, Math.max(2e-10, this.surfaceDE * 0.8), 20.0);
}
return;
}
move *= 0.45;
}
}
flySafe(fwdFrac, rightFrac, upFrac, type, maxIter){
const{ pos, right, up, fwd} = this.basis();
const curDE = Math.max(1e-11, cpuEval3DDE(type, this.eye[0], this.eye[1], this.eye[2], this, maxIter));
this.surfaceDE = curDE;
const stepScale = clamp(curDE * 0.42, 2e-10, 1.2);
let dx =(fwd[0] * fwdFrac + right[0] * rightFrac + up[0] * upFrac) * stepScale;
let dy =(fwd[1] * fwdFrac + right[1] * rightFrac + up[1] * upFrac) * stepScale;
let dz =(fwd[2] * fwdFrac + right[2] * rightFrac + up[2] * upFrac) * stepScale;
let cand =[this.eye[0] + dx, this.eye[1] + dy, this.eye[2] + dz];
let candDE = cpuEval3DDE(type, cand[0], cand[1], cand[2], this, maxIter);
const minClear = Math.max(1.5e-10, curDE * 0.20);
if(candDE > minClear){
this.eye = cand;
this.surfaceDE = candDE;
this.orbitDist = clamp(this.surfaceDE * 1.4, 3e-10, 16.0);
} else{
const n = eval3DNormalCPU(type, this, maxIter, pos, Math.max(1e-11, curDE * 0.15));
const vn = dx * n[0] + dy * n[1] + dz * n[2];
if(vn < 0.0){
dx -= vn * n[0];
dy -= vn * n[1];
dz -= vn * n[2];
}
cand =[
this.eye[0] + dx * 0.5 + n[0] *(curDE * 0.08),
this.eye[1] + dy * 0.5 + n[1] *(curDE * 0.08),
this.eye[2] + dz * 0.5 + n[2] *(curDE * 0.08),
];
candDE = cpuEval3DDE(type, cand[0], cand[1], cand[2], this, maxIter);
if(candDE > 1e-10){
this.eye = cand;
this.surfaceDE = candDE;
}
}
}
focusOnRay(ndcX, ndcY, aspect, type, maxIter){
const{ pos, right, up, fwd} = this.basis();
const fovTan = Math.tan(0.5 * this.fovDeg * DEG_TO_RAD);
const rx = fwd[0] +(ndcX * aspect * fovTan) * right[0] +(ndcY * fovTan) * up[0];
const ry = fwd[1] +(ndcX * aspect * fovTan) * right[1] +(ndcY * fovTan) * up[1];
const rz = fwd[2] +(ndcX * aspect * fovTan) * right[2] +(ndcY * fovTan) * up[2];
const rlen = Math.sqrt(rx * rx + ry * ry + rz * rz);
const rd =[rx / rlen, ry / rlen, rz / rlen];
const maxD = type === FRACTAL_MANDELBOX ? 35.0 : 20.0;
const rm = cpuRaymarch3D(type, this, maxIter, pos, rd, maxD);
if(!rm.hit) return false;
const hitPt =[pos[0] + rd[0] * rm.t, pos[1] + rd[1] * rm.t, pos[2] + rd[2] * rm.t];
let dive = rm.t * 0.48;
for(let attempt = 0; attempt < 5; ++attempt){
const cand =[this.eye[0] + rd[0] * dive, this.eye[1] + rd[1] * dive, this.eye[2] + rd[2] * dive];
const cde = cpuEval3DDE(type, cand[0], cand[1], cand[2], this, maxIter);
if(cde > 1e-10){
this.eye = cand;
this.surfaceDE = cde;
break;
}
dive *= 0.45;
}
const toHit =[hitPt[0] - this.eye[0], hitPt[1] - this.eye[1], hitPt[2] - this.eye[2]];
const dist = Math.sqrt(toHit[0] * toHit[0] + toHit[1] * toHit[1] + toHit[2] * toHit[2]);
if(dist > 1e-11){
const fx = toHit[0] / dist, fy = toHit[1] / dist, fz = toHit[2] / dist;
this.pitch = clamp(Math.asin(clamp(-fy, -1.0, 1.0)), -1.52, 1.52);
this.yaw = Math.atan2(-fx, -fz);
this.orbitDist = dist;
}
return true;
}
stepAutopilot3D(type, maxIter, tick){
const{ pos, right, up, fwd} = this.basis();
const curDE = Math.max(1e-11, cpuEval3DDE(type, this.eye[0], this.eye[1], this.eye[2], this, maxIter));
this.surfaceDE = curDE;
const pullHi = type === FRACTAL_MANDELBOX ? 5.2 : 2.35;
if(curDE < 5.0e-6){
this.autoPullback = true;
} else if(this.autoPullback && curDE > pullHi * 0.45){
this.autoPullback = false;
}
if(this.autoPullback){
this.orbitAroundPivot(0.011, 0.0025 * Math.sin(tick * 0.02), type, maxIter);
const n = eval3DNormalCPU(type, this, maxIter, pos, Math.max(1e-10, curDE * 0.20));
const back = clamp(curDE * 0.045, 5e-7, 0.045);
const cand =[
this.eye[0] +(-fwd[0] * 0.72 + n[0] * 0.45) * back,
this.eye[1] +(-fwd[1] * 0.72 + n[1] * 0.45) * back,
this.eye[2] +(-fwd[2] * 0.72 + n[2] * 0.45) * back,
];
const cde = cpuEval3DDE(type, cand[0], cand[1], cand[2], this, maxIter);
if(cde > curDE * 0.8 || cde > 1e-8){
this.eye = cand;
this.surfaceDE = Math.max(1e-10, cde);
}
this.orbitDist = clamp(this.surfaceDE * 1.6, 5e-8, 10.0);
return;
}
if((tick & 3) === 0){
const maxD = type === FRACTAL_MANDELBOX ? 25.0 : 14.0;
const offs =[
[0.00, 0.00],[0.28, 0.00],[-0.28, 0.00],
[0.00, 0.26],[0.00, -0.26],[0.22, 0.20],
[-0.22, 0.20],[0.22, -0.20],[-0.22, -0.20],
];
let bestScore = -1e30;
let bestOx = 0.0, bestOy = 0.0;
for(let k = 0; k < offs.length; ++k){
const ox = offs[k][0], oy = offs[k][1];
const rx = fwd[0] + ox * right[0] + oy * up[0];
const ry = fwd[1] + ox * right[1] + oy * up[1];
const rz = fwd[2] + ox * right[2] + oy * up[2];
const rlen = Math.sqrt(rx * rx + ry * ry + rz * rz);
const rd =[rx / rlen, ry / rlen, rz / rlen];
const rm = cpuRaymarch3D(type, this, maxIter, pos, rd, maxD);
if(rm.hit){
const hp =[pos[0] + rd[0] * rm.t, pos[1] + rd[1] * rm.t, pos[2] + rd[2] * rm.t];
const probeH = Math.max(1e-9, rm.t * 0.035);
const dR = Math.abs(cpuEval3DDE(type, hp[0] + right[0] * probeH, hp[1] + right[1] * probeH, hp[2] + right[2] * probeH, this, maxIter));
const dU = Math.abs(cpuEval3DDE(type, hp[0] + up[0] * probeH, hp[1] + up[1] * probeH, hp[2] + up[2] * probeH, this, maxIter));
const roughness = clamp((dR + dU) / Math.max(probeH, 1e-10), 0.0, 2.5);
const clearanceBonus = Math.min(rm.t / Math.max(curDE, 1e-9), 4.5);
const score = rm.steps *(0.55 + 0.30 * clearanceBonus + 0.35 * roughness) - 10.0 *(ox * ox + oy * oy);
if(score > bestScore){
bestScore = score;
bestOx = ox;
bestOy = oy;
}
}
}
if(bestScore > -1e20){
const targetVy = -bestOx * 0.055 + 0.004 * Math.sin(tick * 0.015);
const targetVp = -bestOy * 0.055;
this.autoYawVel = 0.80 * this.autoYawVel + 0.20 * targetVy;
this.autoPitchVel = 0.80 * this.autoPitchVel + 0.20 * targetVp;
} else{
const dO = Math.sqrt(this.eye[0] * this.eye[0] + this.eye[1] * this.eye[1] + this.eye[2] * this.eye[2]);
if(dO > 1e-4){
const ty = Math.atan2(this.eye[0] / dO, this.eye[2] / dO);
const tp = Math.asin(clamp(this.eye[1] / dO, -1.0, 1.0));
const dy = remainderTau(ty - this.yaw);
this.autoYawVel = 0.85 * this.autoYawVel + 0.15 * clamp(dy * 0.08, -0.03, 0.03);
this.autoPitchVel = 0.85 * this.autoPitchVel + 0.15 * clamp((tp - this.pitch) * 0.08, -0.03, 0.03);
}
}
}
this.lookRotate(this.autoYawVel, this.autoPitchVel);
this.flySafe(0.055, 0.018 * Math.cos(tick * 0.013), 0.008 * Math.sin(tick * 0.017), type, maxIter);
if(type === FRACTAL_QUAT_JULIA){
const t = tick * 0.008;
this.quatC[0] = -0.2 + 0.14 * Math.sin(t);
this.quatC[2] = 0.2 + 0.12 * Math.cos(t * 0.7);
} else if(type === FRACTAL_MENGER_KIFS){
const t = tick * 0.005;
this.mengerRot[0] = 0.16 + 0.05 * Math.sin(t);
this.mengerRot[1] = 0.10 + 0.04 * Math.cos(t * 0.8);
}
}
approxZoom(){
return Math.max(1.0, this.baseDist / Math.max(this.surfaceDE, 1e-10));
}
usesDeepDf32(){
return this.surfaceDE < 4.0e-4;
}
}
export class CameraState{
constructor(){
this.fractal = FRACTAL_KLEINIAN;
this.fracBits = 128;
this.centerReBig = 0n;
this.centerImBig = 0n;
this.juliaReBig = 0n;
this.juliaImBig = 0n;
this.log2PixelSize = -8.0;
this.iterScale = 1.0;
this.explicitMaxIter = 0;
this.paletteId = 0;
this.exposure = 1.05;
this.deStrength = 1.0;
this.dePixelScale = 1.0;
this.relief2D = true;
this.enableBloom = true;
this.cam3d = new Camera3DState();
this.reset(FRACTAL_KLEINIAN, 900);
}
requiredPrec(){
const needed = Math.ceil(-this.log2PixelSize) + 96;
return Math.max(128, needed);
}
ensurePrec(){
const req = this.requiredPrec();
if(req > this.fracBits){
const shift = BigInt(req - this.fracBits);
this.centerReBig <<= shift;
this.centerImBig <<= shift;
this.juliaReBig <<= shift;
this.juliaImBig <<= shift;
this.fracBits = req;
}
}
setFromFloat(re, im, log2Px, juliaRe = null, juliaIm = null){
this.log2PixelSize = log2Px;
this.fracBits = this.requiredPrec();
this.centerReBig = floatToBigFixed(re, this.fracBits);
this.centerImBig = floatToBigFixed(im, this.fracBits);
if(juliaRe !== null) this.juliaReBig = floatToBigFixed(juliaRe, this.fracBits);
if(juliaIm !== null) this.juliaImBig = floatToBigFixed(juliaIm, this.fracBits);
}
reset(type, viewportHeight = 900){
this.fractal = type;
this.explicitMaxIter = 0;
this.iterScale = 1.0;
if(is3DFractal(type)){
this.cam3d.reset(type);
return;
}
const h = Math.max(viewportHeight, 64);
this.fracBits = 128;
if(type === FRACTAL_MANDELBROT){
this.setFromFloat(-0.6, 0.0, Math.log2(2.8 / h), 0.0, 0.0);
} else if(type === FRACTAL_JULIA){
this.setFromFloat(0.0, 0.0, Math.log2(3.0 / h), -0.74543, 0.11301);
} else if(type === FRACTAL_BURNING_SHIP){
this.setFromFloat(-0.45, -0.5, Math.log2(3.0 / h), 0.0, 0.0);
} else if(type === FRACTAL_TRICORN){
this.setFromFloat(-0.3, 0.0, Math.log2(3.2 / h), 0.0, 0.0);
} else if(type === FRACTAL_CELTIC){
this.setFromFloat(-0.45, 0.0, Math.log2(3.0 / h), 0.0, 0.0);
} else if(type === FRACTAL_BUFFALO){
this.setFromFloat(-0.45, -0.45, Math.log2(3.2 / h), 0.0, 0.0);
} else if(type === FRACTAL_PHOENIX){
this.setFromFloat(0.0, 0.0, Math.log2(3.1 / h), 0.56667, -0.5);
} else{
this.setFromFloat(-0.25, 0.0, Math.log2(3.0 / h), 1.0, 0.0);
}
}
effectiveMaxIter(){
if(this.explicitMaxIter > 0) return this.explicitMaxIter;
const depthBits = Math.max(0.0, -this.log2PixelSize - 8.0);
const autoIt = 300.0 + 42.0 * Math.pow(depthBits, 1.32);
return Math.floor(clamp(autoIt * this.iterScale, 100.0, 500000.0));
}
panPixels(dxPx, dyPx){
this.ensurePrec();
const step = pow2ToBigFixed(this.log2PixelSize, this.fracBits);
const dxBig = floatToBigFixed(-dxPx, 53);
this.centerReBig +=(step * dxBig) >> 53n;
const sgn = imAxisSign(this.fractal);
const dyBig = floatToBigFixed(-sgn * dyPx, 53);
this.centerImBig +=(step * dyBig) >> 53n;
}
zoomAtPixel(cursorDxPx, cursorDyPx, deltaLog2){
const oldLog2 = this.log2PixelSize;
const newLog2 = Math.min(0.0, oldLog2 + deltaLog2);
this.log2PixelSize = newLog2;
this.ensurePrec();
const sOld = pow2ToBigFixed(oldLog2, this.fracBits);
const sNew = pow2ToBigFixed(newLog2, this.fracBits);
const sDiff = sOld - sNew;
this.centerReBig +=(sDiff * floatToBigFixed(cursorDxPx, 53)) >> 53n;
const sgn = imAxisSign(this.fractal);
this.centerImBig +=(sDiff * floatToBigFixed(sgn * cursorDyPx, 53)) >> 53n;
}
setJuliaParams(jr, ji){
this.ensurePrec();
this.juliaReBig = floatToBigFixed(jr, this.fracBits);
this.juliaImBig = floatToBigFixed(ji, this.fracBits);
}
getJuliaParamsFloat(){
return[
bigFixedToDouble(this.juliaReBig, this.fracBits),
bigFixedToDouble(this.juliaImBig, this.fracBits),
];
}
zoomDisplayString(viewportHeight){
const h = Math.max(viewportHeight, 1);
const log10Span =(this.log2PixelSize + Math.log2(h)) * 0.3010299956639812;
const log10Zoom = Math.log10(2.8) - log10Span;
if(log10Zoom < 4.0){
const z = Math.pow(10.0, log10Zoom);
return `${z.toFixed(2)}x`;
}
const expI = Math.floor(log10Zoom);
const mant = Math.pow(10.0, log10Zoom - expI);
return `${mant.toFixed(2)}e+${expI}x`;
}
computeViewOffsetFE(ref){
if(!ref || ref.refReBig === undefined || ref.refImBig === undefined){
return{ reM: 0.0, reE: 0, imM: 0.0, imE: 0};
}
const refBits = ref.fracBits ?? this.fracBits;
const maxBits = Math.max(this.fracBits, refBits);
const shiftCam = BigInt(maxBits - this.fracBits);
const shiftRef = BigInt(maxBits - refBits);
const diffRe =(this.centerReBig << shiftCam) -(ref.refReBig << shiftRef);
const diffIm =(this.centerImBig << shiftCam) -(ref.refImBig << shiftRef);
const feRe = bigFixedToFloatExp(diffRe, maxBits);
const feIm = bigFixedToFloatExp(diffIm, maxBits);
return{ reM: feRe.m, reE: feRe.e, imM: feIm.m, imE: feIm.e};
}
}
function cpuProbePixel2D(cam, ref, viewOffsetFE, dxPx, dyPx){
if(cam.fractal === FRACTAL_NOVA){
const px = Math.pow(2, cam.log2PixelSize);
const cre = bigFixedToDouble(cam.centerReBig, cam.fracBits) + dxPx * px;
const cim = bigFixedToDouble(cam.centerImBig, cam.fracBits) + imAxisSign(cam.fractal) * dyPx * px;
const[ar, ai] = cam.getJuliaParamsFloat();
let zr = 1.0, zi = 0.0;
const cap = Math.min(cam.effectiveMaxIter(), 512);
for(let i = 0; i < cap; ++i){
const z2r = zr * zr - zi * zi, z2i = 2.0 * zr * zi;
const z3r = z2r * zr - z2i * zi, z3i = z2r * zi + z2i * zr;
const nr = z3r - 1.0, ni = z3i;
const dr = 3.0 * z2r, di = 3.0 * z2i;
const d2 = dr * dr + di * di;
if(d2 < 1e-24) break;
const qr =(nr * dr + ni * di) / d2;
const qi =(ni * dr - nr * di) / d2;
const sr = ar * qr - ai * qi - cre;
const si = ar * qi + ai * qr - cim;
zr -= sr; zi -= si;
if(sr * sr + si * si < 1e-8){
return{ escaped: true, iter: i + 1, distPx: 0.5};
}
}
return{ escaped: false, iter: cap, distPx: 0.0};
}
if(!ref || !ref.orbitData || ref.refLen === 0){
return{ escaped: false, iter: 0, distPx: 0.0};
}
const maxIter = Math.min(cam.effectiveMaxIter(), 4096);
const pxSize = feFromLog2(cam.log2PixelSize);
const escR2 ={ m: 0.5, e: 17};
const oneFE2 ={ re:{ m: 0.5, e: 1}, im:{ m: 0.0, e: 0}};
const sgn = imAxisSign(cam.fractal);
const voFE2 ={
re:{ m: viewOffsetFE.reM, e: viewOffsetFE.reE},
im:{ m: viewOffsetFE.imM, e: viewOffsetFE.imE},
};
const dpx ={
re: feMul(feFromNumber(dxPx), pxSize),
im: feMul(feFromNumber(sgn * dyPx), pxSize),
};
let dc = fe2Add(voFE2, dpx);
const isJuliaLike = cam.fractal === FRACTAL_JULIA || cam.fractal === FRACTAL_PHOENIX;
let delta = isJuliaLike ? dc : fe2Zero();
let dz = isJuliaLike ? oneFE2 : fe2Zero();
let deltaPrev = fe2Zero();
const pFE = feFromNumber(cam.getJuliaParamsFloat()[1]);
if(isJuliaLike) dc = fe2Zero();
const orbit = ref.orbitData;
let refI = 0;
let curBase = 0;
let curLen = ref.refLen;
const critOffset = ref.critOffset || 0;
const critLen = ref.critLen || ref.refLen;
const diffAbsFE =(X, x) =>{
const s = feAdd(X, x);
if(X.m >= 0.0) return s.m >= 0.0 ? x : feNeg(feAdd(feMul2(X), x));
return s.m <= 0.0 ? feNeg(x) : feAdd(feMul2(X), x);
};
for(let iter = 0; iter < maxIter; ++iter){
const idx0 =(curBase + refI) * 2;
if(idx0 + 1 >= orbit.length) break;
const Z ={ re: feFromNumber(orbit[idx0]), im: feFromNumber(orbit[idx0 + 1])};
const z = fe2Add(Z, delta);
const twoZ ={ re: feMul2(z.re), im: feMul2(z.im)};
dz = fe2Mul(twoZ, dz);
if(cam.fractal !== FRACTAL_JULIA){
dz.re = feAdd(dz.re,{ m: 0.5, e: 1});
}
if(cam.fractal === FRACTAL_BURNING_SHIP){
const dax = diffAbsFE(Z.re, delta.re);
const day = diffAbsFE(Z.im, delta.im);
const ndx = feAdd(
feSub(
feMul(feAdd(feMul2(Z.re), delta.re), delta.re),
feMul(feAdd(feMul2(Z.im), delta.im), delta.im)
),
dc.re
);
const ndy = feAdd(
feMul2(feAdd(feAdd(feMul(feAbs(Z.re), day), feMul(feAbs(Z.im), dax)), feMul(dax, day))),
dc.im
);
delta ={ re: ndx, im: ndy};
} else if(cam.fractal === FRACTAL_TRICORN){
const ndx = feAdd(
feSub(
feMul(feAdd(feMul2(Z.re), delta.re), delta.re),
feMul(feAdd(feMul2(Z.im), delta.im), delta.im)
),
dc.re
);
const ndy = feAdd(
feNeg(feMul2(feAdd(feAdd(feMul(Z.re, delta.im), feMul(Z.im, delta.re)), feMul(delta.re, delta.im)))),
dc.im
);
delta ={ re: ndx, im: ndy};
} else if(cam.fractal === FRACTAL_CELTIC){
const D = feSub(feMul(Z.re, Z.re), feMul(Z.im, Z.im));
const d = feSub(
feMul(feAdd(feMul2(Z.re), delta.re), delta.re),
feMul(feAdd(feMul2(Z.im), delta.im), delta.im)
);
const ndx = feAdd(diffAbsFE(D, d), dc.re);
const ndy = feAdd(
feMul2(feAdd(feAdd(feMul(Z.re, delta.im), feMul(Z.im, delta.re)), feMul(delta.re, delta.im))),
dc.im
);
delta ={ re: ndx, im: ndy};
} else if(cam.fractal === FRACTAL_BUFFALO){
const D = feSub(feMul(Z.re, Z.re), feMul(Z.im, Z.im));
const d = feSub(
feMul(feAdd(feMul2(Z.re), delta.re), delta.re),
feMul(feAdd(feMul2(Z.im), delta.im), delta.im)
);
const dax = diffAbsFE(Z.re, delta.re);
const day = diffAbsFE(Z.im, delta.im);
const ndx = feAdd(diffAbsFE(D, d), dc.re);
const ndy = feAdd(
feMul2(feAdd(feAdd(feMul(feAbs(Z.re), day), feMul(feAbs(Z.im), dax)), feMul(dax, day))),
dc.im
);
delta ={ re: ndx, im: ndy};
} else if(cam.fractal === FRACTAL_PHOENIX){
const twoZRef ={ re: feMul2(Z.re), im: feMul2(Z.im)};
const term = fe2Add(twoZRef, delta);
const pPrev ={ re: feMul(pFE, deltaPrev.re), im: feMul(pFE, deltaPrev.im)};
const nextD = fe2Add(fe2Mul(term, delta), pPrev);
deltaPrev = delta;
delta = nextD;
} else{
const twoZRef ={ re: feMul2(Z.re), im: feMul2(Z.im)};
const term = fe2Add(twoZRef, delta);
delta = fe2Add(fe2Mul(term, delta), dc);
}
++refI;
if(cam.fractal === FRACTAL_PHOENIX && refI >= curLen) break;
const idxN =(curBase + refI) * 2;
if(idxN + 1 >= orbit.length) break;
const Zn ={ re: feFromNumber(orbit[idxN]), im: feFromNumber(orbit[idxN + 1])};
const zn = fe2Add(Zn, delta);
const zn2 = fe2Norm2(zn);
if(feLt(escR2, zn2)){
const log2AbsZ = 0.5 * feLog2Abs(zn2);
const absZ = Math.pow(2, log2AbsZ);
const lnAbsZ = log2AbsZ * LN2;
const dzAbs = fe2Hypot(dz);
const denom = feMul(dzAbs, pxSize);
const distPx = feToFloat(feDiv(feFromNumber(absZ * lnAbsZ), denom));
return{ escaped: true, iter: iter + 1, distPx};
}
const d2 = fe2Norm2(delta);
if(feLt(zn2, d2) || refI >= curLen){
delta = zn;
refI = 0;
curBase = critOffset;
curLen = critLen;
}
}
return{ escaped: false, iter: maxIter, distPx: 0.0};
}
export function findBoundarySteeringTarget2D(cam, ref, width, height){
const best ={ found: false, dxPx: 0.0, dyPx: 0.0, bestDistPx: 1e9, bestIter: 0};
if(cam.fractal !== FRACTAL_NOVA &&(!ref || !ref.orbitData || ref.orbitData.length === 0)){
return best;
}
const viewOffsetFE = cam.fractal === FRACTAL_NOVA
?{ reM: 0.0, reE: 0, imM: 0.0, imE: 0}
: cam.computeViewOffsetFE(ref);
const rBase = 0.24 * Math.min(width, height);
const goldenAngle = 2.39996322972865332;
let bestScore = -1e30;
for(let k = 0; k < 25; ++k){
const frac = k === 0 ? 0.0 : Math.sqrt(k / 24.0);
const angle = k * goldenAngle;
const dx = frac * rBase * Math.cos(angle);
const dy = frac * rBase * Math.sin(angle);
const p = cpuProbePixel2D(cam, ref, viewOffsetFE, dx, dy);
if(p.escaped && p.distPx > 0.02 && Number.isFinite(p.distPx)){
const score = p.iter /(0.25 + p.distPx) - 0.15 * frac * p.iter;
if(score > bestScore){
bestScore = score;
best.found = true;
best.dxPx = dx;
best.dyPx = dy;
best.bestDistPx = p.distPx;
best.bestIter = p.iter;
}
}
}
return best;
}
export class PidResolutionController{
constructor({
targetMs = 12.5,
minScale = 0.38,
maxScale = 1.0,
kp = 0.018,
ki = 0.004,
kd = 0.006,
} ={}){
this.targetMs = targetMs;
this.minScale = minScale;
this.maxScale = maxScale;
this.kp = kp;
this.ki = ki;
this.kd = kd;
this.scale = maxScale;
this.integral = 0.0;
this.prevErr = 0.0;
}
update(measuredMs, inMotion){
if(!inMotion){
this.integral *= 0.85;
this.prevErr = 0.0;
const diff = this.maxScale - this.scale;
if(diff <= 0.02){
this.scale = this.maxScale;
} else{
this.scale = clamp(this.scale + Math.max(0.06, diff * 0.35), this.minScale, this.maxScale);
}
return this.scale;
}
if(typeof measuredMs === 'number' && Number.isFinite(measuredMs) && measuredMs > 0.0){
const err = this.targetMs - measuredMs;
this.integral = clamp(this.integral + err, -25.0, 25.0);
const deriv = err - this.prevErr;
this.prevErr = err;
const rawDelta = this.kp * err + this.ki * this.integral + this.kd * deriv;
const delta = clamp(rawDelta, -0.26, 0.06);
this.scale = clamp(this.scale + delta, this.minScale, this.maxScale);
}
return this.scale;
}
reset(){
this.scale = this.maxScale;
this.integral = 0.0;
this.prevErr = 0.0;
}
}
export class WebGLFractalRenderer{
static async create(canvas){
const shaders = await import('./shaders.8f36ecf7.js');
return new WebGLFractalRenderer(canvas, shaders);
}
async ensureFractalReady(fractalType){
if(fractalType >= 14 && !hasExtra3DCPU()){
if(!this._extra3DCPUPromise){
this._extra3DCPUPromise = import('./extra_3d_cpu.e52fe100.js').then((cpuMod) =>{
registerExtra3DCPU(cpuMod.evalExtra3DDEImpl);
return true;
});
}
return this._extra3DCPUPromise;
}
return true;
}
constructor(canvas, shaders){
if(!shaders){
throw new Error('WebGLFractalRenderer requires shaders module (use WebGLFractalRenderer.create).');
}
this.shaders = shaders;
this.canvas = canvas;
const gl = canvas.getContext('webgl2',{
antialias: false,
alpha: false,
depth: false,
stencil: false,
powerPreference: 'high-performance',
preserveDrawingBuffer: false,
});
if(!gl){
throw new Error('WebGL2 is unavailable in this browser.');
}
this.gl = gl;
this.backend = 'WebGL2';
this.contextLost = false;
this.lastGpuMs = 0.0;
this.blaType = 0;
this.adapterName = '';
try{
const dbg = gl.getExtension('WEBGL_debug_renderer_info');
if(dbg){
this.adapterName = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || '';
} else{
this.adapterName = gl.getParameter(gl.RENDERER) || '';
}
} catch(_){
this.adapterName = '';
}
this._onContextLost =(e) =>{
e.preventDefault();
this.contextLost = true;
};
this._onContextRestored =() =>{
this.contextLost = false;
this.rtW = 0;
this.rtH = 0;
this.bloomW = 0;
this.bloomH = 0;
this.accum =[null, null];
this.bloomA = null;
this.bloomB = null;
};
canvas.addEventListener('webglcontextlost', this._onContextLost);
canvas.addEventListener('webglcontextrestored', this._onContextRestored);
try{
if('drawingBufferColorSpace' in gl){
gl.drawingBufferColorSpace = 'display-p3';
}
} catch(_){
}
this.extColorBufferFloat = gl.getExtension('EXT_color_buffer_float');
this.extColorBufferHalfFloat = gl.getExtension('EXT_color_buffer_half_float');
this.extFloatLinear = gl.getExtension('OES_texture_float_linear');
this.useFloatFBO = Boolean(this.extColorBufferFloat || this.extColorBufferHalfFloat);
this.vertShader = this._compileShader(gl.VERTEX_SHADER, this.shaders.VERT_SRC, 'VERT_SRC');
this.programs2D = new Map();
this.programs3D = new Map();
this.bloomProg = null;
this.postProg = null;
this.vao = gl.createVertexArray();
gl.bindVertexArray(this.vao);
this.quadBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
gl.bufferData(
gl.ARRAY_BUFFER,
new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
gl.STATIC_DRAW
);
gl.bindVertexArray(null);
gl.bindBuffer(gl.ARRAY_BUFFER, null);
this.orbitTex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, this.orbitTex);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, 1, 1, 0, gl.RG, gl.FLOAT, new Float32Array([0, 0]));
gl.bindTexture(gl.TEXTURE_2D, null);
this.activeRef = null;
this.accum =[null, null];
this.bloomA = null;
this.bloomB = null;
this.rtW = 0;
this.rtH = 0;
this.bloomW = 0;
this.bloomH = 0;
this.lastFrameMs = 0.0;
this.smoothFrameMs = 0.0;
this.sampleCount = 0;
this.usingScaledFP32 = false;
this.usingDeep3D = false;
gl.disable(gl.DEPTH_TEST);
gl.disable(gl.BLEND);
}
_compileShader(type, source, label){
const gl = this.gl;
const shader = gl.createShader(type);
gl.shaderSource(shader, source);
gl.compileShader(shader);
if(!gl.getShaderParameter(shader, gl.COMPILE_STATUS)){
const log = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
gl.deleteShader(shader);
throw new Error(`[WebGL2 ${label}] compile failed:\n${log}`);
}
return shader;
}
_buildProgram(fragSrc, label){
const gl = this.gl;
const fragShader = this._compileShader(gl.FRAGMENT_SHADER, fragSrc, label);
const prog = gl.createProgram();
gl.attachShader(prog, this.vertShader);
gl.attachShader(prog, fragShader);
gl.linkProgram(prog);
gl.deleteShader(fragShader);
if(!gl.getProgramParameter(prog, gl.LINK_STATUS)){
const log = gl.getProgramInfoLog(prog) || 'Unknown program link error';
gl.deleteProgram(prog);
throw new Error(`[WebGL2 ${label}] link failed:\n${log}`);
}
const uniforms = new Map();
const numUniforms = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
for(let i = 0; i < numUniforms; ++i){
const info = gl.getActiveUniform(prog, i);
if(!info) continue;
const baseName = info.name.replace(/\[\d+\]$/, '');
const loc = gl.getUniformLocation(prog, baseName);
if(loc !== null){
uniforms.set(baseName,{ loc, type: info.type});
}
}
const numAttribs = gl.getProgramParameter(prog, gl.ACTIVE_ATTRIBUTES);
let posAttribLoc = -1;
for(let i = 0; i < numAttribs; ++i){
const attr = gl.getActiveAttrib(prog, i);
if(attr && !attr.name.startsWith('gl_')){
posAttribLoc = gl.getAttribLocation(prog, attr.name);
break;
}
}
return{ prog, uniforms, posAttribLoc};
}
_get2DProgram(fractalType, useScaled){
const key = `${fractalType}_${useScaled ? 1 : 0}`;
let p = this.programs2D.get(key);
if(!p){
p = this._buildProgram(
this.shaders.build2DFragmentSource(fractalType, useScaled),
`2D_f${fractalType}_s${useScaled ? 1 : 0}`
);
this.programs2D.set(key, p);
}
return p;
}
_get3DProgram(fractalType, useDeepDf32){
const key = `${fractalType}_${useDeepDf32 ? 1 : 0}`;
let p = this.programs3D.get(key);
if(!p){
p = this._buildProgram(
this.shaders.build3DFragmentSource(fractalType, useDeepDf32),
`3D_f${fractalType}_d${useDeepDf32 ? 1 : 0}`
);
this.programs3D.set(key, p);
}
return p;
}
_getBloomProgram(){
if(!this.bloomProg){
this.bloomProg = this._buildProgram(this.shaders.BLOOM_FRAG_SRC, 'BLOOM');
}
return this.bloomProg;
}
_getPostProgram(){
if(!this.postProg){
this.postProg = this._buildProgram(this.shaders.POST_FRAG_SRC, 'POST');
}
return this.postProg;
}
_setScalar(progInfo, name, v){
const u = progInfo.uniforms.get(name);
if(!u) return;
const gl = this.gl;
switch(u.type){
case gl.INT:
case gl.BOOL:
case gl.SAMPLER_2D:
gl.uniform1i(u.loc, v | 0);
break;
case gl.UNSIGNED_INT:
gl.uniform1ui(u.loc, v >>> 0);
break;
default:
gl.uniform1f(u.loc, v);
break;
}
}
_setVec2(progInfo, name, x, y){
const u = progInfo.uniforms.get(name);
if(!u) return;
const gl = this.gl;
if(u.type === gl.INT_VEC2) gl.uniform2i(u.loc, x | 0, y | 0);
else if(u.type === gl.UNSIGNED_INT_VEC2) gl.uniform2ui(u.loc, x >>> 0, y >>> 0);
else gl.uniform2f(u.loc, x, y);
}
_setVec3(progInfo, name, x, y, z){
const u = progInfo.uniforms.get(name);
if(!u) return;
this.gl.uniform3f(u.loc, x, y, z);
}
_setVec4(progInfo, name, x, y, z, w){
const u = progInfo.uniforms.get(name);
if(!u) return;
this.gl.uniform4f(u.loc, x, y, z, w);
}
_drawFullscreen(progInfo){
const gl = this.gl;
gl.bindVertexArray(this.vao);
if(progInfo.posAttribLoc >= 0){
gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
gl.enableVertexAttribArray(progInfo.posAttribLoc);
gl.vertexAttribPointer(progInfo.posAttribLoc, 2, gl.FLOAT, false, 0, 0);
gl.drawArrays(gl.TRIANGLES, 0, 6);
} else{
gl.drawArrays(gl.TRIANGLES, 0, 3);
}
gl.bindVertexArray(null);
}
_createRT(w, h, useFloat){
const gl = this.gl;
const tex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, tex);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
if(useFloat){
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
} else{
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
}
const fbo = gl.createFramebuffer();
gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
gl.bindFramebuffer(gl.FRAMEBUFFER, null);
gl.bindTexture(gl.TEXTURE_2D, null);
return{ tex, fbo, w, h};
}
_destroyRT(rt){
if(!rt) return;
const gl = this.gl;
gl.deleteFramebuffer(rt.fbo);
gl.deleteTexture(rt.tex);
}
_ensureTargets(cw, ch){
const bw = Math.max(1, Math.floor(cw / 4));
const bh = Math.max(1, Math.floor(ch / 4));
if(this.rtW !== cw || this.rtH !== ch){
this._destroyRT(this.accum[0]);
this._destroyRT(this.accum[1]);
this.accum[0] = this._createRT(cw, ch, this.useFloatFBO);
this.accum[1] = this._createRT(cw, ch, this.useFloatFBO);
this.rtW = cw;
this.rtH = ch;
}
if(this.bloomW !== bw || this.bloomH !== bh){
this._destroyRT(this.bloomA);
this._destroyRT(this.bloomB);
this.bloomA = this._createRT(bw, bh, this.useFloatFBO);
this.bloomB = this._createRT(bw, bh, this.useFloatFBO);
this.bloomW = bw;
this.bloomH = bh;
}
}
uploadReference(ref){
if(!ref || !ref.orbitData || !ref.orbitTexW || !ref.orbitTexH) return;
const gl = this.gl;
gl.bindTexture(gl.TEXTURE_2D, this.orbitTex);
gl.texImage2D(
gl.TEXTURE_2D,
0,
gl.RG32F,
ref.orbitTexW,
ref.orbitTexH,
0,
gl.RG,
gl.FLOAT,
ref.orbitData
);
gl.bindTexture(gl.TEXTURE_2D, null);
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
_bind2DPass(cam, ref, passW, passH, fullW, fullH, tileOffX, tileOffY, sampleIndex, flags, useScaled){
const gl = this.gl;
const progInfo = this._get2DProgram(cam.fractal, useScaled);
gl.useProgram(progInfo.prog);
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
this._setScalar(progInfo, 'uPrevAccum', 0);
this._setScalar(progInfo, 'uOrbitTex', 1);
this._setVec2(progInfo, 'uRes', passW, passH);
this._setVec2(progInfo, 'uFullRes', fullW, fullH);
this._setVec2(progInfo, 'uTileOffset', tileOffX, tileOffY);
this._setScalar(progInfo, 'uMaxIter', cam.effectiveMaxIter());
this._setScalar(progInfo, 'uSampleIndex', sampleIndex);
this._setScalar(progInfo, 'uPaletteId', cam.paletteId & 7);
this._setScalar(progInfo, 'uFlags', flags);
this._setScalar(progInfo, 'uRefLen', ref ? ref.refLen : 0);
this._setScalar(progInfo, 'uCritOffset', ref ? ref.critOffset : 0);
this._setScalar(progInfo, 'uCritLen', ref ? ref.critLen : 0);
this._setScalar(progInfo, 'uLog2Px', cam.log2PixelSize);
this._setScalar(progInfo, 'uPxSizeF', pxSizeF);
this._setVec2(progInfo, 'uViewOffsetF', viewOffReF, viewOffImF);
this._setVec2(progInfo, 'uViewOffsetM', viewOff.reM, viewOff.imM);
this._setVec2(progInfo, 'uViewOffsetE', viewOff.reE, viewOff.imE);
this._setScalar(progInfo, 'uPxSizeM', pxFE.m);
this._setScalar(progInfo, 'uPxSizeE', pxFE.e);
this._setVec2(progInfo, 'uRefCF', refReF, refImF);
this._setVec2(progInfo, 'uParam', paramX, paramY);
this._setVec4(progInfo, 'uCenterDF', cReHi, cReLo, cImHi, cImLo);
this._setVec2(progInfo, 'uPxDF', pxHi, pxLo);
gl.activeTexture(gl.TEXTURE1);
gl.bindTexture(gl.TEXTURE_2D, this.orbitTex);
return progInfo;
}
_bind3DPass(cam, passW, passH, fullW, fullH, tileOffX, tileOffY, sampleIndex, motionDivisor, flags, deep3D){
const gl = this.gl;
const progInfo = this._get3DProgram(cam.fractal, deep3D);
gl.useProgram(progInfo.prog);
const{ pos, right, up, fwd} = cam.cam3d.basis();
const[pxHi, pxLo] = splitDoubleDF(pos[0]);
const[pyHi, pyLo] = splitDoubleDF(pos[1]);
const[pzHi, pzLo] = splitDoubleDF(pos[2]);
const fovTan = Math.tan(0.5 * cam.cam3d.fovDeg * DEG_TO_RAD);
const pixelCone =(2.0 * fovTan) / Math.max(fullH, 1);
const autoIt = effective3DMaxIter(cam.fractal, cam.cam3d, cam.iterScale);
const maxIter = cam.explicitMaxIter > 0 ? cam.explicitMaxIter : autoIt;
const maxSteps = motionDivisor > 1 ? 160 : 280;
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
this._setScalar(progInfo, 'uPrevAccum', 0);
this._setVec2(progInfo, 'uRes', passW, passH);
this._setVec2(progInfo, 'uFullRes', fullW, fullH);
this._setVec2(progInfo, 'uTileOffset', tileOffX, tileOffY);
this._setScalar(progInfo, 'uMaxIter', maxIter);
this._setScalar(progInfo, 'uMaxSteps', maxSteps);
this._setScalar(progInfo, 'uSampleIndex', sampleIndex);
this._setScalar(progInfo, 'uPaletteId', cam.paletteId & 7);
this._setScalar(progInfo, 'uMaterialId', matId);
this._setScalar(progInfo, 'uFlags', flags);
this._setVec3(progInfo, 'uCamPos', pxHi, pyHi, pzHi);
this._setVec3(progInfo, 'uCamPosLo', pxLo, pyLo, pzLo);
this._setVec3(progInfo, 'uCamRight', right[0], right[1], right[2]);
this._setVec3(progInfo, 'uCamUp', up[0], up[1], up[2]);
this._setVec3(progInfo, 'uCamFwd', fwd[0], fwd[1], fwd[2]);
this._setScalar(progInfo, 'uFovTan', fovTan);
this._setScalar(progInfo, 'uPixelCone', pixelCone);
this._setScalar(progInfo, 'uParamA', paramA);
this._setVec4(progInfo, 'uQuatC', qc[0], qc[1], qc[2], qc[3]);
this._setScalar(progInfo, 'uMaxDist', maxDist);
this._setScalar(progInfo, 'uDetailScale', detailScale);
this._setScalar(progInfo, 'uNearT', nearT);
this._setScalar(progInfo, 'uCamDE', camDE);
this._setScalar(progInfo, 'uFocusDist', focusDist);
this._setScalar(progInfo, 'uDofAperture', dofAperture);
this._setScalar(progInfo, 'uGlowStrength', glowStrength);
return progInfo;
}
_runBloomAndPost(srcRT, bloomA, bloomB, dstFBO, dstW, dstH, cam, flags, inMotion){
const gl = this.gl;
if(cam.enableBloom && bloomA && bloomB){
const bp = this._getBloomProgram();
gl.useProgram(bp.prog);
gl.viewport(0, 0, bloomA.w, bloomA.h);
gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fbo);
gl.activeTexture(gl.TEXTURE0);
gl.bindTexture(gl.TEXTURE_2D, srcRT.tex);
this._setScalar(bp, 'uSrc', 0);
this._setVec2(bp, 'uDstSize', bloomA.w, bloomA.h);
this._setScalar(bp, 'uHorizontal', 1);
this._setScalar(bp, 'uThreshold', 0.85);
this._setScalar(bp, 'uKnee', 0.45);
this._drawFullscreen(bp);
gl.bindFramebuffer(gl.FRAMEBUFFER, bloomB.fbo);
gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
this._setScalar(bp, 'uHorizontal', 0);
this._drawFullscreen(bp);
}
const pp = this._getPostProgram();
gl.useProgram(pp.prog);
gl.bindFramebuffer(gl.FRAMEBUFFER, dstFBO);
gl.viewport(0, 0, dstW, dstH);
gl.activeTexture(gl.TEXTURE0);
gl.bindTexture(gl.TEXTURE_2D, srcRT.tex);
gl.activeTexture(gl.TEXTURE1);
gl.bindTexture(gl.TEXTURE_2D,(cam.enableBloom && bloomB) ? bloomB.tex : srcRT.tex);
this._setScalar(pp, 'uSrc', 0);
this._setScalar(pp, 'uBloom', 1);
this._setVec2(pp, 'uSrcSize', srcRT.w, srcRT.h);
this._setVec2(pp, 'uDstSize', dstW, dstH);
this._setScalar(pp, 'uExposure', cam.exposure);
this._setScalar(pp, 'uBloomStrength', cam.enableBloom ? 0.24 : 0.0);
this._setScalar(pp, 'uCasStrength', inMotion ? 0.82 : 0.22);
this._setScalar(pp, 'uFlags', flags);
this._drawFullscreen(pp);
}
renderFrame(cam, sampleIndex, motionDivisor = 1, extraFlags = 0, targetScaleOverride = null){
if(this.contextLost) return;
const gl = this.gl;
const is3d = is3DFractal(cam.fractal);
if(!is3d && cam.fractal !== FRACTAL_NOVA && !this.activeRef){
return;
}
const t0 = performance.now();
const w = Math.max(1, this.canvas.width);
const h = Math.max(1, this.canvas.height);
const div = Math.max(1, motionDivisor | 0);
const hasScaleOverride =
typeof targetScaleOverride === 'number' &&
Number.isFinite(targetScaleOverride) &&
targetScaleOverride > 0.0 &&
targetScaleOverride <= 1.0;
let cw;
let ch;
let effSample;
let inMotion;
if(hasScaleOverride){
cw = Math.max(1, Math.floor(w * targetScaleOverride));
ch = Math.max(1, Math.floor(h * targetScaleOverride));
effSample = targetScaleOverride < 0.99 ? 0 :(sampleIndex | 0);
inMotion = targetScaleOverride < 0.99 || div > 1;
} else{
cw = Math.max(1, Math.floor(w / div));
ch = Math.max(1, Math.floor(h / div));
effSample = div > 1 ? 0 :(sampleIndex | 0);
inMotion = div > 1;
}
this._ensureTargets(cw, ch);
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
gl.bindFramebuffer(gl.FRAMEBUFFER, this.accum[writeIdx].fbo);
gl.viewport(0, 0, cw, ch);
gl.activeTexture(gl.TEXTURE0);
gl.bindTexture(gl.TEXTURE_2D, this.accum[readIdx].tex);
if(is3d){
const progInfo = this._bind3DPass(cam, cw, ch, cw, ch, 0, 0, effSample, div, flags, deep3D);
this._drawFullscreen(progInfo);
} else{
const progInfo = this._bind2DPass(cam, this.activeRef, cw, ch, cw, ch, 0, 0, effSample, flags, useScaled);
this._drawFullscreen(progInfo);
}
this._runBloomAndPost(this.accum[writeIdx], this.bloomA, this.bloomB, null, w, h, cam, flags, inMotion);
gl.bindFramebuffer(gl.FRAMEBUFFER, null);
const elapsed = performance.now() - t0;
this.lastFrameMs = elapsed;
this.lastGpuMs = elapsed;
this.smoothFrameMs = this.smoothFrameMs === 0.0 ? elapsed :(0.85 * this.smoothFrameMs + 0.15 * elapsed);
this.sampleCount = effSample + 1;
}
getTelemetry(){
return{
backend: 'WebGL2',
adapterName: this.adapterName,
hasTimestampQuery: false,
lastGpuMs: this.lastFrameMs,
smoothFrameMs: this.smoothFrameMs,
sampleCount: this.sampleCount,
usingScaledFP32: this.usingScaledFP32,
usingDeep3D: this.usingDeep3D,
blaType: 0,
};
}
dispose(){
if(this.canvas){
if(this._onContextLost){
this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
}
if(this._onContextRestored){
this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored);
}
}
const gl = this.gl;
if(!gl) return;
this._destroyRT(this.accum[0]);
this._destroyRT(this.accum[1]);
this._destroyRT(this.bloomA);
this._destroyRT(this.bloomB);
this.accum =[null, null];
this.bloomA = null;
this.bloomB = null;
if(this.orbitTex){
gl.deleteTexture(this.orbitTex);
this.orbitTex = null;
}
if(this.quadBuf){
gl.deleteBuffer(this.quadBuf);
this.quadBuf = null;
}
if(this.vao){
gl.deleteVertexArray(this.vao);
this.vao = null;
}
for(const p of this.programs2D.values()){
gl.deleteProgram(p.prog);
}
for(const p of this.programs3D.values()){
gl.deleteProgram(p.prog);
}
this.programs2D.clear();
this.programs3D.clear();
if(this.bloomProg){
gl.deleteProgram(this.bloomProg.prog);
this.bloomProg = null;
}
if(this.postProg){
gl.deleteProgram(this.postProg.prog);
this.postProg = null;
}
if(this.vertShader){
gl.deleteShader(this.vertShader);
this.vertShader = null;
}
}
async export4KPNG(cam, activeRef, onProgress){
const gl = this.gl;
const is3d = is3DFractal(cam.fractal);
if(!is3d && cam.fractal !== FRACTAL_NOVA && !activeRef){
throw new Error('Reference orbit not ready yet.');
}
if(!is3d && activeRef && this.activeRef !== activeRef){
this.uploadReference(activeRef);
}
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
this._createRT(tileW, tileH, this.useFloatFBO),
this._createRT(tileW, tileH, this.useFloatFBO),
];
const tileBloomA = this._createRT(bw, bh, this.useFloatFBO);
const tileBloomB = this._createRT(bw, bh, this.useFloatFBO);
const tileOut = this._createRT(tileW, tileH, false);
const exportCanvas = document.createElement('canvas');
exportCanvas.width = fullW;
exportCanvas.height = fullH;
const ctx = exportCanvas.getContext('2d');
const rawBuf = new Uint8Array(tileW * tileH * 4);
const imgData = ctx.createImageData(tileW, tileH);
const deep3D = is3d && cam.cam3d.usesDeepDf32();
const useScaled = !is3d && cam.fractal !== FRACTAL_NOVA &&(
cam.log2PixelSize < -90.0 ||
(activeRef && activeRef.builtLog2PixelSize < -90.0)
);
const flags = this._buildFlags(cam, 0, deep3D);
try{
for(let ty = 0; ty < tilesY; ++ty){
for(let tx = 0; tx < tilesX; ++tx){
const tileX = tx * tileW;
const tileY = ty * tileH;
for(let s = 0; s < spp; ++s){
const writeIdx = s & 1;
const readIdx = 1 - writeIdx;
gl.bindFramebuffer(gl.FRAMEBUFFER, tileAccum[writeIdx].fbo);
gl.viewport(0, 0, tileW, tileH);
gl.activeTexture(gl.TEXTURE0);
gl.bindTexture(gl.TEXTURE_2D, tileAccum[readIdx].tex);
if(is3d){
const progInfo = this._bind3DPass(cam, tileW, tileH, fullW, fullH, tileX, tileY, s, 1, flags, deep3D);
this._drawFullscreen(progInfo);
} else{
const progInfo = this._bind2DPass(cam, activeRef, tileW, tileH, fullW, fullH, tileX, tileY, s, flags, useScaled);
this._drawFullscreen(progInfo);
}
}
const finalSrc = tileAccum[(spp - 1) & 1];
this._runBloomAndPost(finalSrc, tileBloomA, tileBloomB, tileOut.fbo, tileW, tileH, cam, flags, false);
gl.bindFramebuffer(gl.FRAMEBUFFER, tileOut.fbo);
gl.readPixels(0, 0, tileW, tileH, gl.RGBA, gl.UNSIGNED_BYTE, rawBuf);
gl.bindFramebuffer(gl.FRAMEBUFFER, null);
const rowBytes = tileW * 4;
for(let row = 0; row < tileH; ++row){
const srcOff =(tileH - 1 - row) * rowBytes;
const dstOff = row * rowBytes;
imgData.data.set(rawBuf.subarray(srcOff, srcOff + rowBytes), dstOff);
}
ctx.putImageData(imgData, tileX, fullH -(ty + 1) * tileH);
const done = ty * tilesX + tx + 1;
if(onProgress) onProgress(done /(tilesX * tilesY), done, tilesX * tilesY);
await new Promise((r) => setTimeout(r, 0));
}
}
} finally{
this._destroyRT(tileAccum[0]);
this._destroyRT(tileAccum[1]);
this._destroyRT(tileBloomA);
this._destroyRT(tileBloomB);
this._destroyRT(tileOut);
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
}
