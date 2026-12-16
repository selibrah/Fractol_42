'use strict';
const EXTRA_3D_WGSL ={
14:{
boundR: 2.35,
stepScale: 0.65,
body: `
  let paramA: f32 = params.camPos.w;
  var q: vec3<f32> = p;
  var s: f32 = 1.0;
  var min_r2: f32 = 1e9;
  var min_plane: f32 = 1e9;
  for (var i: i32 = 0; i < 8; i = i + 1) {
    q = vec3<f32>(-1.0) + 2.0 * fract(0.5 * q + vec3<f32>(0.5));
    let r2: f32 = dot(q, q);
    min_r2 = min(min_r2, r2);
    min_plane = min(min_plane, min(abs(q.x), min(abs(q.y), abs(q.z))));
    let k: f32 = paramA / max(r2, 1e-4);
    q = q * k;
    s = s * k;
  }
  let d_foam: f32 = 0.25 * abs(q.y) / max(s, 1e-6);
  let d_sph: f32 = length(p) - 1.95;
  let trap: vec3<f32> = vec3<f32>(
    clamp(sqrt(min_r2), 0.0, 2.0),
    clamp(min_plane, 0.0, 1.5),
    clamp(log2(max(s, 1.0)) * 0.08, 0.0, 1.0)
  );
  return DEHit(max(d_foam, d_sph), trap);
`,
},
15:{
boundR: 2.45,
stepScale: 0.50,
body: `
  let paramA: f32 = params.camPos.w;
  let p_s: vec3<f32> = p + vec3<f32>(0.0, 0.96, 0.0);
  var q: vec3<f32> = p_s;
  let a: f32 = paramA;
  let b: f32 = 0.05;
  let f: f32 = 1.0;
  let box_sz: vec2<f32> = vec2<f32>(0.94, 0.94);
  var s: f32 = 1.0;
  var min_r2: f32 = 1e9;
  var min_y: f32 = 1e9;
  for (var i: i32 = 0; i < 10; i = i + 1) {
    q.x = q.x + (b / a) * q.y;
    let xz_sh: vec2<f32> = 2.0 * box_sz * floor(0.5 * (q.xz / box_sz + vec2<f32>(1.0)));
    q.x = q.x - xz_sh.x;
    q.z = q.z - xz_sh.y;
    q.x = q.x - (b / a) * q.y;
    if (q.y >= 0.5 * a) {
      q = vec3<f32>(-f * q.x, a - q.y, -f * q.z);
    }
    let r2: f32 = dot(q, q);
    min_r2 = min(min_r2, r2);
    min_y = min(min_y, min(abs(q.y), abs(a - q.y)));
    if (r2 < 1.0) {
      let k: f32 = 1.0 / max(r2, 1e-4);
      q = q * k;
      s = s * k;
    }
    if (q.y < -1.5 || q.y > a + 1.5) { break; }
  }
  var d_k: f32 = min(q.y, a - q.y) / max(s, 1e-6);
  if (d_k > 0.06 && dot(q, q) > 1.0) {
    d_k = min(d_k, max(length(q) - 1.0, 0.06) / max(s, 1e-6));
  }
  let d_slab: f32 = max(
    abs(p_s.y - 0.5 * a) - (0.5 * a - 0.05),
    length(p_s - vec3<f32>(0.0, 0.5 * a, 0.0)) - 1.98
  );
  let trap: vec3<f32> = vec3<f32>(
    clamp(sqrt(min_r2), 0.0, 2.0),
    clamp(min_y, 0.0, 1.5),
    clamp(log2(max(s, 1.0)) * 0.09, 0.0, 1.0)
  );
  return DEHit(max(d_k, d_slab), trap);
`,
},
16:{
boundR: 2.50,
stepScale: 0.60,
body: `
  let paramA: f32 = params.camPos.w;
  var q: vec3<f32> = p;
  let csize: vec3<f32> = vec3<f32>(0.88, 0.92, 0.85);
  var de_fac: f32 = 1.0;
  var min_r2: f32 = 1e9;
  var min_z: f32 = 1e9;
  for (var i: i32 = 0; i < 9; i = i + 1) {
    q = 2.0 * clamp(q, -csize, csize) - q;
    let r2: f32 = dot(q, q);
    min_r2 = min(min_r2, r2);
    min_z = min(min_z, abs(q.z));
    let k: f32 = max(paramA / max(r2, 1e-6), 1.0);
    q = q * k + vec3<f32>(0.032, -0.024, 0.038);
    de_fac = de_fac * k;
  }
  let rxy: f32 = length(q.xy);
  let r3: f32 = length(q);
  let d_coral: f32 = 0.80 * max(rxy - 0.90, abs(rxy * q.z) / max(r3, 1e-6)) / max(de_fac, 1e-6);
  let d_env: f32 = length(p) - 2.20;
  let trap: vec3<f32> = vec3<f32>(
    clamp(sqrt(min_r2), 0.0, 2.0),
    clamp(min_z, 0.0, 1.5),
    clamp(log2(max(de_fac, 1.0)) * 0.08, 0.0, 1.0)
  );
  return DEHit(max(d_coral, d_env), trap);
`,
},
17:{
boundR: 1.85,
stepScale: 0.62,
body: `
  let paramA: f32 = params.camPos.w;
  var q: vec3<f32> = p * 0.68;
  var s: f32 = 0.68;
  let r_inv: f32 = paramA;
  let r_inv2: f32 = r_inv * r_inv;
  let c_sph: vec3<f32> = normalize(vec3<f32>(1.0, 1.0, 1.0)) * sqrt(1.0 + r_inv2);
  var min_r2: f32 = 1e9;
  var min_edge: f32 = 1e9;
  for (var i: i32 = 0; i < 11; i = i + 1) {
    q = abs(q);
    if (q.x < q.y) { let t: f32 = q.x; q.x = q.y; q.y = t; }
    if (q.x < q.z) { let t: f32 = q.x; q.x = q.z; q.z = t; }
    if (q.y < q.z) { let t: f32 = q.y; q.y = q.z; q.z = t; }
    let d_c: vec3<f32> = q - c_sph;
    let r2: f32 = dot(d_c, d_c);
    min_r2 = min(min_r2, r2);
    min_edge = min(min_edge, length(q.yz));
    if (r2 < r_inv2) {
      let k: f32 = r_inv2 / max(r2, 1e-6);
      q = c_sph + d_c * k;
      s = s * k;
    }
  }
  let d_strut: f32 = min(length(q.yz) - 0.052, length(q - vec3<f32>(0.46, 0.46, 0.0)) - 0.095) / max(s, 1e-6);
  let d_ball: f32 = length(p) - 1.44;
  let trap: vec3<f32> = vec3<f32>(
    clamp(sqrt(min_r2), 0.0, 2.0),
    clamp(min_edge * 2.2, 0.0, 1.5),
    clamp(log2(max(s, 1.0)) * 0.11, 0.0, 1.0)
  );
  return DEHit(max(d_strut, d_ball), trap);
`,
},
18:{
boundR: 2.20,
stepScale: 0.85,
body: `
  let paramA: f32 = params.camPos.w;
  var q: vec3<f32> = p;
  var s: f32 = 1.0;
  let sc: f32 = paramA;
  var min_r2: f32 = 1e9;
  var min_ax: f32 = 1e9;
  for (var i: i32 = 0; i < 12; i = i + 1) {
    if (q.x + q.y < 0.0) { let t: f32 = q.x; q.x = -q.y; q.y = -t; }
    if (q.x + q.z < 0.0) { let t: f32 = q.x; q.x = -q.z; q.z = -t; }
    if (q.y + q.z < 0.0) { let t: f32 = q.y; q.y = -q.z; q.z = -t; }
    min_r2 = min(min_r2, dot(q, q));
    min_ax = min(min_ax, min(abs(q.x), min(abs(q.y), abs(q.z))));
    q = q * sc - vec3<f32>(sc - 1.0);
    s = s * sc;
  }
  let d_tet: f32 = (max(
    max(-q.x - q.y - q.z, q.x + q.y - q.z),
    max(-q.x + q.y + q.z, q.x - q.y + q.z)
  ) - 1.0) * 0.57735027;
  let trap: vec3<f32> = vec3<f32>(
    clamp(sqrt(min_r2), 0.0, 2.0),
    clamp(min_ax, 0.0, 1.5),
    clamp(log2(max(s, 1.0)) * 0.07, 0.0, 1.0)
  );
  return DEHit(d_tet / max(s, 1e-6), trap);
`,
},
19:{
boundR: 1.90,
stepScale: 0.78,
body: `
  let paramA: f32 = params.camPos.w;
  let PHI: f32 = 1.61803398875;
  let n1: vec3<f32> = 0.5 * vec3<f32>(-1.0, PHI - 1.0, PHI);
  let n2: vec3<f32> = 0.5 * vec3<f32>(-PHI, 1.0, PHI - 1.0);
  let n3: vec3<f32> = 0.5 * vec3<f32>(PHI - 1.0, -PHI, 1.0);
  let v_ico: vec3<f32> = normalize(vec3<f32>(0.0, 1.0, PHI)) * 1.25;
  let c1: f32 = cos(paramA);
  let s1: f32 = sin(paramA);
  var q: vec3<f32> = p;
  var s: f32 = 1.0;
  var min_r2: f32 = 1e9;
  var min_ax: f32 = 1e9;
  for (var i: i32 = 0; i < 10; i = i + 1) {
    for (var j: i32 = 0; j < 3; j = j + 1) {
      q = abs(q);
      q = q - 2.0 * min(0.0, dot(q, n1)) * n1;
      q = q - 2.0 * min(0.0, dot(q, n2)) * n2;
      q = q - 2.0 * min(0.0, dot(q, n3)) * n3;
    }
    let nx: f32 = c1 * q.x - s1 * q.y;
    let ny: f32 = s1 * q.x + c1 * q.y;
    q.x = nx;
    q.y = ny;
    min_r2 = min(min_r2, dot(q, q));
    min_ax = min(min_ax, min(abs(q.x), abs(q.y)));
    q = q * 2.0 - v_ico;
    s = s * 2.0;
  }
  let d: f32 = (length(q) - 1.22) / max(s, 1e-6);
  let trap: vec3<f32> = vec3<f32>(
    clamp(sqrt(min_r2), 0.0, 2.0),
    clamp(min_ax * 1.4, 0.0, 1.5),
    clamp(log2(max(s, 1.0)) * 0.09, 0.0, 1.0)
  );
  return DEHit(d, trap);
`,
},
20:{
boundR: 2.00,
stepScale: 0.72,
body: `
  let paramA: f32 = params.camPos.w;
  let PHI: f32 = 1.61803398875;
  let n1: vec3<f32> = normalize(vec3<f32>(-1.0, PHI - 1.0, PHI));
  let n2: vec3<f32> = normalize(vec3<f32>(PHI - 1.0, PHI, -1.0));
  let n3: vec3<f32> = normalize(vec3<f32>(PHI, -1.0, PHI - 1.0));
  let v_dod: vec3<f32> = normalize(vec3<f32>(1.0, 1.0, 1.0)) * 1.18;
  let face_n: vec3<f32> = normalize(vec3<f32>(0.0, 1.0, PHI));
  let c1: f32 = cos(paramA);
  let s1: f32 = sin(paramA);
  let scale: f32 = 2.48;
  var q: vec3<f32> = p;
  var s: f32 = 1.0;
  var min_r2: f32 = 1e9;
  var min_ax: f32 = 1e9;
  for (var i: i32 = 0; i < 9; i = i + 1) {
    for (var j: i32 = 0; j < 2; j = j + 1) {
      q = abs(q);
      q = q - 2.0 * min(0.0, dot(q, n1)) * n1;
      q = q - 2.0 * min(0.0, dot(q, n2)) * n2;
      q = q - 2.0 * min(0.0, dot(q, n3)) * n3;
    }
    let ny: f32 = c1 * q.y - s1 * q.z;
    let nz: f32 = s1 * q.y + c1 * q.z;
    q.y = ny;
    q.z = nz;
    min_r2 = min(min_r2, dot(q, q));
    min_ax = min(min_ax, abs(dot(q, face_n)));
    q = q * scale - v_dod * (scale - 1.0);
    s = s * scale;
  }
  let aq: vec3<f32> = abs(q);
  let d_dod: f32 = max(
    abs(dot(aq, face_n)),
    max(abs(dot(aq, face_n.yzx)), abs(dot(aq, face_n.zxy)))
  ) - 0.88;
  let d: f32 = d_dod / max(s, 1e-6);
  let trap: vec3<f32> = vec3<f32>(
    clamp(sqrt(min_r2), 0.0, 2.0),
    clamp(min_ax, 0.0, 1.5),
    clamp(log2(max(s, 1.0)) * 0.08, 0.0, 1.0)
  );
  return DEHit(d, trap);
`,
},
21:{
boundR: 2.10,
stepScale: 0.72,
body: `
  let paramA: f32 = params.camPos.w;
  var q: vec3<f32> = p;
  let k: f32 = clamp(paramA, 0.28, 0.48);
  let sc: f32 = 1.0 / k;
  let sc1: f32 = sc - 1.0;
  let kz: f32 = 1.0 - 2.0 * k;
  let ky: f32 = 1.0 - 2.0 * k * k;
  var s: f32 = 1.0;
  var min_r2: f32 = 1e9;
  var min_ax: f32 = 1e9;
  var hole_d: f32 = -1.0;
  for (var i: i32 = 0; i < 6; i = i + 1) {
    q = abs(q);
    if (q.x < q.y) { let t: f32 = q.x; q.x = q.y; q.y = t; }
    if (q.x < q.z) { let t: f32 = q.x; q.x = q.z; q.z = t; }
    if (q.y < q.z) { let t: f32 = q.y; q.y = q.z; q.z = t; }
    min_r2 = min(min_r2, dot(q, q));
    min_ax = min(min_ax, abs(q.z));
    if (q.z < kz && q.y < ky) {
      let out3: vec3<f32> = max(q - vec3<f32>(1.0), vec3<f32>(0.0));
      let d_in: f32 = min(kz - q.z, ky - q.y);
      hole_d = length(vec2<f32>(length(out3), d_in)) / s;
      break;
    }
    q = q * sc - vec3<f32>(sc1);
    if (q.z < -1.0) {
      q.z = q.z + 2.0;
    }
    s = s * sc;
  }
  var d_res: f32 = hole_d;
  if (hole_d < 0.0) {
    let bq: vec3<f32> = abs(q) - vec3<f32>(1.0);
    d_res = (length(max(bq, vec3<f32>(0.0))) + min(max(bq.x, max(bq.y, bq.z)), 0.0)) / s;
  }
  let trap: vec3<f32> = vec3<f32>(
    clamp(sqrt(min_r2), 0.0, 2.0),
    clamp(min_ax * 1.6, 0.0, 1.5),
    clamp(log2(max(s, 1.0)) * 0.12, 0.0, 1.0)
  );
  return DEHit(d_res, trap);
`,
},
22:{
boundR: 2.65,
stepScale: 0.52,
body: `
  let paramA: f32 = params.camPos.w;
  let p_s: vec3<f32> = p + vec3<f32>(0.0, -0.05, 0.0);
  var q: vec3<f32> = p_s;
  var dr: f32 = 1.0;
  let scale: f32 = paramA;
  var min_r2: f32 = 1e9;
  var min_ax: f32 = 1e9;
  let c_off: vec3<f32> = vec3<f32>(0.75, 0.42, 0.75);
  for (var i: i32 = 0; i < 11; i = i + 1) {
    let qxz: vec2<f32> = clamp(q.xz, vec2<f32>(-1.0), vec2<f32>(1.0)) * 2.0 - q.xz;
    q.x = qxz.x;
    q.z = qxz.y;
    q.y = abs(q.y) - 0.18;
    let r2: f32 = dot(q, q);
    min_r2 = min(min_r2, r2);
    min_ax = min(min_ax, min(abs(q.x), abs(q.z)));
    let k: f32 = clamp(1.0 / max(r2, 1e-5), 1.0, 4.0);
    q = q * k;
    dr = dr * k;
    q = q * scale - c_off * (scale - 1.0);
    dr = dr * scale + 1.0;
    if (dot(q, q) > 1e5) { break; }
  }
  let bq: vec3<f32> = abs(q) - vec3<f32>(1.15, 0.38, 1.15);
  let d_surf: f32 = (length(max(bq, vec3<f32>(0.0))) + min(max(bq.x, max(bq.y, bq.z)), 0.0)) / max(dr, 1e-6);
  let crop: vec3<f32> = abs(p_s) - vec3<f32>(1.65, 0.72, 1.65);
  let d_crop: f32 = length(max(crop, vec3<f32>(0.0))) + min(max(crop.x, max(crop.y, crop.z)), 0.0);
  let trap: vec3<f32> = vec3<f32>(
    clamp(sqrt(min_r2), 0.0, 2.0),
    clamp(min_ax * 1.4, 0.0, 1.5),
    clamp(log2(max(dr, 1.0)) * 0.07, 0.0, 1.0)
  );
  return DEHit(max(d_surf, d_crop), trap);
`,
},
23:{
boundR: 2.20,
stepScale: 0.62,
body: `
  let paramA: f32 = params.camPos.w;
  var q: vec3<f32> = p;
  var dr: f32 = 1.0;
  let sc: f32 = paramA;
  let sc1: f32 = sc - 1.0;
  var min_r2: f32 = 1e9;
  var min_ax: f32 = 1e9;
  for (var i: i32 = 0; i < 9; i = i + 1) {
    q = abs(q);
    if (q.x < q.y) { let t: f32 = q.x; q.x = q.y; q.y = t; }
    if (q.x < q.z) { let t: f32 = q.x; q.x = q.z; q.z = t; }
    if (q.y < q.z) { let t: f32 = q.y; q.y = q.z; q.z = t; }
    q = q * sc - vec3<f32>(sc1);
    if (q.z < -0.5 * sc1) { q.z = q.z + sc1; }
    dr = dr * sc;
    let r2: f32 = dot(q, q);
    min_r2 = min(min_r2, r2);
    min_ax = min(min_ax, abs(q.z));
    if (r2 < 0.5) {
      q = q * 2.0;
      dr = dr * 2.0;
    } else if (r2 < 1.0) {
      let k: f32 = 1.0 / max(r2, 1e-6);
      q = q * k;
      dr = dr * k;
    }
  }
  let bq: vec3<f32> = abs(q) - vec3<f32>(1.0);
  let d_box: f32 = (length(max(bq, vec3<f32>(0.0))) + min(max(bq.x, max(bq.y, bq.z)), 0.0)) / max(dr, 1e-6);
  let trap: vec3<f32> = vec3<f32>(
    clamp(sqrt(min_r2), 0.0, 2.0),
    clamp(min_ax, 0.0, 1.5),
    clamp(log2(max(dr, 1.0)) * 0.06, 0.0, 1.0)
  );
  return DEHit(d_box, trap);
`,
},
24:{
boundR: 2.50,
stepScale: 0.50,
body: `
  let paramA: f32 = params.camPos.w;
  var q: vec3<f32> = p * 0.85;
  var dr: f32 = 0.85;
  let c: vec3<f32> = vec3<f32>(paramA, 0.94, 1.18);
  var min_r2: f32 = 1e9;
  var min_ax: f32 = 1e9;
  for (var i: i32 = 0; i < 11; i = i + 1) {
    q = abs(q);
    let r2: f32 = dot(q, q);
    min_r2 = min(min_r2, r2);
    min_ax = min(min_ax, min(abs(q.x), min(abs(q.y), abs(q.z))));
    let k: f32 = 1.0 / clamp(r2, 0.14, 1.0);
    q = q * k - c;
    dr = dr * k;
  }
  let d_beam: f32 = min(length(q.xy), min(length(q.yz), length(q.xz))) - 0.095;
  let d_kali: f32 = d_beam / max(dr, 1e-6);
  let d_bound: f32 = length(p) - 1.95;
  let trap: vec3<f32> = vec3<f32>(
    clamp(sqrt(min_r2), 0.0, 2.0),
    clamp(min_ax * 1.6, 0.0, 1.5),
    clamp(log2(max(dr, 1.0)) * 0.07, 0.0, 1.0)
  );
  return DEHit(max(d_kali, d_bound), trap);
`,
},
25:{
boundR: 2.00,
stepScale: 0.72,
body: `
  let paramA: f32 = params.camPos.w;
  let p_s: vec3<f32> = p + vec3<f32>(0.0, 0.72, 0.0);
  let c: vec3<f32> = vec3<f32>(-p_s.y, p_s.x, p_s.z);
  var z: vec3<f32> = c;
  let c_off: vec3<f32> = vec3<f32>(0.0, (paramA - 1.0) * 0.35, (paramA - 1.0) * 0.18);
  var dr: f32 = 1.0;
  var r: f32 = 0.0;
  var min_r: f32 = 1e9;
  var min_ax: f32 = 1e9;
  var iter_n: f32 = 0.0;
  for (var i: i32 = 0; i < 10; i = i + 1) {
    r = length(z);
    if (r > 4.0) { break; }
    min_r = min(min_r, r);
    min_ax = min(min_ax, min(abs(z.y), abs(z.z)));
    iter_n = f32(i + 1) / 10.0;
    dr = 2.0 * r * dr + 1.0;
    let t: f32 = z.y * z.y + z.z * z.z;
    var inv: f32 = 0.0;
    if (t > 1e-12) { inv = inverseSqrt(t); }
    let nx: f32 = z.x * z.x - t;
    let ny: f32 = 2.0 * z.x * (z.y * z.y - z.z * z.z) * inv;
    let nz: f32 = 4.0 * z.x * z.y * z.z * inv;
    z = vec3<f32>(nx, ny, nz) + c + c_off;
  }
  r = length(z);
  let trap: vec3<f32> = vec3<f32>(clamp(min_r, 0.0, 2.0), clamp(min_ax, 0.0, 1.5), iter_n);
  return DEHit(0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6), trap);
`,
},
26:{
boundR: 2.10,
stepScale: 0.65,
body: `
  let paramA: f32 = params.camPos.w;
  let p_s: vec3<f32> = p + vec3<f32>(-0.35, -0.20, -0.20);
  var z: vec3<f32> = p_s;
  var dr: f32 = 1.0;
  var r: f32 = 0.0;
  let power: f32 = paramA;
  var min_r: f32 = 1e9;
  var min_pl: f32 = 1e9;
  var iter_n: f32 = 0.0;
  for (var i: i32 = 0; i < 11; i = i + 1) {
    r = length(z);
    if (r > 3.5) { break; }
    min_r = min(min_r, r);
    min_pl = min(min_pl, min(abs(z.x), min(abs(z.y), abs(z.z))));
    iter_n = f32(i + 1) / 11.0;
    let az: vec3<f32> = abs(z);
    if (abs(power - 2.0) < 0.05) {
      dr = 2.0 * r * dr + 1.0;
      let nx: f32 = az.x * az.x - az.y * az.y - az.z * az.z;
      let ny: f32 = 2.0 * az.x * az.y;
      let nz: f32 = 2.0 * az.x * az.z;
      z = vec3<f32>(nx, ny, nz) + p_s;
    } else {
      var theta: f32 = acos(clamp(az.z / max(r, 1e-9), -1.0, 1.0));
      var phi: f32 = atan2(az.y, az.x);
      let rp_m1: f32 = pow(max(r, 1e-9), power - 1.0);
      dr = rp_m1 * power * dr + 1.0;
      let zr: f32 = rp_m1 * r;
      theta = theta * power;
      phi = phi * power;
      let st: f32 = sin(theta);
      z = zr * vec3<f32>(st * cos(phi), st * sin(phi), cos(theta)) + p_s;
    }
  }
  r = length(z);
  let trap: vec3<f32> = vec3<f32>(clamp(min_r, 0.0, 2.0), clamp(min_pl, 0.0, 1.5), iter_n);
  return DEHit(0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6), trap);
`,
},
27:{
boundR: 2.00,
stepScale: 0.72,
body: `
  let paramA: f32 = params.camPos.w;
  var z: vec3<f32> = p;
  var dr: f32 = 1.0;
  var r: f32 = 0.0;
  let power: f32 = paramA;
  var min_r: f32 = 1e9;
  var min_pl: f32 = 1e9;
  var iter_n: f32 = 0.0;
  for (var i: i32 = 0; i < 11; i = i + 1) {
    r = length(z);
    if (r > 3.0) { break; }
    min_r = min(min_r, r);
    min_pl = min(min_pl, min(abs(z.x), min(abs(z.y), abs(z.z))));
    iter_n = f32(i + 1) / 11.0;
    var theta: f32 = acos(clamp(z.z / max(r, 1e-9), -1.0, 1.0));
    var phi: f32 = -atan2(z.y, z.x);
    let rp_m1: f32 = pow(max(r, 1e-9), power - 1.0);
    dr = rp_m1 * power * dr + 1.0;
    let zr: f32 = rp_m1 * r;
    theta = theta * power;
    phi = phi * power;
    let st: f32 = sin(theta);
    z = zr * vec3<f32>(st * cos(phi), st * sin(phi), -cos(theta)) + p;
  }
  r = length(z);
  let trap: vec3<f32> = vec3<f32>(clamp(min_r, 0.0, 2.0), clamp(min_pl, 0.0, 1.5), iter_n);
  return DEHit(0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6), trap);
`,
},
28:{
boundR: 1.90,
stepScale: 0.78,
body: `
  let paramA: f32 = params.camPos.w;
  let p_s: vec3<f32> = p + vec3<f32>(-0.55, 0.0, 0.0);
  var z: vec3<f32> = p_s;
  let c: vec3<f32> = mix(p_s, vec3<f32>(-0.72, 0.24, 0.18), paramA);
  var dr: f32 = 1.0;
  var r: f32 = 0.0;
  var min_r: f32 = 1e9;
  var min_ax: f32 = 1e9;
  var iter_n: f32 = 0.0;
  for (var i: i32 = 0; i < 10; i = i + 1) {
    r = length(z);
    if (r > 3.5) { break; }
    min_r = min(min_r, r);
    min_ax = min(min_ax, min(abs(z.y), abs(z.z)));
    iter_n = f32(i + 1) / 10.0;
    dr = 2.0 * r * dr + (1.0 - paramA);
    let nx: f32 = z.x * z.x - z.y * z.y - z.z * z.z;
    let ny: f32 = z.y * (2.0 * z.x - z.z);
    let nz: f32 = z.z * (2.0 * z.x + z.y);
    z = vec3<f32>(nx, ny, nz) + c;
  }
  r = length(z);
  let trap: vec3<f32> = vec3<f32>(clamp(min_r, 0.0, 2.0), clamp(min_ax, 0.0, 1.5), iter_n);
  return DEHit(0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6), trap);
`,
},
29:{
boundR: 2.10,
stepScale: 0.64,
body: `
  let paramA: f32 = params.camPos.w;
  let c4: vec4<f32> = vec4<f32>(
    abs(p.x + p.y + p.z),
    abs(-p.x - p.y + p.z),
    abs(-p.x + p.y - p.z),
    abs(p.x - p.y - p.z)
  ) - vec4<f32>(paramA);
  var z4: vec4<f32> = c4;
  var dr: f32 = 1.0;
  var r: f32 = 0.0;
  var min_r: f32 = 1e9;
  var min_w: f32 = 1e9;
  var iter_n: f32 = 0.0;
  for (var i: i32 = 0; i < 11; i = i + 1) {
    r = length(z4);
    if (r > 6.0) { break; }
    min_r = min(min_r, r);
    min_w = min(min_w, min(abs(z4.x - z4.w), abs(z4.y + z4.z)));
    iter_n = f32(i + 1) / 11.0;
    dr = 2.0 * r * dr + 1.0;
    z4 = vec4<f32>(
      z4.x * z4.x - z4.y * z4.y - z4.z * z4.z + z4.w * z4.w,
      2.0 * (z4.x * z4.y - z4.z * z4.w),
      2.0 * (z4.x * z4.z - z4.y * z4.w),
      2.0 * (z4.x * z4.w + z4.y * z4.z)
    ) + c4;
  }
  r = length(z4);
  let trap: vec3<f32> = vec3<f32>(clamp(min_r, 0.0, 2.0), clamp(min_w, 0.0, 1.5), iter_n);
  return DEHit(0.45 * log(max(r, 1e-6)) * r / max(dr, 1e-6), trap);
`,
},
30:{
boundR: 1.85,
stepScale: 0.68,
body: `
  let paramA: f32 = params.camPos.w;
  var z: vec3<f32> = p;
  var dr: f32 = 1.0;
  var r: f32 = 0.0;
  let c1: f32 = cos(paramA);
  let s1: f32 = sin(paramA);
  var min_r: f32 = 1e9;
  var min_ax: f32 = 1e9;
  var iter_n: f32 = 0.0;
  for (var i: i32 = 0; i < 8; i = i + 1) {
    z = abs(z);
    if (z.x < z.y) { let t: f32 = z.x; z.x = z.y; z.y = t; }
    if (z.x < z.z) { let t: f32 = z.x; z.x = z.z; z.z = t; }
    if (z.y < z.z) { let t: f32 = z.y; z.y = z.z; z.z = t; }
    let nx: f32 = c1 * z.x - s1 * z.y;
    let ny: f32 = s1 * z.x + c1 * z.y;
    z.x = nx;
    z.y = ny;
    r = length(z);
    if (r > 3.0) { break; }
    min_r = min(min_r, r);
    min_ax = min(min_ax, abs(z.z));
    iter_n = f32(i + 1) / 8.0;
    var theta: f32 = acos(clamp(z.z / max(r, 1e-9), -1.0, 1.0));
    var phi: f32 = atan2(z.y, z.x);
    let r3: f32 = r * r * r;
    dr = 4.0 * r3 * dr + 1.0;
    let zr: f32 = r3 * r;
    theta = theta * 4.0;
    phi = phi * 4.0;
    let st: f32 = sin(theta);
    z = zr * vec3<f32>(st * cos(phi), st * sin(phi), cos(theta)) + p;
  }
  r = length(z);
  let trap: vec3<f32> = vec3<f32>(clamp(min_r, 0.0, 2.0), clamp(min_ax, 0.0, 1.5), iter_n);
  return DEHit(0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6), trap);
`,
},
31:{
boundR: 2.00,
stepScale: 0.58,
body: `
  let paramA: f32 = params.camPos.w;
  var z: vec4<f32> = vec4<f32>(p, 0.0);
  let c: vec4<f32> = vec4<f32>(-0.44, 0.56, paramA, 0.16);
  var dr: f32 = 1.0;
  var r2: f32 = 0.0;
  var min_r2: f32 = 1e9;
  var min_w: f32 = 1e9;
  var iter_n: f32 = 0.0;
  for (var i: i32 = 0; i < 12; i = i + 1) {
    r2 = dot(z, z);
    if (r2 > 16.0) { break; }
    min_r2 = min(min_r2, r2);
    min_w = min(min_w, abs(z.w));
    iter_n = f32(i + 1) / 12.0;
    dr = 2.0 * sqrt(max(r2, 1e-12)) * dr;
    z = vec4<f32>(
      z.x * z.x - z.y * z.y - z.z * z.z + z.w * z.w,
      2.0 * (z.x * z.y - z.z * z.w),
      2.0 * (z.x * z.z - z.y * z.w),
      2.0 * (z.x * z.w + z.y * z.z)
    ) + c;
  }
  let r: f32 = sqrt(max(dot(z, z), 1e-12));
  let trap: vec3<f32> = vec3<f32>(clamp(sqrt(min_r2), 0.0, 2.0), clamp(min_w, 0.0, 1.5), iter_n);
  return DEHit(0.5 * r * log(max(r, 1e-6)) / max(dr, 1e-6), trap);
`,
},
32:{
boundR: 1.90,
stepScale: 0.45,
body: `
  let paramA: f32 = params.camPos.w;
  var q: vec3<f32> = p + vec3<f32>(0.0, 0.05, 0.0);
  var s: f32 = 1.0;
  var d_best: f32 = 1e9;
  var min_r: f32 = 1e9;
  var min_ax: f32 = 1e9;
  var best_lvl: f32 = 0.0;
  for (var i: i32 = 0; i < 7; i = i + 1) {
    let r_xz: f32 = length(q.xz);
    let cone_d: vec2<f32> = vec2<f32>(r_xz * 0.894427 + (q.y - 1.05) * 0.447214, -q.y - 0.85);
    let d_cone: f32 = max(cone_d.x, cone_d.y) + 0.02;
    let d_scaled: f32 = d_cone / s;
    if (d_scaled < d_best) {
      d_best = d_scaled;
      best_lvl = f32(i) / 6.0;
    }
    min_r = min(min_r, length(q));
    min_ax = min(min_ax, r_xz);
    let h: f32 = clamp(1.05 - q.y, 0.14, 1.80);
    let k_step: f32 = 1.32;
    let tier: f32 = clamp(floor(log(h / 0.16) / log(k_step) + 0.5), 0.0, 8.0);
    let h_k: f32 = 0.16 * pow(k_step, tier);
    let y_k: f32 = 1.05 - h_k;
    let r_k: f32 = 0.46 * h_k;
    let sectors: f32 = 9.0;
    let twist: f32 = tier * (0.5 + paramA) * (6.2831853 / sectors);
    let ang: f32 = atan2(q.z, q.x) - twist;
    let sect: f32 = floor(ang * (sectors / 6.2831853) + 0.5);
    let bud_a: f32 = sect * (6.2831853 / sectors) + twist;
    let ca: f32 = cos(bud_a);
    let sa: f32 = sin(bud_a);
    let bud_pos: vec3<f32> = vec3<f32>(r_k * ca, y_k, r_k * sa);
    let d_local: vec3<f32> = q - bud_pos;
    let radial: f32 = d_local.x * ca + d_local.z * sa;
    let tang: f32 = -d_local.x * sa + d_local.z * ca;
    let up_y: f32 = d_local.y;
    let ct: f32 = 0.56;
    let st: f32 = 0.8285;
    let rotated: vec3<f32> = vec3<f32>(
      radial * ct - up_y * st,
      radial * st + up_y * ct,
      tang
    );
    let bud_scale: f32 = 0.25 * h_k;
    q = rotated / bud_scale;
    q.y = q.y - 0.10;
    s = s / bud_scale;
  }
  let trap: vec3<f32> = vec3<f32>(clamp(min_r * 0.8, 0.0, 2.0), clamp(min_ax, 0.0, 1.5), best_lvl);
  return DEHit(d_best, trap);
`,
},
33:{
boundR: 2.20,
stepScale: 0.50,
body: `
  let paramA: f32 = params.camPos.w;
  var z: vec4<f32> = vec4<f32>(1.0, 0.0, 0.0, 0.0);
  let c: vec4<f32> = vec4<f32>(p * 0.65, 0.0);
  let R: f32 = paramA;
  var dz1: vec2<f32> = vec2<f32>(0.0, 0.0);
  var dz2: vec2<f32> = vec2<f32>(0.0, 0.0);
  var min_r: f32 = 1e9;
  var min_dlt: f32 = 1e9;
  var iter_n: f32 = 0.0;
  for (var i: i32 = 0; i < 14; i = i + 1) {
    let r2: f32 = dot(z, z);
    if (r2 > 25.0) { break; }
    min_r = min(min_r, sqrt(r2));
    iter_n = f32(i + 1) / 14.0;
    let u1: vec2<f32> = vec2<f32>(z.x + z.w, z.y - z.z);
    let u2: vec2<f32> = vec2<f32>(z.x - z.w, z.y + z.z);
    let c1: vec2<f32> = vec2<f32>(c.x + c.w, c.y - c.z);
    let c2: vec2<f32> = vec2<f32>(c.x - c.w, c.y + c.z);
    let u1_2: vec2<f32> = vec2<f32>(u1.x * u1.x - u1.y * u1.y, 2.0 * u1.x * u1.y);
    let u2_2: vec2<f32> = vec2<f32>(u2.x * u2.x - u2.y * u2.y, 2.0 * u2.x * u2.y);
    let inv_u1_2: vec2<f32> = vec2<f32>(u1_2.x, -u1_2.y) / max(dot(u1_2, u1_2), 1e-6);
    let inv_u2_2: vec2<f32> = vec2<f32>(u2_2.x, -u2_2.y) / max(dot(u2_2, u2_2), 1e-6);
    let u1_3: vec2<f32> = vec2<f32>(u1_2.x * u1.x - u1_2.y * u1.y, u1_2.x * u1.y + u1_2.y * u1.x);
    let u2_3: vec2<f32> = vec2<f32>(u2_2.x * u2.x - u2_2.y * u2.y, u2_2.x * u2.y + u2_2.y * u2.x);
    let inv_u1_3: vec2<f32> = vec2<f32>(u1_3.x, -u1_3.y) / max(dot(u1_3, u1_3), 1e-6);
    let inv_u2_3: vec2<f32> = vec2<f32>(u2_3.x, -u2_3.y) / max(dot(u2_3, u2_3), 1e-6);
    let fp1: vec2<f32> = vec2<f32>(1.0, 0.0) - (R / 3.0) * (vec2<f32>(1.0, 0.0) + 2.0 * inv_u1_3);
    let fp2: vec2<f32> = vec2<f32>(1.0, 0.0) - (R / 3.0) * (vec2<f32>(1.0, 0.0) + 2.0 * inv_u2_3);
    dz1 = vec2<f32>(fp1.x * dz1.x - fp1.y * dz1.y, fp1.x * dz1.y + fp1.y * dz1.x) + vec2<f32>(0.65, 0.0);
    dz2 = vec2<f32>(fp2.x * dz2.x - fp2.y * dz2.y, fp2.x * dz2.y + fp2.y * dz2.x) + vec2<f32>(0.65, 0.0);
    let nu1: vec2<f32> = u1 - (R / 3.0) * (u1 - inv_u1_2) + c1;
    let nu2: vec2<f32> = u2 - (R / 3.0) * (u2 - inv_u2_2) + c2;
    let zn: vec4<f32> = 0.5 * vec4<f32>(nu1.x + nu2.x, nu1.y + nu2.y, nu2.y - nu1.y, nu1.x - nu2.x);
    min_dlt = min(min_dlt, length(zn - z));
    z = zn;
  }
  let r: f32 = length(z);
  let dr: f32 = max(max(length(dz1), length(dz2)), 1.0);
  let trap: vec3<f32> = vec3<f32>(clamp(min_r, 0.0, 2.0), clamp(min_dlt * 1.4, 0.0, 1.5), iter_n);
  return DEHit((r - 1.28) / dr, trap);
`,
},
};
export function getExtra3DWGSL(ft){
return EXTRA_3D_WGSL[ft | 0] || null;
}
