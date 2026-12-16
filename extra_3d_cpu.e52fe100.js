'use strict';
import{ EXTRA_3D_BY_ID} from './extra_3d_catalog.6c5b8ad7.js';
const cl =(v, lo, hi) =>(v < lo ? lo : v > hi ? hi : v);
const fr =(v) => v - Math.floor(v);
const PHI = 1.61803398875;
const n3 =(x, y, z) =>{ const l = Math.hypot(x, y, z); return[x / l, y / l, z / l];};
const boxDE =(x, y, z, bx, by, bz) =>{
const qx = Math.abs(x) - bx, qy = Math.abs(y) - by, qz = Math.abs(z) - bz;
return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0);
};
const icoN1 =[(-1) * 0.5,(PHI - 1) * 0.5, PHI * 0.5];
const icoN2 =[(-PHI) * 0.5, 0.5,(PHI - 1) * 0.5];
const icoN3 =[(PHI - 1) * 0.5,(-PHI) * 0.5, 0.5];
const icoV = n3(0, 1, PHI).map((v) => v * 1.25);
const dodN1 = n3(-1, PHI - 1, PHI);
const dodN2 = n3(PHI - 1, PHI, -1);
const dodN3 = n3(PHI, -1, PHI - 1);
const dodV = n3(1, 1, 1).map((v) => v * 1.18);
const dodF = n3(0, 1, PHI);
function evalCore(type, x, y, z, a){
if(type === 14){
let px = x, py = y, pz = z, s = 1;
for(let i = 0; i < 8; i++){
px = -1 + 2 * fr(0.5 * px + 0.5);
py = -1 + 2 * fr(0.5 * py + 0.5);
pz = -1 + 2 * fr(0.5 * pz + 0.5);
const k = a / Math.max(px * px + py * py + pz * pz, 1e-4);
px *= k; py *= k; pz *= k; s *= k;
}
return Math.max(0.25 * Math.abs(py) / Math.max(s, 1e-6), Math.hypot(x, y, z) - 1.95);
}
if(type === 15){
let px = x, py = y + 0.96, pz = z, s = 1;
const p0y = py, b = 0.05, bx = 0.94, ba = b / a;
for(let i = 0; i < 10; i++){
px += ba * py;
px -= 2 * bx * Math.floor(0.5 *(px / bx + 1));
pz -= 2 * bx * Math.floor(0.5 *(pz / bx + 1));
px -= ba * py;
if(py >= 0.5 * a){ px = -px; py = a - py; pz = -pz;}
const r2 = px * px + py * py + pz * pz;
if(r2 < 1){ const k = 1 / Math.max(r2, 1e-4); px *= k; py *= k; pz *= k; s *= k;}
if(py < -1.5 || py > a + 1.5) break;
}
let dk = Math.min(py, a - py) / Math.max(s, 1e-6);
const lenP = Math.hypot(px, py, pz);
if(dk > 0.06 && lenP > 1) dk = Math.min(dk, Math.max(lenP - 1, 0.06) / Math.max(s, 1e-6));
const slab = Math.max(Math.abs(p0y - 0.5 * a) -(0.5 * a - 0.05), Math.hypot(x, p0y - 0.5 * a, z) - 1.98);
return Math.max(dk, slab);
}
if(type === 16){
let px = x, py = y, pz = z, df = 1;
for(let i = 0; i < 9; i++){
px = 2 * cl(px, -0.88, 0.88) - px;
py = 2 * cl(py, -0.92, 0.92) - py;
pz = 2 * cl(pz, -0.85, 0.85) - pz;
const k = Math.max(a / Math.max(px * px + py * py + pz * pz, 1e-6), 1);
px = px * k + 0.032; py = py * k - 0.024; pz = pz * k + 0.038;
df *= k;
}
const rxy = Math.hypot(px, py), r3 = Math.hypot(rxy, pz);
return Math.max(0.8 * Math.max(rxy - 0.9, Math.abs(rxy * pz) / Math.max(r3, 1e-6)) / Math.max(df, 1e-6), Math.hypot(x, y, z) - 2.2);
}
if(type === 17){
let qx = x * 0.68, qy = y * 0.68, qz = z * 0.68, s = 0.68;
const r2i = a * a, cs = Math.sqrt((1 + r2i) / 3);
for(let i = 0; i < 11; i++){
qx = Math.abs(qx); qy = Math.abs(qy); qz = Math.abs(qz);
if(qx < qy)[qx, qy] =[qy, qx];
if(qx < qz)[qx, qz] =[qz, qx];
if(qy < qz)[qy, qz] =[qz, qy];
const dx = qx - cs, dy = qy - cs, dz = qz - cs, r2 = dx * dx + dy * dy + dz * dz;
if(r2 < r2i){ const k = r2i / Math.max(r2, 1e-6); qx = cs + dx * k; qy = cs + dy * k; qz = cs + dz * k; s *= k;}
}
return Math.max(Math.min(Math.hypot(qy, qz) - 0.052, Math.hypot(qx - 0.46, qy - 0.46, qz) - 0.095) / Math.max(s, 1e-6), Math.hypot(x, y, z) - 1.44);
}
if(type === 18){
let qx = x, qy = y, qz = z, s = 1;
const sc1 = a - 1;
for(let i = 0; i < 12; i++){
if(qx + qy < 0)[qx, qy] =[-qy, -qx];
if(qx + qz < 0)[qx, qz] =[-qz, -qx];
if(qy + qz < 0)[qy, qz] =[-qz, -qy];
qx = qx * a - sc1; qy = qy * a - sc1; qz = qz * a - sc1;
s *= a;
}
return(Math.max(-qx - qy - qz, qx + qy - qz, -qx + qy + qz, qx - qy + qz) - 1) * 0.57735027 / Math.max(s, 1e-6);
}
if(type === 19 || type === 20){
const isIco = type === 19,[n1, n2, n3v, vv, sc, it, jj] = isIco ?[icoN1, icoN2, icoN3, icoV, 2, 10, 3] :[dodN1, dodN2, dodN3, dodV, 2.48, 9, 2];
const c1 = Math.cos(a), s1 = Math.sin(a);
let qx = x, qy = y, qz = z, s = 1;
for(let i = 0; i < it; i++){
for(let j = 0; j < jj; j++){
qx = Math.abs(qx); qy = Math.abs(qy); qz = Math.abs(qz);
for(const n of[n1, n2, n3v]){
const d = qx * n[0] + qy * n[1] + qz * n[2];
if(d < 0){ qx -= 2 * d * n[0]; qy -= 2 * d * n[1]; qz -= 2 * d * n[2];}
}
}
if(isIco){ const nx = c1 * qx - s1 * qy; qy = s1 * qx + c1 * qy; qx = nx;}
else{ const ny = c1 * qy - s1 * qz; qz = s1 * qy + c1 * qz; qy = ny;}
qx = qx * sc - vv[0] *(sc - 1); qy = qy * sc - vv[1] *(sc - 1); qz = qz * sc - vv[2] *(sc - 1);
s *= sc;
}
if(isIco) return(Math.hypot(qx, qy, qz) - 1.22) / Math.max(s, 1e-6);
const ax = Math.abs(qx), ay = Math.abs(qy), az = Math.abs(qz);
const d1 = Math.abs(ax * dodF[0] + ay * dodF[1] + az * dodF[2]);
const d2 = Math.abs(ax * dodF[1] + ay * dodF[2] + az * dodF[0]);
const d3 = Math.abs(ax * dodF[2] + ay * dodF[0] + az * dodF[1]);
return(Math.max(d1, d2, d3) - 0.88) / Math.max(s, 1e-6);
}
if(type === 21){
const k = cl(a, 0.28, 0.48), sc = 1 / k, sc1 = sc - 1, kz = 1 - 2 * k, ky = 1 - 2 * k * k;
let qx = x, qy = y, qz = z, s = 1, hd = -1;
for(let i = 0; i < 6; i++){
qx = Math.abs(qx); qy = Math.abs(qy); qz = Math.abs(qz);
if(qx < qy)[qx, qy] =[qy, qx];
if(qx < qz)[qx, qz] =[qz, qx];
if(qy < qz)[qy, qz] =[qz, qy];
if(qz < kz && qy < ky){
const out = Math.hypot(Math.max(qx - 1, 0), Math.max(qy - 1, 0), Math.max(qz - 1, 0));
hd = Math.hypot(out, Math.min(kz - qz, ky - qy)) / s;
break;
}
qx = qx * sc - sc1; qy = qy * sc - sc1; qz = qz * sc - sc1;
if(qz < -1) qz += 2;
s *= sc;
}
return hd >= 0 ? hd : boxDE(qx, qy, qz, 1, 1, 1) / s;
}
if(type === 22){
const py0 = y - 0.05;
let qx = x, qy = py0, qz = z, dr = 1;
for(let i = 0; i < 11; i++){
qx = cl(qx, -1, 1) * 2 - qx;
qz = cl(qz, -1, 1) * 2 - qz;
qy = Math.abs(qy) - 0.18;
const k = cl(1 / Math.max(qx * qx + qy * qy + qz * qz, 1e-5), 1, 4);
qx = qx * k * a - 0.75 *(a - 1);
qy = qy * k * a - 0.42 *(a - 1);
qz = qz * k * a - 0.75 *(a - 1);
dr = dr * k * a + 1;
if(qx * qx + qy * qy + qz * qz > 1e5) break;
}
return Math.max(boxDE(qx, qy, qz, 1.15, 0.38, 1.15) / Math.max(dr, 1e-6), boxDE(x, py0, z, 1.65, 0.72, 1.65));
}
if(type === 23){
let qx = x, qy = y, qz = z, dr = 1;
const sc1 = a - 1;
for(let i = 0; i < 9; i++){
qx = Math.abs(qx); qy = Math.abs(qy); qz = Math.abs(qz);
if(qx < qy)[qx, qy] =[qy, qx];
if(qx < qz)[qx, qz] =[qz, qx];
if(qy < qz)[qy, qz] =[qz, qy];
qx = qx * a - sc1; qy = qy * a - sc1; qz = qz * a - sc1;
if(qz < -0.5 * sc1) qz += sc1;
dr *= a;
const r2 = qx * qx + qy * qy + qz * qz;
if(r2 < 0.5){ qx *= 2; qy *= 2; qz *= 2; dr *= 2;}
else if(r2 < 1){ const k = 1 / Math.max(r2, 1e-6); qx *= k; qy *= k; qz *= k; dr *= k;}
}
return boxDE(qx, qy, qz, 1, 1, 1) / Math.max(dr, 1e-6);
}
if(type === 24){
let qx = x * 0.85, qy = y * 0.85, qz = z * 0.85, dr = 0.85;
for(let i = 0; i < 11; i++){
qx = Math.abs(qx); qy = Math.abs(qy); qz = Math.abs(qz);
const k = 1 / cl(qx * qx + qy * qy + qz * qz, 0.14, 1);
qx = qx * k - a; qy = qy * k - 0.94; qz = qz * k - 1.18;
dr *= k;
}
const db = Math.min(Math.hypot(qx, qy), Math.hypot(qy, qz), Math.hypot(qx, qz)) - 0.095;
return Math.max(db / Math.max(dr, 1e-6), Math.hypot(x, y, z) - 1.95);
}
if(type === 25){
const cx = -(y + 0.72), cy = x, cz = z, oy =(a - 1) * 0.35, oz =(a - 1) * 0.18;
let zx = cx, zy = cy, zz = cz, dr = 1, r = 0;
for(let i = 0; i < 10; i++){
r = Math.hypot(zx, zy, zz);
if(r > 4) break;
dr = 2 * r * dr + 1;
const t = zy * zy + zz * zz, inv = t > 1e-12 ? 1 / Math.sqrt(t) : 0;
const nx = zx * zx - t, ny = 2 * zx *(zy * zy - zz * zz) * inv, nz = 4 * zx * zy * zz * inv;
zx = nx + cx; zy = ny + cy + oy; zz = nz + cz + oz;
}
r = Math.hypot(zx, zy, zz);
return 0.5 * Math.log(Math.max(r, 1e-6)) * r / Math.max(dr, 1e-6);
}
if(type === 26 || type === 27 || type === 30){
let zx = type === 26 ? x - 0.35 : x, zy = type === 26 ? y - 0.2 : y, zz = type === 26 ? z - 0.2 : z;
const px = zx, py = zy, pz = zz, it = type === 30 ? 8 : 11, bail = type === 26 ? 3.5 : 3;
const pw = type === 30 ? 4 : a, c1 = Math.cos(a), s1 = Math.sin(a);
let dr = 1, r = 0;
for(let i = 0; i < it; i++){
if(type === 30){
zx = Math.abs(zx); zy = Math.abs(zy); zz = Math.abs(zz);
if(zx < zy)[zx, zy] =[zy, zx];
if(zx < zz)[zx, zz] =[zz, zx];
if(zy < zz)[zy, zz] =[zz, zy];
const nx = c1 * zx - s1 * zy; zy = s1 * zx + c1 * zy; zx = nx;
}
r = Math.hypot(zx, zy, zz);
if(r > bail) break;
if(type === 26 && Math.abs(pw - 2) < 0.05){
const ax = Math.abs(zx), ay = Math.abs(zy), az = Math.abs(zz);
dr = 2 * r * dr + 1;
zx = ax * ax - ay * ay - az * az + px;
zy = 2 * ax * ay + py;
zz = 2 * ax * az + pz;
} else{
const ax = type === 26 ? Math.abs(zx) : zx, ay = type === 26 ? Math.abs(zy) : zy, az = type === 26 ? Math.abs(zz) : zz;
const th = Math.acos(cl(az / Math.max(r, 1e-9), -1, 1)) * pw;
const ph =(type === 27 ? -Math.atan2(ay, ax) : Math.atan2(ay, ax)) * pw;
const rpm1 = Math.pow(Math.max(r, 1e-9), pw - 1), zr = rpm1 * r, st = Math.sin(th);
dr = rpm1 * pw * dr + 1;
zx = zr * st * Math.cos(ph) + px;
zy = zr * st * Math.sin(ph) + py;
zz = zr *(type === 27 ? -Math.cos(th) : Math.cos(th)) + pz;
}
}
r = Math.hypot(zx, zy, zz);
return 0.5 * Math.log(Math.max(r, 1e-6)) * r / Math.max(dr, 1e-6);
}
if(type === 28){
const px = x - 0.55, py = y, pz = z;
const cx = px +(-0.72 - px) * a, cy = py +(0.24 - py) * a, cz = pz +(0.18 - pz) * a;
let zx = px, zy = py, zz = pz, dr = 1, r = 0;
for(let i = 0; i < 10; i++){
r = Math.hypot(zx, zy, zz);
if(r > 3.5) break;
dr = 2 * r * dr +(1 - a);
const nx = zx * zx - zy * zy - zz * zz, ny = zy *(2 * zx - zz), nz = zz *(2 * zx + zy);
zx = nx + cx; zy = ny + cy; zz = nz + cz;
}
r = Math.hypot(zx, zy, zz);
return 0.5 * Math.log(Math.max(r, 1e-6)) * r / Math.max(dr, 1e-6);
}
if(type === 29 || type === 31){
const isAex = type === 29;
const cx = isAex ? Math.abs(x + y + z) - a : -0.44;
const cy = isAex ? Math.abs(-x - y + z) - a : 0.56;
const cz = isAex ? Math.abs(-x + y - z) - a : a;
const cw = isAex ? Math.abs(x - y - z) - a : 0.16;
let zx = isAex ? cx : x, zy = isAex ? cy : y, zz = isAex ? cz : z, zw = isAex ? cw : 0, dr = 1;
const[it, bail2] = isAex ?[11, 36] :[12, 16];
for(let i = 0; i < it; i++){
const r2 = zx * zx + zy * zy + zz * zz + zw * zw;
if(r2 > bail2) break;
dr = 2 * Math.sqrt(Math.max(r2, 1e-12)) * dr +(isAex ? 1 : 0);
const nx = zx * zx - zy * zy - zz * zz + zw * zw + cx;
const ny = 2 *(zx * zy - zz * zw) + cy;
const nz = 2 *(zx * zz - zy * zw) + cz;
const nw = 2 *(zx * zw + zy * zz) + cw;
zx = nx; zy = ny; zz = nz; zw = nw;
}
const r = Math.sqrt(Math.max(zx * zx + zy * zy + zz * zz + zw * zw, 1e-12));
return(isAex ? 0.45 : 0.5) * r * Math.log(Math.max(r, 1e-6)) / Math.max(dr, 1e-6);
}
if(type === 32){
let qx = x, qy = y + 0.05, qz = z, s = 1, db = 1e9;
const kLog = Math.log(1.32), sec = 9, tau = 6.2831853;
for(let i = 0; i < 7; i++){
const rxz = Math.hypot(qx, qz);
db = Math.min(db,(Math.max(rxz * 0.894427 +(qy - 1.05) * 0.447214, -qy - 0.85) + 0.02) / s);
const h = cl(1.05 - qy, 0.14, 1.8);
const tier = cl(Math.floor(Math.log(h / 0.16) / kLog + 0.5), 0, 8);
const hk = 0.16 * Math.pow(1.32, tier), yk = 1.05 - hk, rk = 0.46 * hk;
const twist = tier *(0.5 + a) *(tau / sec);
const ang = Math.atan2(qz, qx) - twist;
const ba = Math.floor(ang *(sec / tau) + 0.5) *(tau / sec) + twist;
const ca = Math.cos(ba), sa = Math.sin(ba);
const dx = qx - rk * ca, dy = qy - yk, dz = qz - rk * sa;
const rad = dx * ca + dz * sa, tang = -dx * sa + dz * ca, bs = 0.25 * hk;
qx =(rad * 0.56 - dy * 0.8285) / bs;
qy =(rad * 0.8285 + dy * 0.56) / bs - 0.1;
qz = tang / bs;
s /= bs;
}
return db;
}
const cx = x * 0.65, cy = y * 0.65, cz = z * 0.65, cw = 0;
let zx = 1, zy = 0, zz = 0, zw = 0, d1x = 0, d1y = 0, d2x = 0, d2y = 0;
const c1x = cx + cw, c1y = cy - cz, c2x = cx - cw, c2y = cy + cz, r3 = a / 3;
for(let i = 0; i < 14; i++){
if(zx * zx + zy * zy + zz * zz + zw * zw > 25) break;
const u1x = zx + zw, u1y = zy - zz, u2x = zx - zw, u2y = zy + zz;
const u1_2x = u1x * u1x - u1y * u1y, u1_2y = 2 * u1x * u1y;
const u2_2x = u2x * u2x - u2y * u2y, u2_2y = 2 * u2x * u2y;
const d1_2 = Math.max(u1_2x * u1_2x + u1_2y * u1_2y, 1e-6), d2_2 = Math.max(u2_2x * u2_2x + u2_2y * u2_2y, 1e-6);
const i1_2x = u1_2x / d1_2, i1_2y = -u1_2y / d1_2, i2_2x = u2_2x / d2_2, i2_2y = -u2_2y / d2_2;
const u1_3x = u1_2x * u1x - u1_2y * u1y, u1_3y = u1_2x * u1y + u1_2y * u1x;
const u2_3x = u2_2x * u2x - u2_2y * u2y, u2_3y = u2_2x * u2y + u2_2y * u2x;
const d1_3 = Math.max(u1_3x * u1_3x + u1_3y * u1_3y, 1e-6), d2_3 = Math.max(u2_3x * u2_3x + u2_3y * u2_3y, 1e-6);
const f1x = 1 - r3 *(1 + 2 * u1_3x / d1_3), f1y = -r3 *(-2 * u1_3y / d1_3);
const f2x = 1 - r3 *(1 + 2 * u2_3x / d2_3), f2y = -r3 *(-2 * u2_3y / d2_3);
[d1x, d1y] =[f1x * d1x - f1y * d1y + 0.65, f1x * d1y + f1y * d1x];
[d2x, d2y] =[f2x * d2x - f2y * d2y + 0.65, f2x * d2y + f2y * d2x];
const n1x = u1x - r3 *(u1x - i1_2x) + c1x, n1y = u1y - r3 *(u1y - i1_2y) + c1y;
const n2x = u2x - r3 *(u2x - i2_2x) + c2x, n2y = u2y - r3 *(u2y - i2_2y) + c2y;
zx = 0.5 *(n1x + n2x); zy = 0.5 *(n1y + n2y); zz = 0.5 *(n2y - n1y); zw = 0.5 *(n1x - n2x);
}
const dr = Math.max(Math.hypot(d1x, d1y), Math.hypot(d2x, d2y), 1);
return(Math.hypot(zx, zy, zz, zw) - 1.28) / dr;
}
export function evalExtra3DDEImpl(type, x, y, z, paramA){
const meta = EXTRA_3D_BY_ID.get(type);
if(!meta) return 0.5;
const a = Number.isFinite(paramA) ? paramA : meta.paramDefault;
const d = evalCore(type, x, y, z, a);
return Number.isFinite(d) ? d : 0.5;
}
