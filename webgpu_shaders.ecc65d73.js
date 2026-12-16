'use strict';
const SHARED_DF_WGSL = `
struct df {
  hi: f32,
  lo: f32,
};

struct df3 {
  x: df,
  y: df,
  z: df,
};

fn df_make(hi: f32, lo: f32) -> df { return df(hi, lo); }
fn df_make1(hi: f32) -> df { return df(hi, 0.0); }

fn df_quick_two_sum(a: f32, b: f32) -> df {
  let s: f32 = a + b;
  let e: f32 = b - (s - a);
  return df(s, e);
}

fn df_two_sum(a: f32, b: f32) -> df {
  let s: f32 = a + b;
  let bb: f32 = s - a;
  let e: f32 = (a - (s - bb)) + (b - bb);
  return df(s, e);
}

fn df_two_prod(a: f32, b: f32) -> df {
  let p: f32 = a * b;
  let SPLIT: f32 = 4097.0;
  let ca: f32 = SPLIT * a;
  let a_hi: f32 = ca - (ca - a);
  let a_lo: f32 = a - a_hi;
  let cb: f32 = SPLIT * b;
  let b_hi: f32 = cb - (cb - b);
  let b_lo: f32 = b - b_hi;
  let e: f32 = ((a_hi * b_hi - p) + a_hi * b_lo + a_lo * b_hi) + a_lo * b_lo;
  return df(p, e);
}

fn df_add(a: df, b: df) -> df {
  var s: df = df_two_sum(a.hi, b.hi);
  s.lo = s.lo + a.lo + b.lo;
  return df_quick_two_sum(s.hi, s.lo);
}

fn df_sub(a: df, b: df) -> df {
  return df_add(a, df(-b.hi, -b.lo));
}

fn df_neg(a: df) -> df { return df(-a.hi, -a.lo); }

fn df_abs(a: df) -> df {
  if (a.hi < 0.0 || (a.hi == 0.0 && a.lo < 0.0)) {
    return df_neg(a);
  }
  return a;
}

fn df_mul(a: df, b: df) -> df {
  var p: df = df_two_prod(a.hi, b.hi);
  p.lo = p.lo + a.hi * b.lo + a.lo * b.hi;
  return df_quick_two_sum(p.hi, p.lo);
}

fn df_mul_f(a: df, b: f32) -> df {
  var p: df = df_two_prod(a.hi, b);
  p.lo = p.lo + a.lo * b;
  return df_quick_two_sum(p.hi, p.lo);
}

fn df_sqr(a: df) -> df {
  var p: df = df_two_prod(a.hi, a.hi);
  p.lo = p.lo + 2.0 * a.hi * a.lo;
  return df_quick_two_sum(p.hi, p.lo);
}

fn df_div(a: df, b: df) -> df {
  let q1: f32 = a.hi / b.hi;
  let r: df = df_sub(a, df_mul_f(b, q1));
  let q2: f32 = r.hi / b.hi;
  return df_quick_two_sum(q1, q2);
}

fn df_sqrt(a: df) -> df {
  if (a.hi <= 0.0) { return df(0.0, 0.0); }
  let xn: f32 = sqrt(a.hi);
  let sq: df = df_two_prod(xn, xn);
  let diff: df = df_sub(a, sq);
  let corr: f32 = diff.hi / (2.0 * xn);
  return df_quick_two_sum(xn, corr);
}

fn df_lt(a: df, b: df) -> bool {
  return (a.hi < b.hi) || (a.hi == b.hi && a.lo < b.lo);
}

fn df_clamp(v: df, lo_v: f32, hi_v: f32) -> df {
  if (v.hi < lo_v) { return df(lo_v, 0.0); }
  if (v.hi > hi_v) { return df(hi_v, 0.0); }
  return v;
}

fn df_to_f(a: df) -> f32 { return a.hi + a.lo; }
`;
const SHARED_PALETTE_WGSL = `
struct LCH {
  L: f32,
  C: f32,
  H: f32,
};

fn is_finite(x: f32) -> bool {
  let u: u32 = bitcast<u32>(x);
  return (u & 0x7F800000u) != 0x7F800000u;
}

fn r2_jitter(sample_index: i32) -> vec2<f32> {
  if (sample_index <= 0) { return vec2<f32>(0.0, 0.0); }
  let s: f32 = f32(sample_index);
  return vec2<f32>(
    fract(0.5 + s * 0.7548776662) - 0.5,
    fract(0.5 + s * 0.5698402910) - 0.5
  );
}

fn oklchToLinearP3(L: f32, C: f32, h_rad: f32) -> vec3<f32> {
  let a: f32 = C * cos(h_rad);
  let b: f32 = C * sin(h_rad);

  let l_: f32 = L + 0.3963377774 * a + 0.2158037573 * b;
  let m_: f32 = L - 0.1055613458 * a - 0.0638541728 * b;
  let s_: f32 = L - 0.0894841775 * a - 1.2914855480 * b;

  let l: f32 = l_ * l_ * l_;
  let m: f32 = m_ * m_ * m_;
  let s: f32 = s_ * s_ * s_;

  let lin_srgb: vec3<f32> = vec3<f32>(
     4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );

  let lin_p3: vec3<f32> = vec3<f32>(
    0.8224621 * lin_srgb.r + 0.1775380 * lin_srgb.g,
    0.0331941 * lin_srgb.r + 0.9668058 * lin_srgb.g,
    0.0170827 * lin_srgb.r + 0.0723974 * lin_srgb.g + 0.9105199 * lin_srgb.b
  );

  return max(lin_p3, vec3<f32>(0.0));
}

fn eval_palette_lch(phase: f32, palette_id: i32) -> LCH {
  let pal: i32 = palette_id & 7;
  var L: f32 = 0.60;
  var C: f32 = 0.015;
  var H: f32 = 4.25;
  if (pal == 0) {
    L = 0.56 + 0.28 * sin(phase * 0.90 - 0.5);
    C = 0.14 + 0.06 * cos(phase * 0.50 + 0.9);
    H = 4.35 + 1.45 * sin(phase * 0.55);
  } else if (pal == 1) {
    L = 0.50 + 0.34 * (0.5 + 0.5 * sin(phase * 1.05 - 1.0));
    C = 0.15 * (0.60 + 0.40 * cos(phase * 0.70));
    H = 0.75 + 0.85 * sin(phase * 0.40);
  } else if (pal == 2) {
    L = 0.58 + 0.26 * cos(phase * 0.85);
    C = 0.16;
    H = 3.15 + 1.15 * sin(phase * 0.65);
  } else if (pal == 3) {
    L = 0.54 + 0.30 * sin(phase * 0.95);
    C = 0.19;
    H = 5.10 + phase * 1.15;
  } else if (pal == 4) {
    L = 0.62 + 0.24 * sin(phase * 0.85 + 0.4);
    C = 0.14 + 0.05 * sin(phase * 0.55);
    H = 5.75 + 1.15 * cos(phase * 0.48);
  } else if (pal == 5) {
    L = 0.56 + 0.26 * cos(phase * 0.90 - 0.4);
    C = 0.13 + 0.05 * sin(phase * 0.65);
    H = 2.45 + 1.25 * sin(phase * 0.50);
  } else if (pal == 6) {
    L = 0.52 + 0.36 * sin(phase * 1.05);
    C = 0.065 + 0.045 * cos(phase * 0.60);
    H = 4.30 + 0.45 * sin(phase * 0.35);
  } else {
    L = 0.60 + 0.30 * sin(phase * 0.80);
    C = 0.015;
    H = 4.25;
  }
  return LCH(L, C, H);
}
`;
export function build2DComputeWGSL(fractalType, useScaled){
const ft = fractalType | 0;
const scaled = Boolean(useScaled);
const isJac =(ft === 2 || ft === 3 || ft === 4 || ft === 5);
const imSign =(ft === 2 || ft === 5) ? -1.0 : 1.0;
let evalBody = '';
if(ft === 7){
evalBody = `
  let pxs: df = df_make(params.pxDF.x, params.pxDF.y);
  let cre: df = df_add(df_make(params.centerDF.x, params.centerDF.y), df_mul_f(pxs, dx_px));
  let cim: df = df_add(df_make(params.centerDF.z, params.centerDF.w), df_mul_f(pxs, dy_px));
  let res: PixelResult = eval_nova_df2(cre, cim, params.param.x, params.param.y, params.maxIter);
`;
} else if(scaled){
evalBody = `
  let px_fe: FloatExp = fe_norm(params.pxSizeM, params.pxSizeE);
  let vo_re: FloatExp = fe_norm(params.viewOffsetM.x, params.viewOffsetE.x);
  let vo_im: FloatExp = fe_norm(params.viewOffsetM.y, params.viewOffsetE.y);
  let dc_fe: FloatExp2 = FloatExp2(
    fe_add(vo_re, fe_mul(fe_norm(dx_px, 0), px_fe)),
    fe_add(vo_im, fe_mul(fe_norm(dy_px, 0), px_fe))
  );
  let dc_sc: ScaledF2 = fe2_to_scaled(dc_fe);
  let res: PixelResult = run_scaled_pixel(dc_sc.m, dc_sc.e);
`;
} else{
evalBody = `
  let res: PixelResult = run_fp32_pixel(dx_px, dy_px);
`;
}
return `
const FRACTAL_TYPE: i32 = ${ft};
const USE_SCALED: i32 = ${scaled ? 1 : 0};
const IS_JAC_2D: bool = ${isJac ? 'true' : 'false'};
const IM_SIGN_2D: f32 = ${imSign.toFixed(1)};

const FLAG_RELIEF_2D: i32 = 1;
const FLAG_DISABLE_DE: i32 = 32;

struct Params2D {
  res_fullRes: vec4<f32>,
  tile_log2_pxF: vec4<f32>,
  viewOffF_viewOffM: vec4<f32>,
  refCF_param: vec4<f32>,
  centerDF: vec4<f32>,
  pxDF_pxM_pad: vec4<f32>,
  viewOffE_pxE_maxIter: vec4<i32>,
  samp_pal_flags_refLen: vec4<i32>,
  critOff_critLen_blaType_blaLevels: vec4<i32>,
};

@group(0) @binding(0) var<uniform> params: Params2D;
@group(0) @binding(1) var prevAccumTex: texture_2d<f32>;
@group(0) @binding(2) var outAccumTex: texture_storage_2d<rgba16float, write>;
@group(0) @binding(3) var<storage, read> orbitBuf: array<vec2<f32>>;
@group(0) @binding(4) var<storage, read> blaBuf: array<u32>;
@group(0) @binding(5) var<storage, read> blaLevels: array<vec2<u32>>;

${SHARED_DF_WGSL}
${SHARED_PALETTE_WGSL}

struct FloatExp {
  m: f32,
  e: i32,
};

struct FloatExp2 {
  re: FloatExp,
  im: FloatExp,
};

struct ScaledF2 {
  m: vec2<f32>,
  e: i32,
};

struct ScaledF4 {
  m: vec4<f32>,
  e: i32,
};

struct PixelResult {
  escaped: bool,
  iter: i32,
  smooth_nu: f32,
  dist_px: f32,
  normal_u: vec2<f32>,
};

fn fetch_orbit(idx: i32) -> vec2<f32> {
  let safe_idx: u32 = u32(max(idx, 0));
  return orbitBuf[safe_idx];
}

fn cmul(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
  return vec2<f32>(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

fn cdiv_unit(z: vec2<f32>, w: vec2<f32>) -> vec2<f32> {
  let w2: f32 = dot(w, w);
  if (w2 <= 1e-30) { return vec2<f32>(0.0, 0.0); }
  let u: vec2<f32> = vec2<f32>(z.x * w.x + z.y * w.y, z.y * w.x - z.x * w.y);
  let ulen: f32 = length(u);
  if (ulen > 1e-12) { return u / ulen; }
  return vec2<f32>(0.0, 0.0);
}

fn pow2_i(k: i32) -> f32 {
  if (k < -126) { return 0.0; }
  if (k > 127) { return 3.4028234e38; }
  return bitcast<f32>(u32(127 + k) << 23u);
}

fn pow2_neg(k: i32) -> f32 {
  if (k < -126) { return 0.0; }
  return bitcast<f32>(u32(127 + k) << 23u);
}

fn f32_exp_ceil(x: f32) -> i32 {
  let eb: u32 = (bitcast<u32>(x) >> 23u) & 0xFFu;
  if (eb == 0u) { return -1000000000; }
  return i32(eb) - 126;
}

fn fe_norm(m: f32, e: i32) -> FloatExp {
  let u: u32 = bitcast<u32>(m);
  let exp_bits: u32 = (u >> 23u) & 0xFFu;
  if (exp_bits == 0u || exp_bits == 0xFFu) {
    return FloatExp(0.0, 0);
  }
  let de: i32 = i32(exp_bits) - 126;
  let nm: f32 = bitcast<f32>((u & 0x807FFFFFu) | 0x3F000000u);
  return FloatExp(nm, e + de);
}

fn fe_add(a: FloatExp, b: FloatExp) -> FloatExp {
  if (a.m == 0.0) { return b; }
  if (b.m == 0.0) { return a; }
  let diff: i32 = a.e - b.e;
  if (diff >= 0) {
    if (diff > 26) { return a; }
    return fe_norm(a.m + b.m * pow2_neg(-diff), a.e);
  } else {
    if (diff < -26) { return b; }
    return fe_norm(b.m + a.m * pow2_neg(diff), b.e);
  }
}

fn fe_mul(a: FloatExp, b: FloatExp) -> FloatExp {
  return fe_norm(a.m * b.m, a.e + b.e);
}

fn fe2_to_scaled(v: FloatExp2) -> ScaledF2 {
  let rz: bool = (v.re.m == 0.0);
  let iz: bool = (v.im.m == 0.0);
  if (rz && iz) {
    return ScaledF2(vec2<f32>(0.0), 0);
  }
  var e: i32 = 0;
  if (rz) {
    e = v.im.e;
  } else if (iz) {
    e = v.re.e;
  } else {
    e = max(v.re.e, v.im.e);
  }
  let dr: i32 = v.re.e - e;
  let di: i32 = v.im.e - e;
  var rx: f32 = 0.0;
  var iy: f32 = 0.0;
  if (!rz && dr >= -30) { rx = v.re.m * pow2_neg(dr); }
  if (!iz && di >= -30) { iy = v.im.m * pow2_neg(di); }
  return ScaledF2(vec2<f32>(rx, iy), e);
}

fn rescale_f2(v_in: vec2<f32>, e_in: i32) -> ScaledF2 {
  let m: f32 = max(abs(v_in.x), abs(v_in.y));
  let eb: u32 = (bitcast<u32>(m) >> 23u) & 0xFFu;
  if (eb == 0u || eb == 0xFFu) {
    return ScaledF2(vec2<f32>(0.0), 0);
  }
  let de: i32 = clamp(i32(eb) - 127, -125, 125);
  return ScaledF2(v_in * bitcast<f32>(u32(127 - de) << 23u), e_in + de);
}

fn rescale_f2_floor(v_in: vec2<f32>, e_in: i32, min_e: i32) -> ScaledF2 {
  let m: f32 = max(abs(v_in.x), abs(v_in.y));
  let eb: u32 = (bitcast<u32>(m) >> 23u) & 0xFFu;
  if (eb == 0u || eb == 0xFFu) {
    return ScaledF2(vec2<f32>(0.0), min_e);
  }
  var de: i32 = clamp(i32(eb) - 127, -125, 125);
  var ne: i32 = e_in + de;
  if (ne < min_e) {
    de = min_e - e_in;
    if (de > 125) {
      return ScaledF2(vec2<f32>(0.0), min_e);
    }
    ne = min_e;
  }
  return ScaledF2(v_in * bitcast<f32>(u32(127 - de) << 23u), ne);
}

fn rescale_f4_floor(v_in: vec4<f32>, e_in: i32, min_e: i32) -> ScaledF4 {
  let a: vec4<f32> = abs(v_in);
  let m: f32 = max(max(a.x, a.y), max(a.z, a.w));
  let eb: u32 = (bitcast<u32>(m) >> 23u) & 0xFFu;
  if (eb == 0u || eb == 0xFFu) {
    return ScaledF4(vec4<f32>(0.0), min_e);
  }
  var de: i32 = clamp(i32(eb) - 127, -125, 125);
  var ne: i32 = e_in + de;
  if (ne < min_e) {
    de = min_e - e_in;
    if (de > 125) {
      return ScaledF4(vec4<f32>(0.0), min_e);
    }
    ne = min_e;
  }
  return ScaledF4(v_in * bitcast<f32>(u32(127 - de) << 23u), ne);
}

fn scaled_add_f2(a_m: vec2<f32>, a_e: i32, b_m: vec2<f32>, b_e: i32) -> ScaledF2 {
  if (a_m.x == 0.0 && a_m.y == 0.0) { return ScaledF2(b_m, b_e); }
  if (b_m.x == 0.0 && b_m.y == 0.0) { return ScaledF2(a_m, a_e); }
  let diff: i32 = b_e - a_e;
  if (diff <= 0) {
    if (diff >= -36) { return ScaledF2(a_m + b_m * pow2_neg(diff), a_e); }
    return ScaledF2(a_m, a_e);
  } else {
    if (diff <= 36) { return ScaledF2(a_m * pow2_neg(-diff) + b_m, b_e); }
    return ScaledF2(b_m, b_e);
  }
}

fn scaled_add_f4(a_m: vec4<f32>, a_e: i32, b_m: vec4<f32>, b_e: i32) -> ScaledF4 {
  if (a_m.x == 0.0 && a_m.y == 0.0 && a_m.z == 0.0 && a_m.w == 0.0) { return ScaledF4(b_m, b_e); }
  if (b_m.x == 0.0 && b_m.y == 0.0 && b_m.z == 0.0 && b_m.w == 0.0) { return ScaledF4(a_m, a_e); }
  let diff: i32 = b_e - a_e;
  if (diff <= 0) {
    if (diff >= -36) { return ScaledF4(a_m + b_m * pow2_neg(diff), a_e); }
    return ScaledF4(a_m, a_e);
  } else {
    if (diff <= 36) { return ScaledF4(a_m * pow2_neg(-diff) + b_m, b_e); }
    return ScaledF4(b_m, b_e);
  }
}

fn f32_diffabs(X: f32, x: f32) -> f32 {
  let s: f32 = X + x;
  if (X >= 0.0) {
    if (s >= 0.0) { return x; }
    return -(2.0 * X + x);
  } else {
    if (s <= 0.0) { return -x; }
    return 2.0 * X + x;
  }
}

fn scaled_diffabs(X: f32, dm: f32, de: i32) -> f32 {
  if (X == 0.0) { return abs(dm); }
  let ex: i32 = i32((bitcast<u32>(abs(X)) >> 23u) & 0xFFu) - 127;
  if (ex > de + 26) {
    if (X >= 0.0) { return dm; }
    return -dm;
  }
  let shift: i32 = -de;
  if (shift >= -126 && shift <= 126) {
    return f32_diffabs(X * pow2_i(shift), dm);
  }
  return abs(dm);
}

fn mandelbrot_cardioid_or_bulb(cx: f32, cy: f32, deep_margin: bool) -> bool {
  let xp1: f32 = cx + 1.0;
  let cy2: f32 = cy * cy;
  let xm: f32 = cx - 0.25;
  let q: f32 = xm * xm + cy2;
  if (deep_margin) {
    return (xp1 * xp1 + cy2 < 0.0620) || (q * (q + xm) + 1e-4 < 0.25 * cy2);
  }
  return (xp1 * xp1 + cy2 < 0.06249) || (q * (q + xm) < 0.24999 * cy2);
}

fn shade_pixel(res: PixelResult) -> vec3<f32> {
  if (!res.escaped) {
    return vec3<f32>(0.0, 0.0, 0.0);
  }
  let palette_id: i32 = params.samp_pal_flags_refLen.y;
  let flags: i32 = params.samp_pal_flags_refLen.z;
  let log_nu: f32 = log(max(1.0, res.smooth_nu + 1.0));
  let phase: f32 = log_nu * 2.15;

  var lch: LCH;
  if (FRACTAL_TYPE == 7) {
    lch = eval_palette_lch(phase * 0.95 + 0.55 * cos(res.dist_px), palette_id);
    lch.H = lch.H + res.dist_px;
    let wave: f32 = 0.82 + 0.18 * cos(res.smooth_nu * 0.85);
    lch.L = lch.L * wave;
  } else {
    lch = eval_palette_lch(phase, palette_id);
  }

  if (FRACTAL_TYPE != 7 && (flags & FLAG_DISABLE_DE) == 0 && is_finite(res.dist_px)) {
    let d: f32 = max(0.0, res.dist_px);
    let boundary_aa: f32 = smoothstep(0.0, 1.35, pow(d, 0.42));
    let filament: f32 = mix(1.0, boundary_aa, 0.85);
    lch.L = lch.L * (0.05 + 0.95 * filament);
    lch.C = lch.C * (0.28 + 0.72 * filament);
  }

  var base_rgb: vec3<f32> = oklchToLinearP3(clamp(lch.L, 0.02, 0.96), max(lch.C, 0.0), lch.H);

  if ((flags & FLAG_RELIEF_2D) != 0 && (flags & FLAG_DISABLE_DE) == 0) {
    let ulen: f32 = length(res.normal_u);
    if (ulen > 0.05) {
      let N: vec3<f32> = normalize(vec3<f32>(res.normal_u.x, res.normal_u.y, 1.45));
      let Ldir: vec3<f32> = normalize(vec3<f32>(0.55, 0.62, 0.56));
      let V: vec3<f32> = vec3<f32>(0.0, 0.0, 1.0);
      let Hvec: vec3<f32> = normalize(Ldir + V);
      let ndl: f32 = max(dot(N, Ldir), 0.0);
      let spec: f32 = pow(max(dot(N, Hvec), 0.0), 26.0) * 0.42;
      let diff: f32 = 0.48 + 0.88 * ndl;
      base_rgb = base_rgb * diff + vec3<f32>(1.15, 1.12, 1.08) * spec;
    }
  }

  return base_rgb;
}

fn eval_nova_df2(cre: df, cim: df, ar: f32, ai: f32, max_iter: i32) -> PixelResult {
  var out: PixelResult = PixelResult(false, max_iter, 0.0, 0.0, vec2<f32>(0.0));
  var zr: df = df_make(1.0, 0.0);
  var zi: df = df_make(0.0, 0.0);
  var dz: vec2<f32> = vec2<f32>(0.0, 0.0);
  var prev_s2: f32 = 1.0;

  for (var i: i32 = 0; i < max_iter; i = i + 1) {
    let zr2: df = df_sqr(zr);
    let zi2: df = df_sqr(zi);
    let z2r: df = df_sub(zr2, zi2);
    let z2i: df = df_mul_f(df_mul(zr, zi), 2.0);

    let z3r: df = df_sub(df_mul(z2r, zr), df_mul(z2i, zi));
    let z3i: df = df_add(df_mul(z2r, zi), df_mul(z2i, zr));

    let numr: df = df_sub(z3r, df_make1(1.0));
    let numi: df = z3i;

    let denr: df = df_mul_f(z2r, 3.0);
    let deni: df = df_mul_f(z2i, 3.0);
    let den2: df = df_add(df_sqr(denr), df_sqr(deni));
    if (den2.hi < 1e-24) { break; }

    let q1r: df = df_div(df_add(df_mul(numr, denr), df_mul(numi, deni)), den2);
    let q1i: df = df_div(df_sub(df_mul(numi, denr), df_mul(numr, deni)), den2);

    let sr: df = df_sub(df_sub(df_mul_f(q1r, ar), df_mul_f(q1i, ai)), cre);
    let si: df = df_sub(df_add(df_mul_f(q1i, ar), df_mul_f(q1r, ai)), cim);

    let z3f: vec2<f32> = vec2<f32>(z3r.hi, z3i.hi);
    let z3_2: f32 = max(dot(z3f, z3f), 1e-12);
    let inv_z3: vec2<f32> = vec2<f32>(z3f.x, -z3f.y) / z3_2;
    let af: vec2<f32> = vec2<f32>(ar, ai);
    let fprime: vec2<f32> = vec2<f32>(1.0, 0.0) - (1.0 / 3.0) * af - (2.0 / 3.0) * cmul(af, inv_z3);
    dz = cmul(fprime, dz) + vec2<f32>(1.0, 0.0);

    zr = df_sub(zr, sr);
    zi = df_sub(zi, si);

    let srf: f32 = df_to_f(sr);
    let sif: f32 = df_to_f(si);
    let s2: f32 = srf * srf + sif * sif;
    if (s2 < 1e-8) {
      out.escaped = true;
      out.iter = i + 1;
      let r0: f32 = sqrt(max(prev_s2, 1e-24));
      let r1: f32 = sqrt(max(s2, 1e-24));
      let lr0: f32 = log(r0);
      let lr1: f32 = log(r1);
      let ltol: f32 = log(1e-4);
      let frac: f32 = clamp((ltol - lr0) / min(lr1 - lr0, -1e-6), 0.0, 1.0);
      out.smooth_nu = f32(i) + frac;
      out.dist_px = atan2(zi.hi, zr.hi);
      out.normal_u = cdiv_unit(vec2<f32>(srf, sif), dz);
      return out;
    }
    prev_s2 = s2;
  }
  return out;
}

fn run_fp32_pixel(dx_px: f32, dy_px: f32) -> PixelResult {
  let max_iter: i32 = params.viewOffE_pxE_maxIter.w;
  var out: PixelResult = PixelResult(false, max_iter, 0.0, 0.0, vec2<f32>(0.0));

  let px_size: f32 = params.tile_log2_pxF.w;
  let log2_px: f32 = params.tile_log2_pxF.z;
  let dc: vec2<f32> = vec2<f32>(
    dx_px * px_size + params.viewOffF_viewOffM.x,
    dy_px * px_size + params.viewOffF_viewOffM.y
  );

  if (FRACTAL_TYPE == 0) {
    let cx: f32 = params.refCF_param.x + dc.x;
    let cy: f32 = params.refCF_param.y + dc.y;
    if (mandelbrot_cardioid_or_bulb(cx, cy, log2_px <= -16.0)) {
      return out;
    }
  }

  let is_julia_like: bool = (FRACTAL_TYPE == 1 || FRACTAL_TYPE == 6);
  let allow_rebase: bool = (FRACTAL_TYPE != 6);

  var delta: vec2<f32> = vec2<f32>(0.0, 0.0);
  var dc_step: vec2<f32> = dc;
  var w: vec2<f32> = vec2<f32>(0.0, 0.0);
  if (is_julia_like) {
    delta = dc;
    dc_step = vec2<f32>(0.0, 0.0);
    w = vec2<f32>(px_size, 0.0);
  }
  var delta_prev: vec2<f32> = vec2<f32>(0.0, 0.0);
  var w_prev: vec2<f32> = vec2<f32>(0.0, 0.0);
  var jw: vec4<f32> = vec4<f32>(0.0);

  var ref_i: i32 = 0;
  var cur_base: i32 = 0;
  var cur_len: i32 = params.samp_pal_flags_refLen.w;
  let crit_offset: i32 = params.critOff_critLen_blaType_blaLevels.x;
  let crit_len: i32 = params.critOff_critLen_blaType_blaLevels.y;
  var iter: i32 = 0;
  let esc_r2: f32 = 65536.0;
  let phx_c: f32 = params.refCF_param.z;
  let phx_p: f32 = params.refCF_param.w;
  var phoenix_direct: bool = false;
  var phx_z_prev: vec2<f32> = vec2<f32>(0.0);

  var d2: f32 = dot(delta, delta);
  var Z: vec2<f32> = fetch_orbit(0);
  var saved_z: vec2<f32> = vec2<f32>(1e9, 1e9);
  var brent_pow: i32 = 4;
  var brent_lam: i32 = 4;

  while (iter < max_iter) {
    var z: vec2<f32> = Z + delta;
    if (phoenix_direct) { z = delta; }

    if (FRACTAL_TYPE == 2) {
      let sx: f32 = select(1.0, -1.0, z.x < 0.0);
      let sy: f32 = select(1.0, -1.0, z.y < 0.0);
      let ax: f32 = abs(z.x);
      let ay: f32 = abs(z.y);
      jw = vec4<f32>(
        2.0 * (z.x * jw.x - z.y * jw.z) + px_size,
        2.0 * (z.x * jw.y - z.y * jw.w),
        2.0 * (sx * ay * jw.x + sy * ax * jw.z),
        2.0 * (sx * ay * jw.y + sy * ax * jw.w) + px_size
      );
      let dax: f32 = f32_diffabs(Z.x, delta.x);
      let day: f32 = f32_diffabs(Z.y, delta.y);
      delta = vec2<f32>(
        (2.0 * Z.x + delta.x) * delta.x - (2.0 * Z.y + delta.y) * delta.y + dc_step.x,
        2.0 * (abs(Z.x) * day + abs(Z.y) * dax + dax * day) + dc_step.y
      );
    } else if (FRACTAL_TYPE == 3) {
      jw = vec4<f32>(
         2.0 * (z.x * jw.x - z.y * jw.z) + px_size,
         2.0 * (z.x * jw.y - z.y * jw.w),
        -2.0 * (z.y * jw.x + z.x * jw.z),
        -2.0 * (z.y * jw.y + z.x * jw.w) + px_size
      );
      delta = vec2<f32>(
        (2.0 * Z.x + delta.x) * delta.x - (2.0 * Z.y + delta.y) * delta.y + dc_step.x,
        -2.0 * (Z.x * delta.y + Z.y * delta.x + delta.x * delta.y) + dc_step.y
      );
    } else if (FRACTAL_TYPE == 4) {
      let sd: f32 = select(1.0, -1.0, z.x * z.x - z.y * z.y < 0.0);
      jw = vec4<f32>(
        2.0 * sd * (z.x * jw.x - z.y * jw.z) + px_size,
        2.0 * sd * (z.x * jw.y - z.y * jw.w),
        2.0 * (z.y * jw.x + z.x * jw.z),
        2.0 * (z.y * jw.y + z.x * jw.w) + px_size
      );
      let D: f32 = Z.x * Z.x - Z.y * Z.y;
      let d: f32 = (2.0 * Z.x + delta.x) * delta.x - (2.0 * Z.y + delta.y) * delta.y;
      delta = vec2<f32>(
        f32_diffabs(D, d) + dc_step.x,
        2.0 * (Z.x * delta.y + Z.y * delta.x + delta.x * delta.y) + dc_step.y
      );
    } else if (FRACTAL_TYPE == 5) {
      let sx: f32 = select(1.0, -1.0, z.x < 0.0);
      let sy: f32 = select(1.0, -1.0, z.y < 0.0);
      let ax: f32 = abs(z.x);
      let ay: f32 = abs(z.y);
      let sd: f32 = select(1.0, -1.0, z.x * z.x - z.y * z.y < 0.0);
      jw = vec4<f32>(
        2.0 * sd * (z.x * jw.x - z.y * jw.z) + px_size,
        2.0 * sd * (z.x * jw.y - z.y * jw.w),
        2.0 * (sx * ay * jw.x + sy * ax * jw.z),
        2.0 * (sx * ay * jw.y + sy * ax * jw.w) + px_size
      );
      let D: f32 = Z.x * Z.x - Z.y * Z.y;
      let d: f32 = (2.0 * Z.x + delta.x) * delta.x - (2.0 * Z.y + delta.y) * delta.y;
      let dax: f32 = f32_diffabs(Z.x, delta.x);
      let day: f32 = f32_diffabs(Z.y, delta.y);
      delta = vec2<f32>(
        f32_diffabs(D, d) + dc_step.x,
        2.0 * (abs(Z.x) * day + abs(Z.y) * dax + dax * day) + dc_step.y
      );
    } else if (FRACTAL_TYPE == 6) {
      let nw: vec2<f32> = 2.0 * cmul(z, w) + phx_p * w_prev;
      w_prev = w;
      w = nw;
      if (phoenix_direct) {
        let nz: vec2<f32> = vec2<f32>(
          z.x * z.x - z.y * z.y + phx_c + phx_p * phx_z_prev.x,
          2.0 * z.x * z.y + phx_p * phx_z_prev.y
        );
        phx_z_prev = z;
        delta = nz;
      } else {
        let term: vec2<f32> = 2.0 * Z + delta;
        let nd: vec2<f32> = vec2<f32>(
          term.x * delta.x - term.y * delta.y + phx_p * delta_prev.x,
          term.x * delta.y + term.y * delta.x + phx_p * delta_prev.y
        );
        delta_prev = delta;
        delta = nd;
      }
    } else {
      var nwx: f32 = 2.0 * (z.x * w.x - z.y * w.y);
      let nwy: f32 = 2.0 * (z.x * w.y + z.y * w.x);
      if (FRACTAL_TYPE == 0) {
        nwx = nwx + px_size;
      }
      w = vec2<f32>(nwx, nwy);
      let term: vec2<f32> = 2.0 * Z + delta;
      delta = vec2<f32>(
        term.x * delta.x - term.y * delta.y + dc_step.x,
        term.x * delta.y + term.y * delta.x + dc_step.y
      );
    }

    iter = iter + 1;
    var zn: vec2<f32>;
    if (FRACTAL_TYPE == 6) {
      if (!phoenix_direct) {
        ref_i = ref_i + 1;
        Z = fetch_orbit(cur_base + ref_i);
        zn = Z + delta;
        if (ref_i >= cur_len) {
          phx_z_prev = fetch_orbit(cur_base + ref_i - 1) + delta_prev;
          delta = zn;
          phoenix_direct = true;
        }
      } else {
        zn = delta;
      }
    } else {
      ref_i = ref_i + 1;
      Z = fetch_orbit(cur_base + ref_i);
      zn = Z + delta;
    }

    let zn2: f32 = dot(zn, zn);
    if (zn2 > esc_r2 || !is_finite(zn2)) {
      out.escaped = true;
      out.iter = iter;
      let zn2_s: f32 = select(esc_r2 * 2.0, zn2, is_finite(zn2));
      let log2_abs_z: f32 = 0.5 * log2(zn2_s);
      out.smooth_nu = f32(iter) + 1.0 - log2(max(1e-20, log2_abs_z));
      let ln_abs_z: f32 = log2_abs_z * 0.69314718;
      if (IS_JAC_2D) {
        let g: vec2<f32> = vec2<f32>(zn.x * jw.x + zn.y * jw.z, zn.x * jw.y + zn.y * jw.w);
        let g_len: f32 = length(g);
        if (g_len > 0.0) { out.dist_px = zn2_s * ln_abs_z / g_len; }
        if (g_len > 1e-12) { out.normal_u = g / g_len; }
      } else {
        let w_len: f32 = length(w);
        if (w_len > 0.0) { out.dist_px = sqrt(zn2_s) * ln_abs_z / w_len; }
        out.normal_u = cdiv_unit(zn, w);
      }
      return out;
    }

    d2 = dot(delta, delta);
    if (allow_rebase && (zn2 < d2 || ref_i >= cur_len)) {
      delta = zn;
      d2 = zn2;
      ref_i = 0;
      cur_base = crit_offset;
      cur_len = crit_len;
      Z = fetch_orbit(cur_base);
    } else if (!allow_rebase && FRACTAL_TYPE != 6 && ref_i >= cur_len) {
      return out;
    }

    if ((iter & 3) == 0 && iter >= 24 && (d2 > 1e-8 || log2_px > -22.0) && FRACTAL_TYPE != 6) {
      let diff_z: vec2<f32> = abs(zn - saved_z);
      if (diff_z.x <= 2e-6 && diff_z.y <= 2e-6) {
        return out;
      }
      if (brent_lam >= brent_pow) {
        saved_z = zn;
        brent_pow = min(brent_pow << 1u, 256);
        brent_lam = 0;
      }
      brent_lam = brent_lam + 1;
    }
  }
  return out;
}

fn run_scaled_pixel(dc_m: vec2<f32>, dc_e: i32) -> PixelResult {
  let max_iter: i32 = params.viewOffE_pxE_maxIter.w;
  let log2_px: f32 = params.tile_log2_pxF.z;
  let ref_len: i32 = params.samp_pal_flags_refLen.w;
  let crit_offset: i32 = params.critOff_critLen_blaType_blaLevels.x;
  let crit_len: i32 = params.critOff_critLen_blaType_blaLevels.y;
  let bla_type: i32 = params.critOff_critLen_blaType_blaLevels.z;
  let bla_num_levels: i32 = params.critOff_critLen_blaType_blaLevels.w;

  var out: PixelResult = PixelResult(false, max_iter, 0.0, 0.0, vec2<f32>(0.0));

  if (FRACTAL_TYPE == 0) {
    if (mandelbrot_cardioid_or_bulb(params.refCF_param.x, params.refCF_param.y, true)) {
      return out;
    }
  }

  let is_julia_like: bool = (FRACTAL_TYPE == 1 || FRACTAL_TYPE == 6);
  let allow_rebase: bool = (FRACTAL_TYPE != 6);

  var delta_m: vec2<f32> = vec2<f32>(0.0);
  if (is_julia_like) { delta_m = dc_m; }
  var delta_e: i32 = dc_e;
  var s_e: f32 = pow2_i(delta_e);
  var dc_s: vec2<f32> = dc_m;
  if (is_julia_like) { dc_s = vec2<f32>(0.0); }

  var dprev_m: vec2<f32> = vec2<f32>(0.0);
  var dprev_e: i32 = dc_e;

  var w: vec2<f32> = vec2<f32>(0.0);
  if (is_julia_like) { w = vec2<f32>(1.0, 0.0); }
  var ew: i32 = 0;
  var add1_w: f32 = 1.0;
  var wprev: vec2<f32> = vec2<f32>(0.0);
  var ewprev: i32 = 0;

  var jm: vec4<f32> = vec4<f32>(0.0);
  var ej: i32 = 0;
  var add1_j: f32 = 1.0;

  var ref_i: i32 = 0;
  var cur_base: i32 = 0;
  var cur_len: i32 = ref_len;
  var iter: i32 = 0;
  let esc_r2: f32 = 65536.0;
  let phx_c: f32 = params.refCF_param.z;
  let phx_p: f32 = params.refCF_param.w;
  var Z: vec2<f32> = fetch_orbit(0);
  var phoenix_direct: bool = false;
  var phx_z_prev: vec2<f32> = vec2<f32>(0.0);

  while (iter < max_iter) {
    if (FRACTAL_TYPE == 6) {
      var z: vec2<f32> = delta_m * s_e + Z;
      if (phoenix_direct) { z = delta_m; }

      let w_added: ScaledF2 = scaled_add_f2(2.0 * cmul(z, w), ew, phx_p * wprev, ewprev);
      let w_res: ScaledF2 = rescale_f2(w_added.m, w_added.e);
      wprev = w;
      ewprev = ew;
      w = w_res.m;
      ew = w_res.e;

      if (phoenix_direct) {
        let nz: vec2<f32> = vec2<f32>(
          z.x * z.x - z.y * z.y + phx_c + phx_p * phx_z_prev.x,
          2.0 * z.x * z.y + phx_p * phx_z_prev.y
        );
        phx_z_prev = z;
        delta_m = nz;
        delta_e = 0;
        s_e = 1.0;
      } else {
        let old_dm: vec2<f32> = delta_m;
        let old_de: i32 = delta_e;
        let term: vec2<f32> = 2.0 * Z + delta_m * s_e;
        let qm: vec2<f32> = cmul(term, delta_m);
        let d_added: ScaledF2 = scaled_add_f2(qm, delta_e, phx_p * dprev_m, dprev_e);
        let d_res: ScaledF2 = rescale_f2(d_added.m, d_added.e);
        delta_m = d_res.m;
        delta_e = d_res.e;
        s_e = pow2_i(delta_e);
        dprev_m = old_dm;
        dprev_e = old_de;
      }

      iter = iter + 1;
      var zn: vec2<f32>;
      if (!phoenix_direct) {
        ref_i = ref_i + 1;
        Z = fetch_orbit(cur_base + ref_i);
        zn = delta_m * s_e + Z;
        if (ref_i >= cur_len) {
          phx_z_prev = dprev_m * pow2_i(dprev_e) + fetch_orbit(cur_base + ref_i - 1);
          delta_m = zn;
          delta_e = 0;
          s_e = 1.0;
          phoenix_direct = true;
        }
      } else {
        zn = delta_m;
      }

      let zn2: f32 = dot(zn, zn);
      if (zn2 > esc_r2 || !is_finite(zn2)) {
        out.escaped = true;
        out.iter = iter;
        let zn2_s: f32 = select(esc_r2 * 2.0, zn2, is_finite(zn2));
        let log2_abs_z: f32 = 0.5 * log2(zn2_s);
        out.smooth_nu = f32(iter) + 1.0 - log2(max(1e-20, log2_abs_z));
        let ln_abs_z: f32 = log2_abs_z * 0.69314718;
        let wl: f32 = length(w);
        var ld: f32 = -120.0;
        if (wl > 0.0) { ld = log2(sqrt(zn2_s) * ln_abs_z / wl) - (f32(ew) + log2_px); }
        if (ld > 120.0) { out.dist_px = 1e30; }
        else if (ld < -120.0) { out.dist_px = 0.0; }
        else { out.dist_px = exp2(ld); }
        out.normal_u = cdiv_unit(zn, w);
        return out;
      }
      continue;
    }

    // Universal BLA segment-tree traversal (O(1) skip over deep orbits)
    var bla_jumped: bool = false;
    if (bla_type > 0 && cur_base == 0 && ref_i < cur_len && bla_num_levels > 0) {
      let dn2: f32 = dot(delta_m, delta_m);
      var delta_norm_e: i32 = -1000000000;
      if (dn2 > 0.0) {
        delta_norm_e = f32_exp_ceil(dn2) + 2 * delta_e;
      }
      let ctz: u32 = countTrailingZeros(u32(ref_i));
      var lvl: i32 = min(i32(ctz), bla_num_levels - 1);
      while (lvl >= 0) {
        let lvl_meta: vec2<u32> = blaLevels[u32(lvl)];
        let node_idx: u32 = u32(ref_i) >> u32(lvl);
        if (node_idx < lvl_meta.y) {
          if (bla_type == 1) {
            let bw: u32 = (lvl_meta.x + node_idx) * 8u;
            let r_sq_e: i32 = bitcast<i32>(blaBuf[bw + 6u]);
            let step: i32 = bitcast<i32>(blaBuf[bw + 7u]);
            if (step > 0 && iter + step <= max_iter && ref_i + step <= cur_len && delta_norm_e <= r_sq_e) {
              let a_m: vec2<f32> = vec2<f32>(bitcast<f32>(blaBuf[bw + 0u]), bitcast<f32>(blaBuf[bw + 1u]));
              let a_e: i32 = bitcast<i32>(blaBuf[bw + 2u]);
              let b_m: vec2<f32> = vec2<f32>(bitcast<f32>(blaBuf[bw + 3u]), bitcast<f32>(blaBuf[bw + 4u]));
              let b_e: i32 = bitcast<i32>(blaBuf[bw + 5u]);

              let t1_m: vec2<f32> = cmul(a_m, delta_m);
              let t1_e: i32 = a_e + delta_e;
              if (FRACTAL_TYPE == 1) {
                let dr: ScaledF2 = rescale_f2(t1_m, t1_e);
                delta_m = dr.m;
                delta_e = dr.e;
                s_e = pow2_i(delta_e);
                let wr: ScaledF2 = rescale_f2(cmul(a_m, w), a_e + ew);
                w = wr.m;
                ew = wr.e;
              } else {
                let t2_m: vec2<f32> = cmul(b_m, dc_m);
                let t2_e: i32 = b_e + dc_e;
                let da: ScaledF2 = scaled_add_f2(t1_m, t1_e, t2_m, t2_e);
                let dr: ScaledF2 = rescale_f2_floor(da.m, da.e, dc_e);
                delta_m = dr.m;
                delta_e = dr.e;
                s_e = pow2_i(delta_e);
                dc_s = dc_m * pow2_neg(dc_e - delta_e);

                let wa: ScaledF2 = scaled_add_f2(cmul(a_m, w), a_e + ew, b_m, b_e);
                let wr: ScaledF2 = rescale_f2_floor(wa.m, wa.e, 0);
                w = wr.m;
                ew = wr.e;
                add1_w = pow2_neg(-ew);
              }
              ref_i = ref_i + step;
              iter = iter + step;
              Z = fetch_orbit(cur_base + ref_i);
              bla_jumped = true;
              break;
            }
          } else if (bla_type == 2) {
            let bw: u32 = (lvl_meta.x + node_idx) * 12u;
            let r_sq_e: i32 = bitcast<i32>(blaBuf[bw + 10u]);
            let step: i32 = bitcast<i32>(blaBuf[bw + 11u]);
            if (step > 0 && iter + step <= max_iter && ref_i + step <= cur_len && delta_norm_e <= r_sq_e) {
              let a00: f32 = bitcast<f32>(blaBuf[bw + 0u]);
              let a01: f32 = bitcast<f32>(blaBuf[bw + 1u]);
              let a10: f32 = bitcast<f32>(blaBuf[bw + 2u]);
              let a11: f32 = bitcast<f32>(blaBuf[bw + 3u]);
              let a_e: i32 = bitcast<i32>(blaBuf[bw + 4u]);
              let b00: f32 = bitcast<f32>(blaBuf[bw + 5u]);
              let b01: f32 = bitcast<f32>(blaBuf[bw + 6u]);
              let b10: f32 = bitcast<f32>(blaBuf[bw + 7u]);
              let b11: f32 = bitcast<f32>(blaBuf[bw + 8u]);
              let b_e: i32 = bitcast<i32>(blaBuf[bw + 9u]);

              let t1_m: vec2<f32> = vec2<f32>(
                a00 * delta_m.x + a01 * delta_m.y,
                a10 * delta_m.x + a11 * delta_m.y
              );
              let t2_m: vec2<f32> = vec2<f32>(
                b00 * dc_m.x + b01 * dc_m.y,
                b10 * dc_m.x + b11 * dc_m.y
              );
              let da: ScaledF2 = scaled_add_f2(t1_m, a_e + delta_e, t2_m, b_e + dc_e);
              let dr: ScaledF2 = rescale_f2_floor(da.m, da.e, dc_e);
              delta_m = dr.m;
              delta_e = dr.e;
              s_e = pow2_i(delta_e);
              dc_s = dc_m * pow2_neg(dc_e - delta_e);

              let nj: vec4<f32> = vec4<f32>(
                a00 * jm.x + a01 * jm.z,
                a00 * jm.y + a01 * jm.w,
                a10 * jm.x + a11 * jm.z,
                a10 * jm.y + a11 * jm.w
              );
              let ja: ScaledF4 = scaled_add_f4(nj, a_e + ej, vec4<f32>(b00, b01, b10, b11), b_e);
              let jr: ScaledF4 = rescale_f4_floor(ja.m, ja.e, 0);
              jm = jr.m;
              ej = jr.e;
              add1_j = pow2_neg(-ej);

              ref_i = ref_i + step;
              iter = iter + step;
              Z = fetch_orbit(cur_base + ref_i);
              bla_jumped = true;
              break;
            }
          }
        }
        lvl = lvl - 1;
      }
    }

    if (!bla_jumped) {
      if (Z.x == 0.0 && Z.y == 0.0) {
        if (IS_JAC_2D) {
          var nj: vec4<f32>;
          var sq: vec2<f32>;
          if (FRACTAL_TYPE == 2) {
            let sx: f32 = select(1.0, -1.0, delta_m.x < 0.0);
            let sy: f32 = select(1.0, -1.0, delta_m.y < 0.0);
            let ax: f32 = abs(delta_m.x);
            let ay: f32 = abs(delta_m.y);
            nj = vec4<f32>(
              2.0 * (delta_m.x * jm.x - delta_m.y * jm.z),
              2.0 * (delta_m.x * jm.y - delta_m.y * jm.w),
              2.0 * (sx * ay * jm.x + sy * ax * jm.z),
              2.0 * (sx * ay * jm.y + sy * ax * jm.w)
            );
            sq = vec2<f32>(delta_m.x * delta_m.x - delta_m.y * delta_m.y, 2.0 * abs(delta_m.x * delta_m.y));
          } else if (FRACTAL_TYPE == 3) {
            nj = vec4<f32>(
               2.0 * (delta_m.x * jm.x - delta_m.y * jm.z),
               2.0 * (delta_m.x * jm.y - delta_m.y * jm.w),
              -2.0 * (delta_m.y * jm.x + delta_m.x * jm.z),
              -2.0 * (delta_m.y * jm.y + delta_m.x * jm.w)
            );
            sq = vec2<f32>(delta_m.x * delta_m.x - delta_m.y * delta_m.y, -2.0 * delta_m.x * delta_m.y);
          } else if (FRACTAL_TYPE == 4) {
            let d0: f32 = delta_m.x * delta_m.x - delta_m.y * delta_m.y;
            let sd: f32 = select(1.0, -1.0, d0 < 0.0);
            nj = vec4<f32>(
              2.0 * sd * (delta_m.x * jm.x - delta_m.y * jm.z),
              2.0 * sd * (delta_m.x * jm.y - delta_m.y * jm.w),
              2.0 * (delta_m.y * jm.x + delta_m.x * jm.z),
              2.0 * (delta_m.y * jm.y + delta_m.x * jm.w)
            );
            sq = vec2<f32>(abs(d0), 2.0 * delta_m.x * delta_m.y);
          } else {
            let d0: f32 = delta_m.x * delta_m.x - delta_m.y * delta_m.y;
            let sd: f32 = select(1.0, -1.0, d0 < 0.0);
            let sx: f32 = select(1.0, -1.0, delta_m.x < 0.0);
            let sy: f32 = select(1.0, -1.0, delta_m.y < 0.0);
            let ax: f32 = abs(delta_m.x);
            let ay: f32 = abs(delta_m.y);
            nj = vec4<f32>(
              2.0 * sd * (delta_m.x * jm.x - delta_m.y * jm.z),
              2.0 * sd * (delta_m.x * jm.y - delta_m.y * jm.w),
              2.0 * (sx * ay * jm.x + sy * ax * jm.z),
              2.0 * (sx * ay * jm.y + sy * ax * jm.w)
            );
            sq = vec2<f32>(abs(d0), 2.0 * abs(delta_m.x * delta_m.y));
          }
          let ja: ScaledF4 = scaled_add_f4(nj, delta_e + ej, vec4<f32>(1.0, 0.0, 0.0, 1.0), 0);
          let jr: ScaledF4 = rescale_f4_floor(ja.m, ja.e, 0);
          jm = jr.m;
          ej = jr.e;
          add1_j = pow2_neg(-ej);

          var sq_e: i32 = 2 * delta_e;
          if (sq.x == 0.0 && sq.y == 0.0) { sq_e = dc_e; }
          let da: ScaledF2 = scaled_add_f2(sq, sq_e, dc_m, dc_e);
          let dr: ScaledF2 = rescale_f2_floor(da.m, da.e, dc_e);
          delta_m = dr.m;
          delta_e = dr.e;
          s_e = pow2_i(delta_e);
          dc_s = dc_m * pow2_neg(dc_e - delta_e);
        } else {
          let nw: vec2<f32> = 2.0 * cmul(delta_m, w);
          let new_ew: i32 = delta_e + ew;
          if (FRACTAL_TYPE == 0) {
            let wa: ScaledF2 = scaled_add_f2(nw, new_ew, vec2<f32>(1.0, 0.0), 0);
            let wr: ScaledF2 = rescale_f2_floor(wa.m, wa.e, 0);
            w = wr.m;
            ew = wr.e;
            add1_w = pow2_neg(-ew);
          } else {
            let wr: ScaledF2 = rescale_f2(nw, new_ew);
            w = wr.m;
            ew = wr.e;
          }
          let sq: vec2<f32> = cmul(delta_m, delta_m);
          var sq_e: i32 = 2 * delta_e;
          if (sq.x == 0.0 && sq.y == 0.0) { sq_e = dc_e; }
          if (FRACTAL_TYPE == 1) {
            let dr: ScaledF2 = rescale_f2(sq, sq_e);
            delta_m = dr.m;
            delta_e = dr.e;
            s_e = pow2_i(delta_e);
          } else {
            let da: ScaledF2 = scaled_add_f2(sq, sq_e, dc_m, dc_e);
            let dr: ScaledF2 = rescale_f2_floor(da.m, da.e, dc_e);
            delta_m = dr.m;
            delta_e = dr.e;
            s_e = pow2_i(delta_e);
            dc_s = dc_m * pow2_neg(dc_e - delta_e);
          }
        }
      } else {
        let z: vec2<f32> = delta_m * s_e + Z;

        if (IS_JAC_2D) {
          if (FRACTAL_TYPE == 2) {
            let sx: f32 = select(1.0, -1.0, z.x < 0.0);
            let sy: f32 = select(1.0, -1.0, z.y < 0.0);
            let ax: f32 = abs(z.x);
            let ay: f32 = abs(z.y);
            jm = vec4<f32>(
              2.0 * (z.x * jm.x - z.y * jm.z) + add1_j,
              2.0 * (z.x * jm.y - z.y * jm.w),
              2.0 * (sx * ay * jm.x + sy * ax * jm.z),
              2.0 * (sx * ay * jm.y + sy * ax * jm.w) + add1_j
            );
            let dax: f32 = scaled_diffabs(Z.x, delta_m.x, delta_e);
            let day: f32 = scaled_diffabs(Z.y, delta_m.y, delta_e);
            delta_m = vec2<f32>(
              (delta_m.x * s_e + 2.0 * Z.x) * delta_m.x - (delta_m.y * s_e + 2.0 * Z.y) * delta_m.y + dc_s.x,
              2.0 * (abs(Z.x) * day + abs(Z.y) * dax + (dax * day) * s_e) + dc_s.y
            );
          } else if (FRACTAL_TYPE == 3) {
            jm = vec4<f32>(
               2.0 * (z.x * jm.x - z.y * jm.z) + add1_j,
               2.0 * (z.x * jm.y - z.y * jm.w),
              -2.0 * (z.y * jm.x + z.x * jm.z),
              -2.0 * (z.y * jm.y + z.x * jm.w) + add1_j
            );
            delta_m = vec2<f32>(
              (delta_m.x * s_e + 2.0 * Z.x) * delta_m.x - (delta_m.y * s_e + 2.0 * Z.y) * delta_m.y + dc_s.x,
              -2.0 * (Z.x * delta_m.y + Z.y * delta_m.x + (delta_m.x * delta_m.y) * s_e) + dc_s.y
            );
          } else if (FRACTAL_TYPE == 4) {
            let sd: f32 = select(1.0, -1.0, z.x * z.x - z.y * z.y < 0.0);
            jm = vec4<f32>(
              2.0 * sd * (z.x * jm.x - z.y * jm.z) + add1_j,
              2.0 * sd * (z.x * jm.y - z.y * jm.w),
              2.0 * (z.y * jm.x + z.x * jm.z),
              2.0 * (z.y * jm.y + z.x * jm.w) + add1_j
            );
            let D: f32 = Z.x * Z.x - Z.y * Z.y;
            let d_m: f32 = (delta_m.x * s_e + 2.0 * Z.x) * delta_m.x - (delta_m.y * s_e + 2.0 * Z.y) * delta_m.y;
            delta_m = vec2<f32>(
              scaled_diffabs(D, d_m, delta_e) + dc_s.x,
              2.0 * (Z.x * delta_m.y + Z.y * delta_m.x + (delta_m.x * delta_m.y) * s_e) + dc_s.y
            );
          } else {
            let sx: f32 = select(1.0, -1.0, z.x < 0.0);
            let sy: f32 = select(1.0, -1.0, z.y < 0.0);
            let ax: f32 = abs(z.x);
            let ay: f32 = abs(z.y);
            let sd: f32 = select(1.0, -1.0, z.x * z.x - z.y * z.y < 0.0);
            jm = vec4<f32>(
              2.0 * sd * (z.x * jm.x - z.y * jm.z) + add1_j,
              2.0 * sd * (z.x * jm.y - z.y * jm.w),
              2.0 * (sx * ay * jm.x + sy * ax * jm.z),
              2.0 * (sx * ay * jm.y + sy * ax * jm.w) + add1_j
            );
            let D: f32 = Z.x * Z.x - Z.y * Z.y;
            let d_m: f32 = (delta_m.x * s_e + 2.0 * Z.x) * delta_m.x - (delta_m.y * s_e + 2.0 * Z.y) * delta_m.y;
            let dax: f32 = scaled_diffabs(Z.x, delta_m.x, delta_e);
            let day: f32 = scaled_diffabs(Z.y, delta_m.y, delta_e);
            delta_m = vec2<f32>(
              scaled_diffabs(D, d_m, delta_e) + dc_s.x,
              2.0 * (abs(Z.x) * day + abs(Z.y) * dax + (dax * day) * s_e) + dc_s.y
            );
          }
          let ja_abs: vec4<f32> = abs(jm);
          let j_max: f32 = max(max(ja_abs.x, ja_abs.y), max(ja_abs.z, ja_abs.w));
          if (j_max > 1e5 || (j_max < 1e-5 && j_max > 0.0)) {
            let jr: ScaledF4 = rescale_f4_floor(jm, ej, 0);
            jm = jr.m;
            ej = jr.e;
            add1_j = pow2_neg(-ej);
          }
        } else {
          var nwx: f32 = 2.0 * (z.x * w.x - z.y * w.y);
          let nwy: f32 = 2.0 * (z.x * w.y + z.y * w.x);
          if (FRACTAL_TYPE == 0) { nwx = nwx + add1_w; }
          w = vec2<f32>(nwx, nwy);
          let w_max: f32 = max(abs(w.x), abs(w.y));
          if (w_max > 1e5 || (w_max < 1e-5 && w_max > 0.0)) {
            if (FRACTAL_TYPE == 0) {
              let wr: ScaledF2 = rescale_f2_floor(w, ew, 0);
              w = wr.m;
              ew = wr.e;
              add1_w = pow2_neg(-ew);
            } else {
              let wr: ScaledF2 = rescale_f2(w, ew);
              w = wr.m;
              ew = wr.e;
            }
          }
          let term: vec2<f32> = 2.0 * Z + delta_m * s_e;
          delta_m = vec2<f32>(
            term.x * delta_m.x - term.y * delta_m.y + dc_s.x,
            term.x * delta_m.y + term.y * delta_m.x + dc_s.y
          );
        }

        let dm_max: f32 = max(abs(delta_m.x), abs(delta_m.y));
        if (dm_max > 1e5 || (dm_max < 1e-5 && dm_max > 0.0)) {
          if (FRACTAL_TYPE == 1) {
            let dr: ScaledF2 = rescale_f2(delta_m, delta_e);
            delta_m = dr.m;
            delta_e = dr.e;
            s_e = pow2_i(delta_e);
          } else {
            let dr: ScaledF2 = rescale_f2_floor(delta_m, delta_e, dc_e);
            delta_m = dr.m;
            delta_e = dr.e;
            s_e = pow2_i(delta_e);
            dc_s = dc_m * pow2_neg(dc_e - delta_e);
          }
        }
      }

      ref_i = ref_i + 1;
      iter = iter + 1;
      Z = fetch_orbit(cur_base + ref_i);
    }

    if (delta_e >= -40) {
      let delta_f: vec2<f32> = delta_m * s_e;
      let zn: vec2<f32> = Z + delta_f;
      let zn2: f32 = dot(zn, zn);
      if (zn2 > esc_r2 || !is_finite(zn2)) {
        out.escaped = true;
        out.iter = iter;
        let zn2_s: f32 = select(esc_r2 * 2.0, zn2, is_finite(zn2));
        let log2_abs_z: f32 = 0.5 * log2(zn2_s);
        out.smooth_nu = f32(iter) + 1.0 - log2(max(1e-20, log2_abs_z));
        let ln_abs_z: f32 = log2_abs_z * 0.69314718;
        if (IS_JAC_2D) {
          let gm: vec2<f32> = vec2<f32>(zn.x * jm.x + zn.y * jm.z, zn.x * jm.y + zn.y * jm.w);
          let gl: f32 = length(gm);
          var ld: f32 = -120.0;
          if (gl > 0.0) { ld = log2(zn2_s * ln_abs_z / gl) - (f32(ej) + log2_px); }
          if (ld > 120.0) { out.dist_px = 1e30; }
          else if (ld < -120.0) { out.dist_px = 0.0; }
          else { out.dist_px = exp2(ld); }
          if (gl > 1e-12) { out.normal_u = gm / gl; }
        } else {
          let wl: f32 = length(w);
          var ld: f32 = -120.0;
          if (wl > 0.0) { ld = log2(sqrt(zn2_s) * ln_abs_z / wl) - (f32(ew) + log2_px); }
          if (ld > 120.0) { out.dist_px = 1e30; }
          else if (ld < -120.0) { out.dist_px = 0.0; }
          else { out.dist_px = exp2(ld); }
          out.normal_u = cdiv_unit(zn, w);
        }
        return out;
      }

      if (allow_rebase && (zn2 < dot(delta_f, delta_f) || ref_i >= cur_len)) {
        if (FRACTAL_TYPE == 1) {
          let dr: ScaledF2 = rescale_f2(zn, 0);
          delta_m = dr.m;
          delta_e = dr.e;
          s_e = pow2_i(delta_e);
        } else {
          let dr: ScaledF2 = rescale_f2_floor(zn, 0, dc_e);
          delta_m = dr.m;
          delta_e = dr.e;
          s_e = pow2_i(delta_e);
          dc_s = dc_m * pow2_neg(dc_e - delta_e);
        }
        ref_i = 0;
        cur_base = crit_offset;
        cur_len = crit_len;
        Z = fetch_orbit(crit_offset);
      } else if (!allow_rebase && ref_i >= cur_len) {
        return out;
      }
    } else {
      let Z2: f32 = dot(Z, Z);
      if (Z2 > esc_r2) {
        out.escaped = true;
        out.iter = iter;
        let log2_abs_z: f32 = 0.5 * log2(Z2);
        out.smooth_nu = f32(iter) + 1.0 - log2(max(1e-20, log2_abs_z));
        let ln_abs_z: f32 = log2_abs_z * 0.69314718;
        if (IS_JAC_2D) {
          let gm: vec2<f32> = vec2<f32>(Z.x * jm.x + Z.y * jm.z, Z.x * jm.y + Z.y * jm.w);
          let gl: f32 = length(gm);
          var ld: f32 = -120.0;
          if (gl > 0.0) { ld = log2(Z2 * ln_abs_z / gl) - (f32(ej) + log2_px); }
          if (ld > 120.0) { out.dist_px = 1e30; }
          else if (ld < -120.0) { out.dist_px = 0.0; }
          else { out.dist_px = exp2(ld); }
          if (gl > 1e-12) { out.normal_u = gm / gl; }
        } else {
          let wl: f32 = length(w);
          var ld: f32 = -120.0;
          if (wl > 0.0) { ld = log2(sqrt(Z2) * ln_abs_z / wl) - (f32(ew) + log2_px); }
          if (ld > 120.0) { out.dist_px = 1e30; }
          else if (ld < -120.0) { out.dist_px = 0.0; }
          else { out.dist_px = exp2(ld); }
          out.normal_u = cdiv_unit(Z, w);
        }
        return out;
      }

      var do_rebase: bool = (ref_i >= cur_len);
      if (allow_rebase) {
        let z_max: f32 = max(abs(Z.x), abs(Z.y));
        var rebased_deep: bool = false;
        if (!do_rebase && z_max <= 1e-8) {
          if (z_max == 0.0) {
            do_rebase = true;
          } else {
            let z_exp: i32 = f32_exp_ceil(z_max);
            if (z_exp <= delta_e + 16) {
              let zm_r: ScaledF2 = rescale_f2(Z, 0);
              let zn_a: ScaledF2 = scaled_add_f2(zm_r.m, zm_r.e, delta_m, delta_e);
              let zn_r: ScaledF2 = rescale_f2(zn_a.m, zn_a.e);
              let zn2_m: f32 = dot(zn_r.m, zn_r.m);
              let d2_m: f32 = dot(delta_m, delta_m);
              var zn2_e: i32 = -1000000000;
              if (zn2_m > 0.0) { zn2_e = f32_exp_ceil(zn2_m) + 2 * zn_r.e; }
              var d2_e: i32 = -1000000000;
              if (d2_m > 0.0) { d2_e = f32_exp_ceil(d2_m) + 2 * delta_e; }
              if (zn2_e < d2_e || (zn2_e == d2_e && zn2_m < d2_m)) {
                if (FRACTAL_TYPE == 1) {
                  let dr: ScaledF2 = rescale_f2(zn_r.m, zn_r.e);
                  delta_m = dr.m;
                  delta_e = dr.e;
                  s_e = pow2_i(delta_e);
                } else {
                  let dr: ScaledF2 = rescale_f2_floor(zn_r.m, zn_r.e, dc_e);
                  delta_m = dr.m;
                  delta_e = dr.e;
                  s_e = pow2_i(delta_e);
                  dc_s = dc_m * pow2_neg(dc_e - delta_e);
                }
                ref_i = 0;
                cur_base = crit_offset;
                cur_len = crit_len;
                Z = fetch_orbit(crit_offset);
                rebased_deep = true;
              }
            }
          }
        }
        if (do_rebase && !rebased_deep) {
          if (z_max > 0.0) {
            let zsum: vec2<f32> = Z + delta_m * s_e;
            if (FRACTAL_TYPE == 1) {
              let dr: ScaledF2 = rescale_f2(zsum, 0);
              delta_m = dr.m;
              delta_e = dr.e;
              s_e = pow2_i(delta_e);
            } else {
              let dr: ScaledF2 = rescale_f2_floor(zsum, 0, dc_e);
              delta_m = dr.m;
              delta_e = dr.e;
              s_e = pow2_i(delta_e);
              dc_s = dc_m * pow2_neg(dc_e - delta_e);
            }
          }
          ref_i = 0;
          cur_base = crit_offset;
          cur_len = crit_len;
          Z = fetch_orbit(crit_offset);
        }
      } else if (do_rebase) {
        return out;
      }
    }
  }
  return out;
}

@compute @workgroup_size(8, 8)
fn cs_main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let w_u: u32 = u32(params.res_fullRes.x);
  let h_u: u32 = u32(params.res_fullRes.y);
  if (gid.x >= w_u || gid.y >= h_u) { return; }

  let sample_idx: i32 = params.samp_pal_flags_refLen.x;
  let frag_x: f32 = f32(gid.x) + 0.5 + params.tile_log2_pxF.x;
  let frag_y: f32 = f32(gid.y) + 0.5 + params.tile_log2_pxF.y;
  let jitter: vec2<f32> = r2_jitter(sample_idx);
  let dx_px: f32 = (frag_x + jitter.x) - 0.5 * params.res_fullRes.z;
  let dy_px: f32 = IM_SIGN_2D * (0.5 * params.res_fullRes.w - (frag_y + jitter.y));

${evalBody}
  let rgb: vec3<f32> = shade_pixel(res);
  var out_lin: vec3<f32> = rgb;
  if (sample_idx > 0) {
    let prev: vec3<f32> = textureLoad(prevAccumTex, vec2<i32>(gid.xy), 0).rgb;
    let inv_n: f32 = 1.0 / f32(sample_idx + 1);
    out_lin = mix(prev, rgb, inv_n);
  }
  textureStore(outAccumTex, vec2<i32>(gid.xy), vec4<f32>(out_lin, 1.0));
}
`.replace(/params\.pxDF/g, 'params.pxDF_pxM_pad.xy')
.replace(/params\.pxSizeM/g, 'params.pxDF_pxM_pad.z')
.replace(/params\.pxSizeE/g, 'params.viewOffE_pxE_maxIter.z')
.replace(/params\.viewOffsetM/g, 'params.viewOffF_viewOffM.zw')
.replace(/params\.viewOffsetE/g, 'params.viewOffE_pxE_maxIter.xy')
.replace(/params\.param/g, 'params.refCF_param.zw')
.replace(/params\.maxIter/g, 'params.viewOffE_pxE_maxIter.w');
}
let _extra3DGetter = null;
export function registerExtra3DWGSL(fn){
_extra3DGetter = fn;
}
export function hasExtra3DWGSL(){
return typeof _extra3DGetter === 'function';
}
export function build3DComputeWGSL(fractalType, useDeepDf32){
const ft = fractalType | 0;
const deep = Boolean(useDeepDf32);
const extra =(ft >= 14 && _extra3DGetter) ? _extra3DGetter(ft) : null;
let deFp32Body = '';
if(extra){
deFp32Body = extra.body;
} else if(ft === 8 || ft === 13){
deFp32Body = `
  var z: vec3<f32> = p;
  var dr: f32 = 1.0;
  var r: f32 = 0.0;
  let power: f32 = params.camPos.w;
  let is_jb: bool = (FRACTAL_TYPE == 13);
  var c_add: vec3<f32> = p;
  if (is_jb) { c_add = params.quatC.xyz; }
  var min_r: f32 = 1e9;
  var min_plane: f32 = 1e9;
  var iter_norm: f32 = 0.0;
  let max_iter: i32 = params.counts0.x;

  for (var i: i32 = 0; i < max_iter; i = i + 1) {
    r = length(z);
    if (r > 2.5) { break; }
    min_r = min(min_r, r);
    min_plane = min(min_plane, min(abs(z.z), min(abs(z.y), abs(z.x))));
    iter_norm = f32(i + 1) / f32(max_iter);

    var theta: f32 = acos(clamp(z.z / max(r, 1e-12), -1.0, 1.0));
    var phi: f32 = atan2(z.y, z.x);
    let rp_m1: f32 = pow(max(r, 1e-12), power - 1.0);
    dr = rp_m1 * power * dr + select(1.0, 0.0, is_jb);
    let zr: f32 = rp_m1 * r;
    theta = theta * power;
    phi = phi * power;
    let st: f32 = sin(theta);
    z = zr * vec3<f32>(st * cos(phi), st * sin(phi), cos(theta)) + c_add;
  }
  r = length(z);
  let d_val: f32 = 0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6);
  return DEHit(d_val, vec3<f32>(min_r, min_plane, iter_norm));
`;
} else if(ft === 9){
deFp32Body = `
  var q: vec4<f32> = vec4<f32>(p, 1.0);
  let q0: vec4<f32> = q;
  let scale: f32 = params.camPos.w;
  let abs_scale: f32 = abs(scale);
  var min_r2: f32 = 1e9;
  var min_ax: f32 = 1e9;
  var iter_norm: f32 = 0.0;
  let max_iter: i32 = params.counts0.x;

  for (var i: i32 = 0; i < max_iter; i = i + 1) {
    let q_clamped: vec3<f32> = clamp(q.xyz, vec3<f32>(-1.0), vec3<f32>(1.0)) * 2.0 - q.xyz;
    q = vec4<f32>(q_clamped, q.w);
    let r2: f32 = dot(q.xyz, q.xyz);
    min_r2 = min(min_r2, r2);
    min_ax = min(min_ax, abs(q.y));
    iter_norm = f32(i + 1) / f32(max_iter);

    if (r2 < 0.25) {
      q = q * 4.0;
    } else if (r2 < 1.0) {
      q = q / r2;
    }
    q = vec4<f32>(q.xyz * scale + q0.xyz, q.w * abs_scale + 1.0);
    if (dot(q.xyz, q.xyz) > 1e6) { break; }
  }
  let d_val: f32 = (length(q.xyz) - abs(scale - 1.0)) / max(abs(q.w), 1e-6)
                 - pow(abs_scale, 1.0 - f32(max_iter));
  return DEHit(d_val, vec3<f32>(sqrt(min_r2), min_ax, iter_norm));
`;
} else if(ft === 11){
deFp32Body = `
  var q: vec3<f32> = p;
  var de_fac: f32 = 1.0;
  let csize: vec3<f32> = params.quatC.xyz;
  let r_val: f32 = params.quatC.w;
  var min_r2: f32 = 1e9;
  var min_z: f32 = 1e9;
  let max_iter: i32 = params.counts0.x;

  for (var i: i32 = 0; i < max_iter; i = i + 1) {
    q = 2.0 * clamp(q, -csize, csize) - q;
    let r2: f32 = dot(q, q);
    min_r2 = min(min_r2, r2);
    min_z = min(min_z, abs(q.z));
    let k: f32 = max(r_val / max(r2, 1e-12), 1.0);
    q = q * k;
    de_fac = de_fac * k;
  }
  let rxy: f32 = length(q.xy);
  let r3: f32 = length(q);
  let d_klein: f32 = 0.85 * max(rxy - 0.92784, abs(rxy * q.z) / max(r3, 1e-9)) / max(de_fac, 1e-9);
  let d_env: f32 = length(p) - 2.45;
  return DEHit(max(d_klein, d_env), vec3<f32>(sqrt(min_r2), min_z, clamp(log2(max(de_fac, 1.0)) * 0.08, 0.0, 1.0)));
`;
} else if(ft === 12){
deFp32Body = `
  var q: vec3<f32> = p;
  var dr: f32 = 1.0;
  let sc: f32 = params.camPos.w;
  let c1: f32 = cos(params.quatC.x);
  let s1: f32 = sin(params.quatC.x);
  let c2: f32 = cos(params.quatC.y);
  let s2: f32 = sin(params.quatC.y);
  var min_r2: f32 = 1e9;
  var min_ax: f32 = 1e9;
  let max_iter: i32 = params.counts0.x;

  for (var i: i32 = 0; i < max_iter; i = i + 1) {
    let nx: f32 = c1 * q.x - s1 * q.y;
    let ny: f32 = s1 * q.x + c1 * q.y;
    q.x = nx; q.y = ny;
    let ny2: f32 = c2 * q.y - s2 * q.z;
    let nz2: f32 = s2 * q.y + c2 * q.z;
    q.y = ny2; q.z = nz2;

    q = abs(q);
    if (q.x < q.y) { let t: f32 = q.x; q.x = q.y; q.y = t; }
    if (q.x < q.z) { let t: f32 = q.x; q.x = q.z; q.z = t; }
    if (q.y < q.z) { let t: f32 = q.y; q.y = q.z; q.z = t; }

    min_r2 = min(min_r2, dot(q, q));
    min_ax = min(min_ax, abs(q.z));

    q.x = q.x * sc - (sc - 1.0);
    q.y = q.y * sc - (sc - 1.0);
    q.z = q.z * sc;
    if (q.z > 0.5 * (sc - 1.0)) { q.z = q.z - (sc - 1.0); }
    dr = dr * sc;
  }
  let bq: vec3<f32> = abs(q) - vec3<f32>(1.0);
  let box_d: f32 = length(max(bq, vec3<f32>(0.0))) + min(max(bq.x, max(bq.y, bq.z)), 0.0);
  return DEHit(box_d / dr, vec3<f32>(sqrt(min_r2), min_ax, clamp(f32(max_iter) * 0.04, 0.0, 1.0)));
`;
} else{
deFp32Body = `
  var q: vec4<f32> = vec4<f32>(p, 0.0);
  let c: vec4<f32> = params.quatC;
  var dr: f32 = 1.0;
  var min_r2: f32 = 1e9;
  var min_w: f32 = 1e9;
  var iter_norm: f32 = 0.0;
  let max_iter: i32 = params.counts0.x;

  for (var i: i32 = 0; i < max_iter; i = i + 1) {
    let r2: f32 = dot(q, q);
    if (r2 > 16.0) { break; }
    min_r2 = min(min_r2, r2);
    min_w = min(min_w, abs(q.w));
    iter_norm = f32(i + 1) / f32(max_iter);

    dr = 2.0 * sqrt(r2) * dr;
    q = vec4<f32>(q.x * q.x - dot(q.yzw, q.yzw), 2.0 * q.x * q.yzw) + c;
  }
  let r: f32 = length(q);
  let d_val: f32 = 0.5 * r * log(max(r, 1e-6)) / max(dr, 1e-6);
  return DEHit(d_val, vec3<f32>(sqrt(min_r2), min_w, iter_norm));
`;
}
let deDf3Body = '';
if(ft === 9){
deDf3Body = `
  var qx: df = p.x; var qy: df = p.y; var qz: df = p.z;
  var qw: df = df_make1(1.0);
  let scale: f32 = params.camPos.w;
  let abs_scale: f32 = abs(scale);
  var min_r2: f32 = 1e9;
  var min_ax: f32 = 1e9;
  var iter_norm: f32 = 0.0;
  let max_iter: i32 = params.counts0.x;

  for (var i: i32 = 0; i < max_iter; i = i + 1) {
    qx = df_sub(df_mul_f(df_clamp(qx, -1.0, 1.0), 2.0), qx);
    qy = df_sub(df_mul_f(df_clamp(qy, -1.0, 1.0), 2.0), qy);
    qz = df_sub(df_mul_f(df_clamp(qz, -1.0, 1.0), 2.0), qz);
    let r2: df = df_add(df_add(df_sqr(qx), df_sqr(qy)), df_sqr(qz));
    min_r2 = min(min_r2, r2.hi);
    min_ax = min(min_ax, abs(qy.hi));
    iter_norm = f32(i + 1) / f32(max_iter);

    if (r2.hi < 0.25) {
      qx = df_mul_f(qx, 4.0); qy = df_mul_f(qy, 4.0); qz = df_mul_f(qz, 4.0); qw = df_mul_f(qw, 4.0);
    } else if (r2.hi < 1.0) {
      let inv: df = df_div(df_make1(1.0), r2);
      qx = df_mul(qx, inv); qy = df_mul(qy, inv); qz = df_mul(qz, inv); qw = df_mul(qw, inv);
    }
    qx = df_add(df_mul_f(qx, scale), p.x);
    qy = df_add(df_mul_f(qy, scale), p.y);
    qz = df_add(df_mul_f(qz, scale), p.z);
    qw = df_add(df_mul_f(qw, abs_scale), df_make1(1.0));
    if (qx.hi * qx.hi + qy.hi * qy.hi + qz.hi * qz.hi > 1e6) { break; }
  }
  let r: df = df_sqrt(df_add(df_add(df_sqr(qx), df_sqr(qy)), df_sqr(qz)));
  let d_val: f32 = (df_to_f(r) - abs(scale - 1.0)) / max(abs(df_to_f(qw)), 1e-12)
                 - pow(abs_scale, 1.0 - f32(max_iter));
  return DEHit(d_val, vec3<f32>(sqrt(max(min_r2, 0.0)), min_ax, iter_norm));
`;
} else if(ft === 11){
deDf3Body = `
  var qx: df = p.x; var qy: df = p.y; var qz: df = p.z;
  var de_fac: df = df_make1(1.0);
  let cx: f32 = params.quatC.x; let cy: f32 = params.quatC.y; let cz: f32 = params.quatC.z; let rv: f32 = params.quatC.w;
  var min_r2: f32 = 1e9; var min_z: f32 = 1e9;
  let max_iter: i32 = params.counts0.x;

  for (var i: i32 = 0; i < max_iter; i = i + 1) {
    qx = df_sub(df_mul_f(df_clamp(qx, -cx, cx), 2.0), qx);
    qy = df_sub(df_mul_f(df_clamp(qy, -cy, cy), 2.0), qy);
    qz = df_sub(df_mul_f(df_clamp(qz, -cz, cz), 2.0), qz);
    let r2: df = df_add(df_add(df_sqr(qx), df_sqr(qy)), df_sqr(qz));
    min_r2 = min(min_r2, r2.hi);
    min_z = min(min_z, abs(qz.hi));
    if (r2.hi < rv && r2.hi > 1e-24) {
      let k: df = df_div(df_make1(rv), r2);
      qx = df_mul(qx, k); qy = df_mul(qy, k); qz = df_mul(qz, k);
      de_fac = df_mul(de_fac, k);
    }
  }
  let rxy: df = df_sqrt(df_add(df_sqr(qx), df_sqr(qy)));
  let r3: df = df_sqrt(df_add(df_add(df_sqr(qx), df_sqr(qy)), df_sqr(qz)));
  let rxyf: f32 = df_to_f(rxy);
  let r3f: f32 = max(df_to_f(r3), 1e-12);
  let d_klein: f32 = 0.85 * max(rxyf - 0.92784, abs(rxyf * df_to_f(qz)) / r3f) / max(df_to_f(de_fac), 1e-12);
  let d_env: f32 = length(vec3<f32>(p.x.hi, p.y.hi, p.z.hi)) - 2.45;
  return DEHit(max(d_klein, d_env), vec3<f32>(sqrt(max(min_r2, 0.0)), min_z, clamp(log2(max(de_fac.hi, 1.0)) * 0.08, 0.0, 1.0)));
`;
} else if(ft === 12){
deDf3Body = `
  var qx: df = p.x; var qy: df = p.y; var qz: df = p.z;
  var dr: f32 = 1.0;
  let sc: f32 = params.camPos.w;
  let c1: f32 = cos(params.quatC.x); let s1: f32 = sin(params.quatC.x);
  let c2: f32 = cos(params.quatC.y); let s2: f32 = sin(params.quatC.y);
  var min_r2: f32 = 1e9; var min_ax: f32 = 1e9;
  let max_iter: i32 = params.counts0.x;

  for (var i: i32 = 0; i < max_iter; i = i + 1) {
    let nx: df = df_sub(df_mul_f(qx, c1), df_mul_f(qy, s1));
    let ny: df = df_add(df_mul_f(qx, s1), df_mul_f(qy, c1));
    qx = nx; qy = ny;
    let ny2: df = df_sub(df_mul_f(qy, c2), df_mul_f(qz, s2));
    let nz2: df = df_add(df_mul_f(qy, s2), df_mul_f(qz, c2));
    qy = ny2; qz = nz2;

    qx = df_abs(qx); qy = df_abs(qy); qz = df_abs(qz);
    if (df_lt(qx, qy)) { let t: df = qx; qx = qy; qy = t; }
    if (df_lt(qx, qz)) { let t: df = qx; qx = qz; qz = t; }
    if (df_lt(qy, qz)) { let t: df = qy; qy = qz; qz = t; }

    min_r2 = min(min_r2, qx.hi * qx.hi + qy.hi * qy.hi + qz.hi * qz.hi);
    min_ax = min(min_ax, abs(qz.hi));

    let off: df = df_make1(sc - 1.0);
    qx = df_sub(df_mul_f(qx, sc), off);
    qy = df_sub(df_mul_f(qy, sc), off);
    qz = df_mul_f(qz, sc);
    if (qz.hi > 0.5 * (sc - 1.0)) { qz = df_sub(qz, off); }
    dr = dr * sc;
  }
  let bx: f32 = df_to_f(df_sub(df_abs(qx), df_make1(1.0)));
  let by: f32 = df_to_f(df_sub(df_abs(qy), df_make1(1.0)));
  let bz: f32 = df_to_f(df_sub(df_abs(qz), df_make1(1.0)));
  let bq: vec3<f32> = vec3<f32>(bx, by, bz);
  let box_d: f32 = length(max(bq, vec3<f32>(0.0))) + min(max(bq.x, max(bq.y, bq.z)), 0.0);
  return DEHit(box_d / dr, vec3<f32>(sqrt(max(min_r2, 0.0)), min_ax, clamp(f32(max_iter) * 0.04, 0.0, 1.0)));
`;
} else if(ft === 10){
deDf3Body = `
  var qx: df = p.x; var qy: df = p.y; var qz: df = p.z; var qw: df = df_make1(0.0);
  let cx: df = df_make1(params.quatC.x); let cy: df = df_make1(params.quatC.y);
  let cz: df = df_make1(params.quatC.z); let cw: df = df_make1(params.quatC.w);
  var dr: f32 = 1.0; var min_r2: f32 = 1e9; var min_w: f32 = 1e9; var iter_norm: f32 = 0.0;
  let max_iter: i32 = params.counts0.x;

  for (var i: i32 = 0; i < max_iter; i = i + 1) {
    let r2: df = df_add(df_add(df_sqr(qx), df_sqr(qy)), df_add(df_sqr(qz), df_sqr(qw)));
    if (r2.hi > 16.0) { break; }
    min_r2 = min(min_r2, r2.hi);
    min_w = min(min_w, abs(qw.hi));
    iter_norm = f32(i + 1) / f32(max_iter);
    dr = 2.0 * sqrt(max(r2.hi, 0.0)) * dr;

    let nx: df = df_add(df_sub(df_sqr(qx), df_add(df_add(df_sqr(qy), df_sqr(qz)), df_sqr(qw))), cx);
    let ny: df = df_add(df_mul_f(df_mul(qx, qy), 2.0), cy);
    let nz: df = df_add(df_mul_f(df_mul(qx, qz), 2.0), cz);
    let nw: df = df_add(df_mul_f(df_mul(qx, qw), 2.0), cw);
    qx = nx; qy = ny; qz = nz; qw = nw;
  }
  let r: f32 = sqrt(max(qx.hi * qx.hi + qy.hi * qy.hi + qz.hi * qz.hi + qw.hi * qw.hi, 1e-12));
  let d_val: f32 = 0.5 * r * log(max(r, 1e-6)) / max(dr, 1e-6);
  return DEHit(d_val, vec3<f32>(sqrt(max(min_r2, 0.0)), min_w, iter_norm));
`;
} else{
deDf3Body = `
  var zx: df = p.x; var zy: df = p.y; var zz: df = p.z;
  var dr: f32 = 1.0; var r: f32 = 0.0;
  let power: f32 = params.camPos.w;
  let is_jb: bool = (FRACTAL_TYPE == 13);
  var cx: df = p.x; var cy: df = p.y; var cz: df = p.z;
  if (is_jb) {
    cx = df_make1(params.quatC.x);
    cy = df_make1(params.quatC.y);
    cz = df_make1(params.quatC.z);
  }
  var min_r: f32 = 1e9; var min_plane: f32 = 1e9; var iter_norm: f32 = 0.0;
  let max_iter: i32 = params.counts0.x;

  for (var i: i32 = 0; i < max_iter; i = i + 1) {
    let r2: df = df_add(df_add(df_sqr(zx), df_sqr(zy)), df_sqr(zz));
    r = sqrt(max(r2.hi, 0.0));
    if (r > 2.5) { break; }
    min_r = min(min_r, r);
    min_plane = min(min_plane, min(abs(zz.hi), min(abs(zy.hi), abs(zx.hi))));
    iter_norm = f32(i + 1) / f32(max_iter);

    var theta: f32 = acos(clamp(df_to_f(zz) / max(r, 1e-12), -1.0, 1.0));
    var phi: f32 = atan2(df_to_f(zy), df_to_f(zx));
    let rp_m1: f32 = pow(max(r, 1e-12), power - 1.0);
    dr = rp_m1 * power * dr + select(1.0, 0.0, is_jb);
    let zr: f32 = rp_m1 * r;
    theta = theta * power;
    phi = phi * power;
    let st: f32 = sin(theta);
    zx = df_add(df_make1(zr * st * cos(phi)), cx);
    zy = df_add(df_make1(zr * st * sin(phi)), cy);
    zz = df_add(df_make1(zr * cos(theta)), cz);
  }
  r = sqrt(max(zx.hi * zx.hi + zy.hi * zy.hi + zz.hi * zz.hi, 1e-12));
  let d_val: f32 = 0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6);
  return DEHit(d_val, vec3<f32>(min_r, min_plane, iter_norm));
`;
}
if(extra){
deDf3Body = `
  return eval_3d_de(vec3<f32>(p.x.hi + p.x.lo, p.y.hi + p.y.lo, p.z.hi + p.z.lo));
`;
}
return `
const FRACTAL_TYPE: i32 = ${ft};
const DEEP_DF32: i32 = ${deep ? 1 : 0};

const FLAG_ENABLE_DOF: i32 = 2;
const FLAG_ENABLE_REFL: i32 = 4;
const FLAG_DEEP_3D: i32 = 16;

struct Params3D {
  res_fullRes: vec4<f32>,
  tile_fov_cone: vec4<f32>,
  camPos: vec4<f32>,
  camPosLo: vec4<f32>,
  camRight: vec4<f32>,
  camUp: vec4<f32>,
  camFwd: vec4<f32>,
  quatC: vec4<f32>,
  dof_glow: vec4<f32>,
  counts0: vec4<i32>,
  counts1: vec4<i32>,
};

@group(0) @binding(0) var<uniform> params: Params3D;
@group(0) @binding(1) var prevAccumTex: texture_2d<f32>;
@group(0) @binding(2) var outAccumTex: texture_storage_2d<rgba16float, write>;

${SHARED_DF_WGSL}
${SHARED_PALETTE_WGSL}

struct DEHit {
  d: f32,
  trap: vec3<f32>,
};

fn r2_disk(sample_idx: u32) -> vec2<f32> {
  let s: f32 = f32(sample_idx + 17u);
  let u: f32 = fract(0.31 + s * 0.6180339887);
  let v: f32 = fract(0.73 + s * 0.3247179572);
  let r: f32 = sqrt(u);
  let ang: f32 = 6.28318530718 * v;
  return vec2<f32>(r * cos(ang), r * sin(ang));
}

fn bound_radius_3d_gpu() -> f32 {
  if (FRACTAL_TYPE >= 14) { return ${extra ? extra.boundR.toFixed(4) : '2.5'}; }
  if (FRACTAL_TYPE == 9) { return 6.8; }
  if (FRACTAL_TYPE == 11) { return 4.2; }
  if (FRACTAL_TYPE == 12) { return 3.2; }
  if (FRACTAL_TYPE == 10) { return 2.2; }
  if (FRACTAL_TYPE == 13) { return 1.85; }
  return 1.65;
}

fn step_scale_3d_gpu() -> f32 {
  if (FRACTAL_TYPE >= 14) { return ${extra ? extra.stepScale.toFixed(4) : '0.65'}; }
  return 1.0;
}

fn eval_3d_de(p: vec3<f32>) -> DEHit {
${deFp32Body}
}

fn eval_3d_de_df3(p: df3) -> DEHit {
${deDf3Body}
}

fn df3_add_f3(p: df3, v: vec3<f32>) -> df3 {
  return df3(df_add(p.x, df_make1(v.x)), df_add(p.y, df_make1(v.y)), df_add(p.z, df_make1(v.z)));
}

fn eval_scene_de(p: vec3<f32>, p_df: df3) -> DEHit {
  if (DEEP_DF32 == 1) {
    return eval_3d_de_df3(p_df);
  }
  return eval_3d_de(p);
}

fn calc_3d_normal(p: vec3<f32>, p_df: df3, eps: f32) -> vec3<f32> {
  let k: vec2<f32> = vec2<f32>(1.0, -1.0);
  var n: vec3<f32>;
  if (DEEP_DF32 == 1) {
    n = k.xyy * eval_3d_de_df3(df3_add_f3(p_df, k.xyy * eps)).d
      + k.yyx * eval_3d_de_df3(df3_add_f3(p_df, k.yyx * eps)).d
      + k.yxy * eval_3d_de_df3(df3_add_f3(p_df, k.yxy * eps)).d
      + k.xxx * eval_3d_de_df3(df3_add_f3(p_df, k.xxx * eps)).d;
  } else {
    n = k.xyy * eval_3d_de(p + k.xyy * eps).d
      + k.yyx * eval_3d_de(p + k.yyx * eps).d
      + k.yxy * eval_3d_de(p + k.yxy * eps).d
      + k.xxx * eval_3d_de(p + k.xxx * eps).d;
  }
  let nlen: f32 = length(n);
  if (nlen > 1e-14) { return n / nlen; }
  return vec3<f32>(0.0, 1.0, 0.0);
}

fn calc_3d_ao(p: vec3<f32>, p_df: df3, n: vec3<f32>, scale: f32) -> f32 {
  var occ: f32 = 0.0;
  var weight: f32 = 1.0;
  for (var i: i32 = 1; i <= 5; i = i + 1) {
    let h: f32 = scale * (0.015 + 0.075 * f32(i * i) * 0.25);
    var d: f32;
    if (DEEP_DF32 == 1) {
      d = eval_3d_de_df3(df3_add_f3(p_df, n * h)).d;
    } else {
      d = eval_3d_de(p + n * h).d;
    }
    occ = occ + clamp((h - d) / max(h, 1e-10), 0.0, 1.0) * weight;
    weight = weight * 0.62;
  }
  return clamp(1.0 - 0.85 * occ, 0.05, 1.0);
}

fn calc_3d_soft_shadow(ro: vec3<f32>, ro_df: df3, rd: vec3<f32>, mint: f32, maxt: f32, k: f32) -> f32 {
  var res: f32 = 1.0;
  var t: f32 = mint;
  var ph: f32 = 1e10;
  let detail_scale: f32 = params.camRight.w;
  var max_it: i32 = 32;
  if (detail_scale > 1.05) { max_it = 16; }
  for (var i: i32 = 0; i < max_it && t < maxt; i = i + 1) {
    var h: f32;
    if (DEEP_DF32 == 1) {
      h = eval_3d_de_df3(df3_add_f3(ro_df, rd * t)).d;
    } else {
      h = eval_3d_de(ro + rd * t).d;
    }
    if (h < mint * 0.22) { return 0.0; }
    var y: f32 = 0.0;
    if (i != 0) { y = h * h / (2.0 * ph); }
    let d: f32 = sqrt(max(0.0, h * h - y * y));
    res = min(res, k * d / max(1e-9, t - y));
    ph = h;
    t = t + clamp(h, mint * 0.5, 0.35);
  }
  return clamp(res, 0.0, 1.0);
}

fn palette_3d_albedo(trap: vec3<f32>, palette_id: i32) -> vec3<f32> {
  let t0: f32 = clamp(trap.x, 0.0, 2.0);
  let t1: f32 = clamp(trap.y, 0.0, 1.5);
  let phase: f32 = t0 * 2.8 + t1 * 2.0 + trap.z * 1.8;
  let lch: LCH = eval_palette_lch(phase, palette_id);
  let L: f32 = clamp(0.18 + 0.82 * lch.L, 0.36, 0.90);
  return oklchToLinearP3(L, max(lch.C, 0.0), lch.H);
}

fn background_3d(rd: vec3<f32>, palette_id: i32) -> vec3<f32> {
  let g: f32 = clamp(0.5 + 0.5 * rd.y, 0.0, 1.0);
  let pal: i32 = palette_id & 7;
  var bot: vec3<f32> = vec3<f32>(0.012, 0.015, 0.028);
  var top: vec3<f32> = vec3<f32>(0.055, 0.085, 0.160);
  let sun_col: vec3<f32> = vec3<f32>(1.1, 0.95, 0.78);
  if (pal == 1) {
    bot = vec3<f32>(0.022, 0.012, 0.010);
    top = vec3<f32>(0.105, 0.052, 0.030);
  } else if (pal == 2 || pal == 5) {
    bot = vec3<f32>(0.010, 0.022, 0.024);
    top = vec3<f32>(0.032, 0.095, 0.115);
  } else if (pal == 3 || pal == 4) {
    bot = vec3<f32>(0.020, 0.010, 0.030);
    top = vec3<f32>(0.080, 0.035, 0.130);
  } else if (pal == 6 || pal == 7) {
    bot = vec3<f32>(0.015, 0.016, 0.020);
    top = vec3<f32>(0.060, 0.065, 0.078);
  }
  let sky: vec3<f32> = mix(bot, top, smoothstep(0.0, 1.0, g));
  let sun_dir: vec3<f32> = normalize(vec3<f32>(0.62, 0.72, 0.32));
  let sun_s: f32 = pow(max(dot(rd, sun_dir), 0.0), 24.0);
  return sky + sun_col * (sun_s * 0.45);
}

fn hash31(p: vec3<f32>) -> f32 {
  var q: vec3<f32> = fract(p * 0.1031);
  q = q + vec3<f32>(dot(q, q.yzx + vec3<f32>(33.33)));
  return fract((q.x + q.y) * q.z);
}

fn hash33(p: vec3<f32>) -> vec3<f32> {
  var q: vec3<f32> = fract(p * vec3<f32>(0.1031, 0.1030, 0.0973));
  q = q + vec3<f32>(dot(q, q.yxz + vec3<f32>(33.33)));
  return fract((q.xxy + q.yxx) * q.zyx);
}

fn vnoise3(p: vec3<f32>) -> f32 {
  let i: vec3<f32> = floor(p);
  let f: vec3<f32> = fract(p);
  let u: vec3<f32> = f * f * (vec3<f32>(3.0) - 2.0 * f);
  let n000: f32 = hash31(i + vec3<f32>(0.0, 0.0, 0.0));
  let n100: f32 = hash31(i + vec3<f32>(1.0, 0.0, 0.0));
  let n010: f32 = hash31(i + vec3<f32>(0.0, 1.0, 0.0));
  let n110: f32 = hash31(i + vec3<f32>(1.0, 1.0, 0.0));
  let n001: f32 = hash31(i + vec3<f32>(0.0, 0.0, 1.0));
  let n101: f32 = hash31(i + vec3<f32>(1.0, 0.0, 1.0));
  let n011: f32 = hash31(i + vec3<f32>(0.0, 1.0, 1.0));
  let n111: f32 = hash31(i + vec3<f32>(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
    mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
    u.z
  );
}

fn fbm3(p_in: vec3<f32>, octaves: i32) -> f32 {
  var p: vec3<f32> = p_in;
  var sum: f32 = 0.0;
  var amp: f32 = 0.5;
  var norm: f32 = 0.0;
  for (var i: i32 = 0; i < 4; i = i + 1) {
    if (i >= octaves) { break; }
    sum = sum + amp * vnoise3(p);
    norm = norm + amp;
    p = vec3<f32>(p.x * 0.80 - p.z * 0.60, p.y * 0.80 + p.x * 0.60, p.z * 0.80 - p.y * 0.60) * 2.03 + vec3<f32>(17.1);
    amp = amp * 0.5;
  }
  return sum / max(norm, 1e-4);
}

fn voronoi3(p: vec3<f32>) -> vec2<f32> {
  let n: vec3<f32> = floor(p - vec3<f32>(0.5));
  let f: vec3<f32> = p - n;
  var md1: f32 = 8.0;
  var md2: f32 = 8.0;
  for (var k: i32 = 0; k <= 1; k = k + 1) {
    for (var j: i32 = 0; j <= 1; j = j + 1) {
      for (var i: i32 = 0; i <= 1; i = i + 1) {
        let g: vec3<f32> = vec3<f32>(f32(i), f32(j), f32(k));
        let o: vec3<f32> = hash33(n + g);
        let r: vec3<f32> = g + o - f;
        let d: f32 = dot(r, r);
        if (d < md1) {
          md2 = md1;
          md1 = d;
        } else if (d < md2) {
          md2 = d;
        }
      }
    }
  }
  let f1: f32 = sqrt(md1);
  return vec2<f32>(f1, sqrt(md2) - f1);
}

fn mat_height(tp: vec3<f32>, mat: i32) -> f32 {
  if (mat == 0) {
    let w: f32 = fbm3(tp * 0.55, 2);
    let vein: f32 = pow(1.0 - abs(sin(tp.x * 2.2 + tp.z * 1.4 + w * 5.2)), 4.0);
    let pores: f32 = vnoise3(tp * 6.5);
    return -vein * 0.45 + pores * 0.22;
  } else if (mat == 1) {
    let w: f32 = fbm3(tp * 0.65, 2);
    let dam: f32 = 0.5 + 0.5 * sin(tp.x * 5.0 + w * 7.0);
    let vor: vec2<f32> = voronoi3(tp * 1.6);
    return -vor.x * 0.65 + dam * 0.25;
  } else if (mat == 2) {
    let vor: vec2<f32> = voronoi3(tp * 1.4);
    let edge: f32 = smoothstep(0.12, 0.0, vor.y);
    return vor.x * 0.45 - edge * 0.55;
  } else if (mat == 3) {
    let vor: vec2<f32> = voronoi3(tp * 1.6);
    let cracks: f32 = smoothstep(0.14, 0.01, vor.y);
    let org: f32 = fbm3(tp * 1.3, 2);
    return org * 0.55 - cracks * 0.70;
  }
  let cloud: f32 = fbm3(tp * 0.7, 2);
  let fiber: f32 = vnoise3(tp * 4.2 + vec3<f32>(cloud * 1.5));
  return cloud * 0.50 + fiber * 0.30;
}

fn perturb_3d_normal(tp: vec3<f32>, n: vec3<f32>, mat: i32, strength: f32, fade: f32) -> vec3<f32> {
  let h: f32 = 0.015;
  let h0: f32 = mat_height(tp, mat);
  let gx: f32 = (mat_height(tp + vec3<f32>(h, 0.0, 0.0), mat) - h0) / h;
  let gy: f32 = (mat_height(tp + vec3<f32>(0.0, h, 0.0), mat) - h0) / h;
  let gz: f32 = (mat_height(tp + vec3<f32>(0.0, 0.0, h), mat) - h0) / h;
  let g: vec3<f32> = vec3<f32>(gx, gy, gz);
  let g_tan: vec3<f32> = g - n * dot(g, n);
  return normalize(n - g_tan * (strength * fade));
}

fn calc_3d_sss(p: vec3<f32>, p_df: df3, n_geo: vec3<f32>, nb: vec3<f32>, l_key: vec3<f32>, v: vec3<f32>, sss_scale: f32) -> f32 {
  let l_sss: vec3<f32> = normalize(l_key - n_geo * 0.35);
  let h1: f32 = sss_scale * 0.35;
  let h2: f32 = sss_scale * 0.85;
  let h3: f32 = sss_scale * 1.65;
  var d1: f32;
  var d2: f32;
  var d3: f32;
  if (DEEP_DF32 == 1) {
    d1 = eval_3d_de_df3(df3_add_f3(p_df, l_sss * h1)).d;
    d2 = eval_3d_de_df3(df3_add_f3(p_df, l_sss * h2)).d;
    d3 = eval_3d_de_df3(df3_add_f3(p_df, l_sss * h3)).d;
  } else {
    d1 = eval_3d_de(p + l_sss * h1).d;
    d2 = eval_3d_de(p + l_sss * h2).d;
    d3 = eval_3d_de(p + l_sss * h3).d;
  }
  let trans: f32 = clamp((d1 / max(h1, 1e-6)) * 0.50 + (d2 / max(h2, 1e-6)) * 0.35 + (d3 / max(h3, 1e-6)) * 0.15, 0.0, 1.0);
  let fwd_scatter: f32 = pow(clamp(dot(v, -l_key + nb * 0.4), 0.0, 1.0), 3.0);
  let wrap_diff: f32 = 0.5 + 0.5 * dot(nb, -l_key);
  return trans * (0.35 + 0.65 * wrap_diff + 0.55 * fwd_scatter);
}

@compute @workgroup_size(8, 8)
fn cs_main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let w_u: u32 = u32(params.res_fullRes.x);
  let h_u: u32 = u32(params.res_fullRes.y);
  if (gid.x >= w_u || gid.y >= h_u) { return; }

  let sample_idx: i32 = params.counts0.z;
  let max_steps: i32 = params.counts0.y;
  let palette_id: i32 = params.counts0.w;
  let material_id: i32 = params.counts1.x;
  let flags: i32 = params.counts1.y;

  let frag_x: f32 = f32(gid.x) + 0.5 + params.tile_fov_cone.x;
  let frag_y: f32 = f32(gid.y) + 0.5 + params.tile_fov_cone.y;
  let jit: vec2<f32> = r2_jitter(sample_idx);
  let aspect: f32 = params.res_fullRes.z / params.res_fullRes.w;
  let u: f32 = (2.0 * (frag_x + jit.x) / params.res_fullRes.z - 1.0) * aspect;
  let v: f32 = 1.0 - 2.0 * (frag_y + jit.y) / params.res_fullRes.w;

  var ro: vec3<f32> = params.camPos.xyz;
  var ro_df: df3 = df3(
    df_make(params.camPos.x, params.camPosLo.x),
    df_make(params.camPos.y, params.camPosLo.y),
    df_make(params.camPos.z, params.camPosLo.z)
  );
  let right: vec3<f32> = params.camRight.xyz;
  let up: vec3<f32> = params.camUp.xyz;
  let fwd: vec3<f32> = params.camFwd.xyz;
  let fov_tan: f32 = params.tile_fov_cone.z;
  let pixel_cone: f32 = params.tile_fov_cone.w;
  let max_dist: f32 = params.camPosLo.w;
  let detail_scale: f32 = params.camRight.w;
  let near_t: f32 = params.camUp.w;
  let cam_de: f32 = params.camFwd.w;
  let focus_dist: f32 = params.dof_glow.x;
  let dof_aperture: f32 = params.dof_glow.y;
  let glow_strength: f32 = params.dof_glow.z;

  var rd: vec3<f32> = normalize(fwd + (u * fov_tan) * right + (v * fov_tan) * up);

  if (sample_idx > 0 && (flags & FLAG_ENABLE_DOF) != 0 && dof_aperture > 1e-9) {
    let pix_hash: u32 = (u32(frag_x) * 73856093u) ^ (u32(frag_y) * 19349663u);
    let lens: vec2<f32> = r2_disk(u32(sample_idx) + pix_hash) * dof_aperture;
    let lens_off: vec3<f32> = right * lens.x + up * lens.y;
    let focus_t: f32 = max(focus_dist, cam_de * 0.6);
    let focus_delta: vec3<f32> = rd * focus_t - lens_off;
    ro = ro + lens_off;
    if (DEEP_DF32 == 1) {
      ro_df = df3_add_f3(ro_df, lens_off);
    }
    rd = normalize(focus_delta);
  }

  let cone_mult: f32 = mix(0.40, 0.16, min(1.0, f32(sample_idx) / 16.0));
  var min_eps: f32 = 1.5e-7;
  if (DEEP_DF32 == 1) { min_eps = 1e-11; }

  let bound_r: f32 = bound_radius_3d_gpu();
  let b: f32 = dot(ro, rd);
  let c_sph: f32 = dot(ro, ro) - bound_r * bound_r;
  let disc: f32 = b * b - c_sph;

  var hit: bool = false;
  var t: f32 = 0.0;
  var hit_trap: vec3<f32> = vec3<f32>(0.0);
  var vol_glow: f32 = 0.0;

  if (disc >= 0.0) {
    let sqrt_d: f32 = sqrt(disc);
    let t_min: f32 = max(near_t, -b - sqrt_d);
    let t_max: f32 = min(max_dist, -b + sqrt_d);

    if (t_max > t_min) {
      t = t_min;
      var omega: f32 = 1.22;
      if (DEEP_DF32 == 1) { omega = 1.12; }
      if (FRACTAL_TYPE >= 14) { omega = 1.0; }
      let step_scale: f32 = step_scale_3d_gpu();
      var prev_d: f32 = 0.0;
      var step_len: f32 = 0.0;
      let glow_scale: f32 = max(cam_de * 0.25, 1e-5);

      for (var i: i32 = 0; i < max_steps && t < t_max; i = i + 1) {
        var de_res: DEHit;
        if (DEEP_DF32 == 1) {
          de_res = eval_3d_de_df3(df3_add_f3(ro_df, rd * t));
        } else {
          de_res = eval_3d_de(ro + rd * t);
        }
        var d: f32 = de_res.d;
        hit_trap = de_res.trap;

        if (omega > 1.0 && d + prev_d < step_len) {
          t = t - step_len * (omega - 1.0) / omega;
          omega = 1.0;
          if (DEEP_DF32 == 1) {
            de_res = eval_3d_de_df3(df3_add_f3(ro_df, rd * t));
          } else {
            de_res = eval_3d_de(ro + rd * t);
          }
          d = de_res.d;
          hit_trap = de_res.trap;
        }

        let gx: f32 = max(d, 0.0) / max(glow_scale, t * 0.06);
        vol_glow = vol_glow + 1.0 / (1.0 + gx * gx);

        let surf_eps: f32 = max(min_eps, t * pixel_cone * cone_mult * detail_scale);
        if (d < surf_eps) {
          hit = true;
          break;
        }

        prev_d = d;
        if (FRACTAL_TYPE >= 14) {
          step_len = d * step_scale;
        } else {
          step_len = d * omega;
        }
        t = t + step_len;
      }
    }
  }

  let bg: vec3<f32> = background_3d(rd, palette_id);
  var rgb: vec3<f32> = bg;
  let glow_norm: f32 = clamp(vol_glow / f32(max(max_steps, 1)), 0.0, 1.0);

  if (hit) {
    let pos: vec3<f32> = ro + rd * t;
    var pos_df: df3 = ro_df;
    if (DEEP_DF32 == 1) { pos_df = df3_add_f3(ro_df, rd * t); }
    let eps: f32 = max(min_eps, t * pixel_cone * (cone_mult * 1.45) * detail_scale);
    let N: vec3<f32> = calc_3d_normal(pos, pos_df, eps);
    let V: vec3<f32> = -rd;

    let L_key: vec3<f32> = normalize(0.55 * normalize(vec3<f32>(0.62, 0.72, 0.32)) + 0.45 * normalize(V + 0.35 * up + 0.25 * right));
    let L_fill: vec3<f32> = normalize(-0.6 * right + 0.4 * up - 0.5 * fwd);
    let H_key: vec3<f32> = normalize(L_key + V);

    let ao_scale: f32 = clamp(t * 0.32, eps * 5.0, 0.85);
    let ao: f32 = calc_3d_ao(pos, pos_df, N, ao_scale);
    let sh_max: f32 = clamp(t * 4.5, eps * 90.0, 4.5);
    let sh_ro: vec3<f32> = pos + N * (eps * 3.5);
    var sh_ro_df: df3 = ro_df;
    if (DEEP_DF32 == 1) { sh_ro_df = df3_add_f3(pos_df, N * (eps * 3.5)); }
    let sh: f32 = calc_3d_soft_shadow(sh_ro, sh_ro_df, L_key, max(eps * 4.5, min_eps * 8.0), sh_max, 10.0);

    var albedo: vec3<f32> = palette_3d_albedo(hit_trap, palette_id);
    let N_geo: vec3<f32> = N;
    let hiq: bool = detail_scale <= 1.05;
    var oct: i32 = 1;
    if (hiq) { oct = 4; }
    let tex_scale: f32 = clamp(2.6 / max(cam_de, 0.025), 3.0, 220.0);
    let tp: vec3<f32> = pos * tex_scale;
    let bump_fade: f32 = clamp(1.0 - eps * tex_scale * 2.2, 0.0, 1.0);

    let mat: i32 = ((material_id % 5) + 5) % 5;
    var bump_strength: f32 = 0.085;
    if (mat == 1) { bump_strength = 0.14; }
    else if (mat == 2) { bump_strength = 0.13; }
    else if (mat == 3) { bump_strength = 0.11; }
    else if (mat == 4) { bump_strength = 0.065; }

    var Nb: vec3<f32> = N_geo;
    if (hiq && bump_fade > 0.02) {
      Nb = perturb_3d_normal(tp, N_geo, mat, bump_strength, bump_fade);
    }

    let ndl: f32 = max(dot(Nb, L_key), 0.0);
    let ndv: f32 = max(dot(Nb, V), 0.0);
    let ndh: f32 = max(dot(Nb, H_key), 0.0);

    var rough: f32 = 0.26;
    var metallic: f32 = 0.08;
    var refl_amt: f32 = 0.14;
    var emissive: vec3<f32> = vec3<f32>(0.0);
    var spec_tint: vec3<f32> = vec3<f32>(1.0);
    var sss_term: vec3<f32> = vec3<f32>(0.0);

    if (mat == 0) {
      let warp: f32 = fbm3(tp * 0.55, oct);
      let vein: f32 = pow(1.0 - abs(sin(tp.x * 2.2 + tp.z * 1.4 + warp * 5.2)), 6.0);
      var speckle: f32 = 0.0;
      if (hiq) { speckle = (vnoise3(tp * 8.0) - 0.5) * 0.06; }
      albedo = max(mix(albedo * 0.92 + vec3<f32>(0.14), albedo * 0.28 + vec3<f32>(0.06, 0.08, 0.12), vein * 0.72) + vec3<f32>(speckle), vec3<f32>(0.0));
      rough = mix(0.14, 0.36, vein);
      metallic = 0.04;
      refl_amt = 0.26;
      if (hiq) {
        let sss_scale: f32 = clamp(t * 0.24, eps * 8.0, 0.55);
        let sss: f32 = calc_3d_sss(pos, pos_df, N_geo, Nb, L_key, V, sss_scale);
        let warm_sss: vec3<f32> = mix(vec3<f32>(1.0, 0.86, 0.72), albedo * 1.2 + vec3<f32>(0.25, 0.20, 0.14), 0.45);
        sss_term = warm_sss * (sss * 0.22);
      }
    } else if (mat == 1) {
      let warp: f32 = fbm3(tp * 0.65, oct);
      let damascus: f32 = 0.5 + 0.5 * sin(tp.x * 5.0 + warp * 7.0);
      var vor: vec2<f32> = vec2<f32>(0.35, 0.25);
      if (hiq) { vor = voronoi3(tp * 1.6); }
      let ridge: f32 = smoothstep(0.16, 0.74, hit_trap.x) * (0.78 + 0.22 * damascus);
      let gold_col: vec3<f32> = vec3<f32>(0.98, 0.76, 0.32) * (0.86 + 0.18 * (1.0 - vor.x) + 0.08 * damascus);
      let obs_col: vec3<f32> = vec3<f32>(0.04, 0.045, 0.06);
      albedo = mix(obs_col, gold_col, ridge);
      rough = mix(0.11, 0.29, vor.x * 0.6 + 0.4 * (1.0 - ridge));
      metallic = mix(0.58, 0.95, ridge);
      refl_amt = 0.56;
      spec_tint = mix(vec3<f32>(0.90, 0.95, 1.0), albedo, metallic);
    } else if (mat == 2) {
      var vor: vec2<f32> = vec2<f32>(0.35, 0.25);
      var fbm_lo: f32 = fbm3(tp * 0.9, 1);
      if (hiq) {
        vor = voronoi3(tp * 1.4);
        fbm_lo = fbm3(tp * 0.9, 4);
      }
      let thin_film: f32 = (1.0 - ndv) * 4.5 + hit_trap.x * 2.4 + vor.x * 2.6 + fbm_lo * 1.2;
      let irid: vec3<f32> = oklchToLinearP3(0.76, 0.18, thin_film);
      let facet_edge: f32 = smoothstep(0.12, 0.0, vor.y);
      albedo = mix(albedo, irid, 0.60);
      rough = mix(0.09, 0.22, vor.x);
      metallic = 0.26;
      refl_amt = 0.48;
      spec_tint = mix(vec3<f32>(1.0), irid, 0.50) + vec3<f32>(0.25) * facet_edge;
      emissive = irid * (0.14 * (1.0 - ao) + 0.14 * pow(1.0 - ndv, 2.5) + 0.22 * facet_edge);
    } else if (mat == 3) {
      let warp: f32 = fbm3(tp * 0.7, oct);
      var vor: vec2<f32> = vec2<f32>(0.35, 0.25);
      if (hiq) { vor = voronoi3(tp * 1.6); }
      let cracks: f32 = smoothstep(0.14, 0.01, vor.y);
      let vein: f32 = max(smoothstep(0.32, 0.04, hit_trap.y) * smoothstep(0.15, 0.85, hit_trap.z), cracks * smoothstep(0.25, 0.85, ao));
      let vein_col: vec3<f32> = oklchToLinearP3(0.84, 0.23, 3.0 + hit_trap.x * 3.2 + warp * 1.4);
      albedo = albedo * 0.18 + vec3<f32>(0.015);
      rough = mix(0.16, 0.34, 1.0 - cracks);
      metallic = 0.16;
      refl_amt = 0.30;
      emissive = vein_col * (vein * 2.75);
    } else {
      let cloud: f32 = fbm3(tp * 0.7, oct);
      let jade_base: vec3<f32> = mix(vec3<f32>(0.07, 0.36, 0.24), albedo * vec3<f32>(0.55, 1.15, 0.85), 0.38);
      albedo = mix(jade_base * 0.82, jade_base * 1.18, cloud);
      rough = mix(0.13, 0.26, cloud);
      metallic = 0.05;
      refl_amt = 0.36;
      if (hiq) {
        let sss_scale: f32 = clamp(t * 0.24, eps * 8.0, 0.55);
        let sss: f32 = calc_3d_sss(pos, pos_df, N_geo, Nb, L_key, V, sss_scale);
        let fwd_scatter: f32 = pow(clamp(dot(V, -L_key + Nb * 0.4), 0.0, 1.0), 3.0);
        let sss_col: vec3<f32> = mix(vec3<f32>(0.18, 0.92, 0.56), albedo * 1.35 + vec3<f32>(0.12, 0.45, 0.25), 0.35);
        sss_term = sss_col * sss * (0.75 + 1.45 * fwd_scatter);
      }
    }

    let a2: f32 = rough * rough * rough * rough;
    let denom_ggx: f32 = ndh * ndh * (a2 - 1.0) + 1.0;
    let D_ggx: f32 = a2 / max(3.14159265 * denom_ggx * denom_ggx, 1e-5);
    let F0: vec3<f32> = mix(vec3<f32>(0.045), albedo, metallic);
    let F: vec3<f32> = F0 + (vec3<f32>(1.0) - F0) * pow(1.0 - ndv, 5.0);
    let spec: vec3<f32> = spec_tint * (D_ggx * F * ndl * 0.45);

    let key_col: vec3<f32> = vec3<f32>(1.25, 1.15, 1.02);
    let fill_col: vec3<f32> = vec3<f32>(0.32, 0.48, 0.78);
    let rim_col: vec3<f32> = vec3<f32>(0.55, 0.76, 1.05);

    let diff_col: vec3<f32> = albedo * (1.0 - 0.75 * metallic);
    var lit: vec3<f32> = diff_col * (key_col * (ndl * (0.24 + 0.76 * sh) * (0.58 + 0.42 * ao) * 1.25)
                                   + fill_col * (max(dot(Nb, L_fill), 0.0) * 0.54 * ao)
                                   + vec3<f32>(0.26, 0.30, 0.38) * ((0.5 + 0.5 * Nb.y) * ao))
                       + key_col * (spec * (0.30 + 0.70 * sh) * (0.45 + 0.55 * ao))
                       + rim_col * (pow(1.0 - ndv, 3.0) * ao * 0.44)
                       + emissive
                       + sss_term;

    if ((flags & FLAG_ENABLE_REFL) != 0 && refl_amt > 0.08 && hiq) {
      var R: vec3<f32> = reflect(-V, Nb);
      if (dot(R, N_geo) < 0.05) {
        R = normalize(R - N_geo * (dot(R, N_geo) - 0.05));
      }
      let env: vec3<f32> = background_3d(R, palette_id) * 1.6;
      var rt: f32 = max(eps * 6.0, min_eps * 16.0);
      let r_max: f32 = min(bound_r * 1.5, max(t * 2.5, 0.5));
      var rhit: bool = false;
      var rtrap: vec3<f32> = vec3<f32>(0.0);
      for (var ri: i32 = 0; ri < 44 && rt < r_max; ri = ri + 1) {
        var r_res: DEHit;
        if (DEEP_DF32 == 1) {
          r_res = eval_3d_de_df3(df3_add_f3(pos_df, R * rt));
        } else {
          r_res = eval_3d_de(pos + R * rt);
        }
        rtrap = r_res.trap;
        if (r_res.d < max(eps * 2.0, rt * pixel_cone * 1.2)) {
          rhit = true;
          break;
        }
        rt = rt + r_res.d * 1.15;
      }
      var refl_col: vec3<f32> = env;
      if (rhit) {
        refl_col = palette_3d_albedo(rtrap, palette_id) * (0.45 + 0.55 * ao);
      }
      lit = lit + refl_col * F * refl_amt;
    }

    let glow_tint: vec3<f32> = mix(vec3<f32>(0.22, 0.52, 0.88), albedo, 0.45);
    lit = lit + glow_tint * (glow_norm * glow_strength * 0.28);

    let fog_scale: f32 = max(cam_de * 6.5, bound_r * 0.45);
    let fog: f32 = 1.0 - exp(-0.075 * (t / fog_scale) * (t / fog_scale));
    rgb = mix(lit, bg, clamp(fog, 0.0, 0.80));
  } else {
    rgb = rgb + vec3<f32>(0.18, 0.36, 0.65) * (glow_norm * glow_strength * 0.38);
  }

  var out_lin: vec3<f32> = rgb;
  if (sample_idx > 0) {
    let prev: vec3<f32> = textureLoad(prevAccumTex, vec2<i32>(gid.xy), 0).rgb;
    let inv_n: f32 = 1.0 / f32(sample_idx + 1);
    out_lin = mix(prev, rgb, inv_n);
  }
  textureStore(outAccumTex, vec2<i32>(gid.xy), vec4<f32>(out_lin, 1.0));
}
`;
}
export const BLOOM_COMPUTE_WGSL = `
struct BloomParams {
  dstSize_thresh_knee: vec4<f32>,
  flags_pad: vec4<i32>,
};

@group(0) @binding(0) var<uniform> params: BloomParams;
@group(0) @binding(1) var srcTex: texture_2d<f32>;
@group(0) @binding(2) var srcSampler: sampler;
@group(0) @binding(3) var outTex: texture_storage_2d<rgba16float, write>;

fn gauss_weight(k: i32) -> f32 {
  if (k == 0) { return 0.2270270; }
  if (k == 1) { return 0.1945946; }
  if (k == 2) { return 0.1216216; }
  if (k == 3) { return 0.0540541; }
  return 0.0162162;
}

@compute @workgroup_size(8, 8)
fn cs_main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let dst_w: u32 = u32(params.dstSize_thresh_knee.x);
  let dst_h: u32 = u32(params.dstSize_thresh_knee.y);
  if (gid.x >= dst_w || gid.y >= dst_h) { return; }

  let inv_dst: vec2<f32> = 1.0 / params.dstSize_thresh_knee.xy;
  let uv: vec2<f32> = (vec2<f32>(gid.xy) + vec2<f32>(0.5)) * inv_dst;
  let threshold: f32 = params.dstSize_thresh_knee.z;
  let knee: f32 = params.dstSize_thresh_knee.w;
  let horiz: bool = (params.flags_pad.x != 0);

  var acc: vec3<f32> = vec3<f32>(0.0);
  for (var i: i32 = -4; i <= 4; i = i + 1) {
    var off: vec2<f32> = vec2<f32>(0.0, f32(i) * inv_dst.y * 1.4);
    if (horiz) {
      off = vec2<f32>(f32(i) * inv_dst.x * 1.4, 0.0);
    }
    let samp_uv: vec2<f32> = clamp(uv + off, vec2<f32>(0.0), vec2<f32>(1.0));
    var c: vec3<f32> = max(textureSampleLevel(srcTex, srcSampler, samp_uv, 0.0).rgb, vec3<f32>(0.0));
    if (horiz) {
      let lum: f32 = max(c.r, max(c.g, c.b));
      var soft: f32 = clamp(lum - threshold + knee, 0.0, 2.0 * knee);
      soft = (soft * soft) / max(4.0 * knee, 1e-4);
      let contrib: f32 = max(soft, lum - threshold) / max(lum, 1e-4);
      c = c * clamp(contrib, 0.0, 4.0);
    }
    acc = acc + c * gauss_weight(abs(i));
  }
  textureStore(outTex, vec2<i32>(gid.xy), vec4<f32>(acc, 1.0));
}
`;
export const POST_RENDER_WGSL = `
const FLAG_ENABLE_BLOOM: i32 = 8;

struct PostParams {
  sizes: vec4<f32>,
  tone: vec4<f32>,
  flagsVec: vec4<i32>,
};

@group(0) @binding(0) var<uniform> params: PostParams;
@group(0) @binding(1) var srcTex: texture_2d<f32>;
@group(0) @binding(2) var bloomTex: texture_2d<f32>;
@group(0) @binding(3) var linSampler: sampler;

struct VertexOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VertexOut {
  var p: vec2<f32> = vec2<f32>(-1.0, -1.0);
  if (vid == 1u) {
    p = vec2<f32>(3.0, -1.0);
  } else if (vid == 2u) {
    p = vec2<f32>(-1.0, 3.0);
  }
  var out: VertexOut;
  out.pos = vec4<f32>(p, 0.0, 1.0);
  out.uv = vec2<f32>(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

fn agx_default_contrast_approx(x: vec3<f32>) -> vec3<f32> {
  let x2: vec3<f32> = x * x;
  let x4: vec3<f32> = x2 * x2;
  return 15.5 * x4 * x2
       - 40.14 * x4 * x
       + 31.96 * x4
       - 6.868 * x2 * x
       + 0.4298 * x2
       + 0.1191 * x
       - 0.00232;
}

fn agx_filmic_sdr(col: vec3<f32>) -> vec3<f32> {
  let agx_mat: mat3x3<f32> = mat3x3<f32>(
    vec3<f32>(0.842479062253094, 0.0423282422610123, 0.0423756549057051),
    vec3<f32>(0.0784335999999992, 0.878468636469772, 0.0784336),
    vec3<f32>(0.0792237451477643, 0.0791661274605434, 0.879142973793104)
  );
  let agx_mat_inv: mat3x3<f32> = mat3x3<f32>(
    vec3<f32>( 1.19687900512017,   -0.0528968517574562, -0.0529716355144438),
    vec3<f32>(-0.0980208811401368,  1.15190312990417,   -0.0980434501171241),
    vec3<f32>(-0.0990297440797205, -0.0989611768448433,  1.15107367264116)
  );

  var v: vec3<f32> = max(col, vec3<f32>(0.0));
  v = agx_mat * v;
  v = clamp(log2(max(v, vec3<f32>(1e-7))), vec3<f32>(-12.47393), vec3<f32>(4.026069));
  v = (v - vec3<f32>(-12.47393)) / (4.026069 - (-12.47393));
  v = agx_default_contrast_approx(v);
  v = agx_mat_inv * v;
  v = pow(clamp(v, vec3<f32>(0.0), vec3<f32>(1.0)), vec3<f32>(1.28));
  let luma: f32 = dot(v, vec3<f32>(0.22897, 0.69174, 0.07929));
  v = mix(vec3<f32>(luma), v, 1.22);
  return clamp(v, vec3<f32>(0.0), vec3<f32>(1.0));
}

fn sample_catmull_rom_5tap(uv: vec2<f32>, tex_size: vec2<f32>) -> vec3<f32> {
  let pos: vec2<f32> = uv * tex_size;
  let tc1: vec2<f32> = floor(pos - vec2<f32>(0.5)) + vec2<f32>(0.5);
  let f: vec2<f32> = pos - tc1;
  let f2: vec2<f32> = f * f;
  let f3: vec2<f32> = f2 * f;

  let w0: vec2<f32> = f2 - 0.5 * (f3 + f);
  let w1: vec2<f32> = 1.5 * f3 - 2.5 * f2 + vec2<f32>(1.0);
  let w3: vec2<f32> = 0.5 * (f3 - f2);
  let w2: vec2<f32> = vec2<f32>(1.0) - w0 - w1 - w3;

  let w12: vec2<f32> = w1 + w2;
  let inv_sz: vec2<f32> = vec2<f32>(1.0) / tex_size;
  let tc0: vec2<f32> = (tc1 - vec2<f32>(1.0)) * inv_sz;
  let tc3: vec2<f32> = (tc1 + vec2<f32>(2.0)) * inv_sz;
  let tc12: vec2<f32> = (tc1 + w2 / max(w12, vec2<f32>(1e-5))) * inv_sz;

  var r: vec3<f32> = vec3<f32>(0.0);
  r = r + textureSampleLevel(srcTex, linSampler, clamp(vec2<f32>(tc12.x, tc0.y),  vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb * (w12.x * w0.y);
  r = r + textureSampleLevel(srcTex, linSampler, clamp(vec2<f32>(tc0.x,  tc12.y), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb * (w0.x  * w12.y);
  r = r + textureSampleLevel(srcTex, linSampler, clamp(vec2<f32>(tc12.x, tc12.y), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb * (w12.x * w12.y);
  r = r + textureSampleLevel(srcTex, linSampler, clamp(vec2<f32>(tc3.x,  tc12.y), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb * (w3.x  * w12.y);
  r = r + textureSampleLevel(srcTex, linSampler, clamp(vec2<f32>(tc12.x, tc3.y),  vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb * (w12.x * w3.y);
  let wsum: f32 = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  return max(r / max(wsum, 1e-5), vec3<f32>(0.0));
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
  let src_size: vec2<f32> = params.sizes.xy;
  let dst_size: vec2<f32> = params.sizes.zw;
  let exposure: f32 = params.tone.x;
  let bloom_strength: f32 = params.tone.y;
  let cas_strength: f32 = params.tone.z;
  let flags: i32 = params.flagsVec.x;

  let uv: vec2<f32> = clamp(in.uv, vec2<f32>(0.0), vec2<f32>(1.0));
  var col: vec3<f32>;

  if (src_size.x < dst_size.x || src_size.y < dst_size.y) {
    col = sample_catmull_rom_5tap(uv, src_size);
    if (cas_strength > 0.001) {
      let step_uv: vec2<f32> = vec2<f32>(1.0) / src_size;
      let n: vec3<f32>  = textureSampleLevel(srcTex, linSampler, clamp(uv + vec2<f32>(0.0, -step_uv.y), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb;
      let so: vec3<f32> = textureSampleLevel(srcTex, linSampler, clamp(uv + vec2<f32>(0.0,  step_uv.y), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb;
      let e: vec3<f32>  = textureSampleLevel(srcTex, linSampler, clamp(uv + vec2<f32>( step_uv.x, 0.0), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb;
      let w: vec3<f32>  = textureSampleLevel(srcTex, linSampler, clamp(uv + vec2<f32>(-step_uv.x, 0.0), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb;
      let mn: vec3<f32> = min(col, min(min(n, so), min(e, w)));
      let mx: vec3<f32> = max(col, max(max(n, so), max(e, w)));
      let amp: vec3<f32> = sqrt(clamp(min(mn, max(vec3<f32>(0.0), vec3<f32>(1.0) - mx)) / max(mx, vec3<f32>(1e-4)), vec3<f32>(0.0), vec3<f32>(1.0)));
      let weight: vec3<f32> = amp * (-0.125 * cas_strength);
      col = max((col + (n + so + e + w) * weight) / (vec3<f32>(1.0) + 4.0 * weight), vec3<f32>(0.0));
    }
  } else {
    let px: vec2<i32> = clamp(vec2<i32>(in.pos.xy), vec2<i32>(0), vec2<i32>(src_size) - vec2<i32>(1));
    col = textureLoad(srcTex, px, 0).rgb;
    if (cas_strength > 0.001) {
      let max_x: i32 = i32(src_size.x) - 1;
      let max_y: i32 = i32(src_size.y) - 1;
      let n: vec3<f32>  = textureLoad(srcTex, vec2<i32>(px.x, max(px.y - 1, 0)), 0).rgb;
      let so: vec3<f32> = textureLoad(srcTex, vec2<i32>(px.x, min(px.y + 1, max_y)), 0).rgb;
      let e: vec3<f32>  = textureLoad(srcTex, vec2<i32>(min(px.x + 1, max_x), px.y), 0).rgb;
      let w: vec3<f32>  = textureLoad(srcTex, vec2<i32>(max(px.x - 1, 0), px.y), 0).rgb;
      let mn: vec3<f32> = min(col, min(min(n, so), min(e, w)));
      let mx: vec3<f32> = max(col, max(max(n, so), max(e, w)));
      let amp: vec3<f32> = sqrt(clamp(min(mn, max(vec3<f32>(0.0), vec3<f32>(1.5) - mx)) / max(mx, vec3<f32>(1e-4)), vec3<f32>(0.0), vec3<f32>(1.0)));
      let weight: vec3<f32> = amp * (-0.08 * cas_strength);
      col = max((col + (n + so + e + w) * weight) / (vec3<f32>(1.0) + 4.0 * weight), vec3<f32>(0.0));
    }
  }

  if ((flags & FLAG_ENABLE_BLOOM) != 0 && bloom_strength > 0.001) {
    let bloom: vec3<f32> = textureSampleLevel(bloomTex, linSampler, uv, 0.0).rgb;
    col = col + bloom * bloom_strength;
  }

  let oetf: vec3<f32> = agx_filmic_sdr(max(col * exposure, vec3<f32>(0.0)));
  return vec4<f32>(oetf, 1.0);
}
`;
