'use strict';
import{ getExtra3DGLSL} from './webgl_extra_3d.8ad67fd0.js';
export const VERT_SRC = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
    vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
    gl_Position = vec4(pos, 0.0, 1.0);
    vUv = pos * 0.5 + 0.5;
}
`;
const SHARED_DF_GLSL = `
struct df {
    float hi;
    float lo;
};

struct df3 {
    df x;
    df y;
    df z;
};

df df_make(float hi, float lo) { return df(hi, lo); }
df df_make1(float hi) { return df(hi, 0.0); }

df df_quick_two_sum(float a, float b) {
    float s = a + b;
    float e = b - (s - a);
    return df(s, e);
}

df df_two_sum(float a, float b) {
    float s = a + b;
    float bb = s - a;
    float e = (a - (s - bb)) + (b - bb);
    return df(s, e);
}

df df_two_prod(float a, float b) {
    float p = a * b;
    const float SPLIT = 4097.0;
    float ca = SPLIT * a;
    float a_hi = ca - (ca - a);
    float a_lo = a - a_hi;
    float cb = SPLIT * b;
    float b_hi = cb - (cb - b);
    float b_lo = b - b_hi;
    float e = ((a_hi * b_hi - p) + a_hi * b_lo + a_lo * b_hi) + a_lo * b_lo;
    return df(p, e);
}

df df_add(df a, df b) {
    df s = df_two_sum(a.hi, b.hi);
    s.lo += a.lo + b.lo;
    return df_quick_two_sum(s.hi, s.lo);
}

df df_sub(df a, df b) {
    return df_add(a, df(-b.hi, -b.lo));
}

df df_neg(df a) { return df(-a.hi, -a.lo); }
df df_abs(df a) {
    if (a.hi < 0.0 || (a.hi == 0.0 && a.lo < 0.0)) return df_neg(a);
    return a;
}

df df_mul(df a, df b) {
    df p = df_two_prod(a.hi, b.hi);
    p.lo += a.hi * b.lo + a.lo * b.hi;
    return df_quick_two_sum(p.hi, p.lo);
}

df df_mul_f(df a, float b) {
    df p = df_two_prod(a.hi, b);
    p.lo += a.lo * b;
    return df_quick_two_sum(p.hi, p.lo);
}

df df_sqr(df a) {
    df p = df_two_prod(a.hi, a.hi);
    p.lo += 2.0 * a.hi * a.lo;
    return df_quick_two_sum(p.hi, p.lo);
}

df df_div(df a, df b) {
    float q1 = a.hi / b.hi;
    df r = df_sub(a, df_mul_f(b, q1));
    float q2 = r.hi / b.hi;
    return df_quick_two_sum(q1, q2);
}

df df_sqrt(df a) {
    if (a.hi <= 0.0) return df(0.0, 0.0);
    float xn = sqrt(a.hi);
    df sq = df_two_prod(xn, xn);
    df diff = df_sub(a, sq);
    float corr = diff.hi / (2.0 * xn);
    return df_quick_two_sum(xn, corr);
}

bool df_lt(df a, df b) { return (a.hi < b.hi) || (a.hi == b.hi && a.lo < b.lo); }

df df_clamp(df v, float lo_v, float hi_v) {
    if (v.hi < lo_v) return df(lo_v, 0.0);
    if (v.hi > hi_v) return df(hi_v, 0.0);
    return v;
}

float df_to_f(df a) { return a.hi + a.lo; }
`;
const SHARED_PALETTE_GLSL = `
bool is_finite(float x) {
    return !isnan(x) && !isinf(x);
}

vec2 r2_jitter(int sample_index) {
    if (sample_index <= 0) return vec2(0.0, 0.0);
    float s = float(sample_index);
    return vec2(fract(0.5 + s * 0.7548776662) - 0.5,
                fract(0.5 + s * 0.5698402910) - 0.5);
}

vec3 oklchToLinearP3(float L, float C, float h_rad) {
    float a = C * cos(h_rad);
    float b = C * sin(h_rad);

    float l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    float m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    float s_ = L - 0.0894841775 * a - 1.2914855480 * b;

    float l = l_ * l_ * l_;
    float m = m_ * m_ * m_;
    float s = s_ * s_ * s_;

    vec3 lin_srgb = vec3(
         4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    );

    vec3 lin_p3 = vec3(
        0.8224621 * lin_srgb.r + 0.1775380 * lin_srgb.g,
        0.0331941 * lin_srgb.r + 0.9668058 * lin_srgb.g,
        0.0170827 * lin_srgb.r + 0.0723974 * lin_srgb.g + 0.9105199 * lin_srgb.b
    );

    return max(lin_p3, vec3(0.0));
}

void eval_palette_lch(float phase, int palette_id, out float L, out float C, out float H) {
    int pal = palette_id & 7;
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
}
`;
export function build2DFragmentSource(fractalType, useScaled){
return `#version 300 es
precision highp float;
precision highp int;

#define FRACTAL_TYPE ${fractalType}
#define USE_SCALED ${useScaled ? 1 : 0}

#define FLAG_RELIEF_2D  1
#define FLAG_DISABLE_DE 32

uniform sampler2D uPrevAccum;
uniform sampler2D uOrbitTex;
uniform vec2 uRes;
uniform vec2 uFullRes;
uniform vec2 uTileOffset;
uniform int uMaxIter;
uniform int uSampleIndex;
uniform int uPaletteId;
uniform int uFlags;
uniform int uRefLen;
uniform int uCritOffset;
uniform int uCritLen;
uniform float uLog2Px;
uniform float uPxSizeF;
uniform vec2 uViewOffsetF;
uniform vec2 uViewOffsetM;
uniform ivec2 uViewOffsetE;
uniform float uPxSizeM;
uniform int uPxSizeE;
uniform vec2 uRefCF;
uniform vec2 uParam;
uniform vec4 uCenterDF;
uniform vec2 uPxDF;

out vec4 fragColor;

${SHARED_DF_GLSL}
${SHARED_PALETTE_GLSL}

struct FloatExp {
    float m;
    int e;
};

struct FloatExp2 {
    FloatExp re;
    FloatExp im;
};

bool is_jac_2d() {
    return (FRACTAL_TYPE == 2 || FRACTAL_TYPE == 3 || FRACTAL_TYPE == 4 || FRACTAL_TYPE == 5);
}

float im_sign_2d() {
    return (FRACTAL_TYPE == 2 || FRACTAL_TYPE == 5) ? -1.0 : 1.0;
}

vec2 fetch_orbit(int idx) {
    return texelFetch(uOrbitTex, ivec2(idx & 1023, idx >> 10), 0).rg;
}

vec2 cmul(vec2 a, vec2 b) {
    return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

vec2 cdiv_unit(vec2 z, vec2 w) {
    float w2 = dot(w, w);
    if (w2 <= 1e-30) return vec2(0.0, 0.0);
    vec2 u = vec2(z.x * w.x + z.y * w.y, z.y * w.x - z.x * w.y);
    float len = length(u);
    return (len > 1e-12) ? (u / len) : vec2(0.0, 0.0);
}

float pow2_i(int k) {
    if (k < -126) return 0.0;
    if (k > 127) return uintBitsToFloat(0x7F800000u);
    return uintBitsToFloat(uint(127 + k) << 23u);
}

float pow2_neg(int k) {
    return (k < -126) ? 0.0 : uintBitsToFloat(uint(127 + k) << 23u);
}

int f32_exp_ceil(float x) {
    uint eb = (floatBitsToUint(x) >> 23u) & 0xFFu;
    return (eb == 0u) ? -1000000000 : (int(eb) - 126);
}

FloatExp fe_norm(float m, int e) {
    uint u = floatBitsToUint(m);
    uint exp_bits = (u >> 23u) & 0xFFu;
    if (exp_bits == 0u || exp_bits == 0xFFu) {
        return FloatExp(0.0, 0);
    }
    int de = int(exp_bits) - 126;
    float nm = uintBitsToFloat((u & 0x807FFFFFu) | 0x3F000000u);
    return FloatExp(nm, e + de);
}

FloatExp fe_add(FloatExp a, FloatExp b) {
    if (a.m == 0.0) return b;
    if (b.m == 0.0) return a;
    int diff = a.e - b.e;
    if (diff >= 0) {
        if (diff > 26) return a;
        return fe_norm(a.m + b.m * pow2_neg(-diff), a.e);
    } else {
        if (diff < -26) return b;
        return fe_norm(b.m + a.m * pow2_neg(diff), b.e);
    }
}

FloatExp fe_mul(FloatExp a, FloatExp b) {
    return fe_norm(a.m * b.m, a.e + b.e);
}

void fe2_to_scaled(FloatExp2 v, out vec2 m, out int e) {
    bool rz = (v.re.m == 0.0);
    bool iz = (v.im.m == 0.0);
    if (rz && iz) {
        m = vec2(0.0);
        e = 0;
        return;
    }
    e = rz ? v.im.e : (iz ? v.re.e : max(v.re.e, v.im.e));
    int dr = v.re.e - e;
    int di = v.im.e - e;
    m = vec2(
        (rz || dr < -30) ? 0.0 : (v.re.m * pow2_neg(dr)),
        (iz || di < -30) ? 0.0 : (v.im.m * pow2_neg(di))
    );
}

void rescale_f2(inout vec2 v, inout int e) {
    float m = max(abs(v.x), abs(v.y));
    uint eb = (floatBitsToUint(m) >> 23u) & 0xFFu;
    if (eb == 0u || eb == 0xFFu) {
        v = vec2(0.0);
        e = 0;
        return;
    }
    int de = clamp(int(eb) - 127, -125, 125);
    v *= uintBitsToFloat(uint(127 - de) << 23u);
    e += de;
}

void rescale_f2_floor(inout vec2 v, inout int e, int min_e) {
    float m = max(abs(v.x), abs(v.y));
    uint eb = (floatBitsToUint(m) >> 23u) & 0xFFu;
    if (eb == 0u || eb == 0xFFu) {
        v = vec2(0.0);
        e = min_e;
        return;
    }
    int de = clamp(int(eb) - 127, -125, 125);
    int ne = e + de;
    if (ne < min_e) {
        de = min_e - e;
        if (de > 125) {
            v = vec2(0.0);
            e = min_e;
            return;
        }
        ne = min_e;
    }
    v *= uintBitsToFloat(uint(127 - de) << 23u);
    e = ne;
}

void rescale_f4_floor(inout vec4 v, inout int e, int min_e) {
    vec4 a = abs(v);
    float m = max(max(a.x, a.y), max(a.z, a.w));
    uint eb = (floatBitsToUint(m) >> 23u) & 0xFFu;
    if (eb == 0u || eb == 0xFFu) {
        v = vec4(0.0);
        e = min_e;
        return;
    }
    int de = clamp(int(eb) - 127, -125, 125);
    int ne = e + de;
    if (ne < min_e) {
        de = min_e - e;
        if (de > 125) {
            v = vec4(0.0);
            e = min_e;
            return;
        }
        ne = min_e;
    }
    v *= uintBitsToFloat(uint(127 - de) << 23u);
    e = ne;
}

void scaled_add_f2(vec2 a_m, int a_e, vec2 b_m, int b_e, out vec2 out_m, out int out_e) {
    if (a_m.x == 0.0 && a_m.y == 0.0) {
        out_m = b_m; out_e = b_e; return;
    }
    if (b_m.x == 0.0 && b_m.y == 0.0) {
        out_m = a_m; out_e = a_e; return;
    }
    int diff = b_e - a_e;
    if (diff <= 0) {
        out_e = a_e;
        out_m = (diff >= -36) ? (a_m + b_m * pow2_neg(diff)) : a_m;
    } else {
        out_e = b_e;
        out_m = (diff <= 36) ? (a_m * pow2_neg(-diff) + b_m) : b_m;
    }
}

void scaled_add_f4(vec4 a_m, int a_e, vec4 b_m, int b_e, out vec4 out_m, out int out_e) {
    if (a_m.x == 0.0 && a_m.y == 0.0 && a_m.z == 0.0 && a_m.w == 0.0) {
        out_m = b_m; out_e = b_e; return;
    }
    if (b_m.x == 0.0 && b_m.y == 0.0 && b_m.z == 0.0 && b_m.w == 0.0) {
        out_m = a_m; out_e = a_e; return;
    }
    int diff = b_e - a_e;
    if (diff <= 0) {
        out_e = a_e;
        out_m = (diff >= -36) ? (a_m + b_m * pow2_neg(diff)) : a_m;
    } else {
        out_e = b_e;
        out_m = (diff <= 36) ? (a_m * pow2_neg(-diff) + b_m) : b_m;
    }
}

float f32_diffabs(float X, float x) {
    float s = X + x;
    if (X >= 0.0) {
        return (s >= 0.0) ? x : -(2.0 * X + x);
    } else {
        return (s <= 0.0) ? -x : (2.0 * X + x);
    }
}

float scaled_diffabs(float X, float dm, int de) {
    if (X == 0.0) return abs(dm);
    int ex = int((floatBitsToUint(abs(X)) >> 23u) & 0xFFu) - 127;
    if (ex > de + 26) {
        return (X >= 0.0) ? dm : -dm;
    }
    int shift = -de;
    if (shift >= -126 && shift <= 126) {
        return f32_diffabs(X * pow2_i(shift), dm);
    }
    return abs(dm);
}

bool mandelbrot_cardioid_or_bulb(float cx, float cy, bool deep_margin) {
    float xp1 = cx + 1.0;
    float cy2 = cy * cy;
    float xm = cx - 0.25;
    float q = xm * xm + cy2;
    if (deep_margin) {
        return (xp1 * xp1 + cy2 < 0.0620) || (q * (q + xm) + 1e-4 < 0.25 * cy2);
    }
    return (xp1 * xp1 + cy2 < 0.06249) || (q * (q + xm) < 0.24999 * cy2);
}

vec3 shade_pixel(
    bool escaped,
    int iter,
    float smooth_nu,
    float dist_px,
    vec2 normal_u)
{
    if (!escaped) {
        return vec3(0.0, 0.0, 0.0);
    }

    float log_nu = log(max(1.0, smooth_nu + 1.0));
    float phase = log_nu * 2.15;

    float L = 0.65;
    float C = 0.15;
    float H = 4.0;
    if (FRACTAL_TYPE == 7) {
        eval_palette_lch(phase * 0.95 + 0.55 * cos(dist_px), uPaletteId, L, C, H);
        H += dist_px;
        float wave = 0.82 + 0.18 * cos(smooth_nu * 0.85);
        L *= wave;
    } else {
        eval_palette_lch(phase, uPaletteId, L, C, H);
    }

    if (FRACTAL_TYPE != 7 && (uFlags & FLAG_DISABLE_DE) == 0 && is_finite(dist_px)) {
        float d = max(0.0, dist_px);
        float boundary_aa = smoothstep(0.0, 1.35, pow(d, 0.42));
        float filament = mix(1.0, boundary_aa, 0.85);
        L *= (0.05 + 0.95 * filament);
        C *= (0.28 + 0.72 * filament);
    }

    vec3 base_rgb = oklchToLinearP3(clamp(L, 0.02, 0.96), max(C, 0.0), H);

    if ((uFlags & FLAG_RELIEF_2D) != 0 && (uFlags & FLAG_DISABLE_DE) == 0) {
        float ulen = length(normal_u);
        if (ulen > 0.05) {
            vec3 N = normalize(vec3(normal_u.x, normal_u.y, 1.45));
            vec3 Ldir = normalize(vec3(0.55, 0.62, 0.56));
            vec3 V = vec3(0.0, 0.0, 1.0);
            vec3 Hvec = normalize(Ldir + V);
            float ndl = max(dot(N, Ldir), 0.0);
            float spec = pow(max(dot(N, Hvec), 0.0), 26.0) * 0.42;
            float diff = 0.48 + 0.88 * ndl;
            base_rgb = base_rgb * diff + vec3(1.15, 1.12, 1.08) * spec;
        }
    }

    return base_rgb;
}

void eval_nova_df2(
    df cre,
    df cim,
    float ar,
    float ai,
    int max_iter,
    out bool out_escaped,
    out int out_iter,
    out float out_smooth_nu,
    out float out_dist_px,
    out vec2 out_normal_u)
{
    out_escaped = false;
    out_iter = max_iter;
    out_smooth_nu = 0.0;
    out_dist_px = 0.0;
    out_normal_u = vec2(0.0);

    df zr = df_make(1.0, 0.0);
    df zi = df_make(0.0, 0.0);
    vec2 dz = vec2(0.0, 0.0);
    float prev_s2 = 1.0;

    for (int i = 0; i < max_iter; ++i) {
        df zr2 = df_sqr(zr);
        df zi2 = df_sqr(zi);
        df z2r = df_sub(zr2, zi2);
        df z2i = df_mul_f(df_mul(zr, zi), 2.0);

        df z3r = df_sub(df_mul(z2r, zr), df_mul(z2i, zi));
        df z3i = df_add(df_mul(z2r, zi), df_mul(z2i, zr));

        df numr = df_sub(z3r, df_make1(1.0));
        df numi = z3i;

        df denr = df_mul_f(z2r, 3.0);
        df deni = df_mul_f(z2i, 3.0);
        df den2 = df_add(df_sqr(denr), df_sqr(deni));
        if (den2.hi < 1e-24) break;

        df q1r = df_div(df_add(df_mul(numr, denr), df_mul(numi, deni)), den2);
        df q1i = df_div(df_sub(df_mul(numi, denr), df_mul(numr, deni)), den2);

        df sr = df_sub(df_sub(df_mul_f(q1r, ar), df_mul_f(q1i, ai)), cre);
        df si = df_sub(df_add(df_mul_f(q1i, ar), df_mul_f(q1r, ai)), cim);

        vec2 z3f = vec2(z3r.hi, z3i.hi);
        float z3_2 = max(dot(z3f, z3f), 1e-12);
        vec2 inv_z3 = vec2(z3f.x, -z3f.y) / z3_2;
        vec2 af = vec2(ar, ai);
        vec2 fprime = vec2(1.0, 0.0) - (1.0 / 3.0) * af - (2.0 / 3.0) * cmul(af, inv_z3);
        dz = cmul(fprime, dz) + vec2(1.0, 0.0);

        zr = df_sub(zr, sr);
        zi = df_sub(zi, si);

        float srf = df_to_f(sr);
        float sif = df_to_f(si);
        float s2 = srf * srf + sif * sif;
        if (s2 < 1e-8) {
            out_escaped = true;
            out_iter = i + 1;
            float r0 = sqrt(max(prev_s2, 1e-24));
            float r1 = sqrt(max(s2, 1e-24));
            float lr0 = log(r0);
            float lr1 = log(r1);
            float ltol = log(1e-4);
            float frac = clamp((ltol - lr0) / min(lr1 - lr0, -1e-6), 0.0, 1.0);
            out_smooth_nu = float(i) + frac;
            out_dist_px = atan(zi.hi, zr.hi);
            out_normal_u = cdiv_unit(vec2(srf, sif), dz);
            return;
        }
        prev_s2 = s2;
    }
}

void run_fp32_pixel(
    float dx_px,
    float dy_px,
    out bool escaped,
    out int esc_iter,
    out float smooth_nu,
    out float dist_px,
    out vec2 normal_u)
{
    escaped = false;
    esc_iter = uMaxIter;
    smooth_nu = 0.0;
    dist_px = 0.0;
    normal_u = vec2(0.0);

    float px_size = uPxSizeF;
    vec2 dc = vec2(dx_px * px_size + uViewOffsetF.x,
                   dy_px * px_size + uViewOffsetF.y);

    if (FRACTAL_TYPE == 0) {
        float cx = uRefCF.x + dc.x;
        float cy = uRefCF.y + dc.y;
        if (mandelbrot_cardioid_or_bulb(cx, cy, uLog2Px <= -16.0)) {
            return;
        }
    }

    bool is_julia_like = (FRACTAL_TYPE == 1 || FRACTAL_TYPE == 6);
    bool allow_rebase = (FRACTAL_TYPE != 6);

    vec2 delta = is_julia_like ? dc : vec2(0.0, 0.0);
    vec2 delta_prev = vec2(0.0, 0.0);
    vec2 dc_step = is_julia_like ? vec2(0.0, 0.0) : dc;
    vec2 w = is_julia_like ? vec2(px_size, 0.0) : vec2(0.0, 0.0);
    vec2 w_prev = vec2(0.0, 0.0);
    vec4 jw = vec4(0.0);

    int ref_i = 0;
    int cur_base = 0;
    int cur_len = uRefLen;
    int iter = 0;
    const float esc_r2 = 65536.0;
    float phx_c = uParam.x;
    float phx_p = uParam.y;
    bool phoenix_direct = false;
    vec2 phx_z_prev = vec2(0.0);

    float d2 = dot(delta, delta);
    vec2 Z = fetch_orbit(0);
    vec2 saved_z = vec2(1e9, 1e9);
    int brent_pow = 4;
    int brent_lam = 4;

    while (iter < uMaxIter) {
        vec2 z = phoenix_direct ? delta : (Z + delta);

        if (FRACTAL_TYPE == 2) {
            float sx = (z.x < 0.0) ? -1.0 : 1.0;
            float sy = (z.y < 0.0) ? -1.0 : 1.0;
            float ax = abs(z.x);
            float ay = abs(z.y);
            jw = vec4(2.0 * (z.x * jw.x - z.y * jw.z) + px_size,
                      2.0 * (z.x * jw.y - z.y * jw.w),
                      2.0 * (sx * ay * jw.x + sy * ax * jw.z),
                      2.0 * (sx * ay * jw.y + sy * ax * jw.w) + px_size);
            float dax = f32_diffabs(Z.x, delta.x);
            float day = f32_diffabs(Z.y, delta.y);
            delta = vec2((2.0 * Z.x + delta.x) * delta.x - (2.0 * Z.y + delta.y) * delta.y + dc_step.x,
                         2.0 * (abs(Z.x) * day + abs(Z.y) * dax + dax * day) + dc_step.y);
        } else if (FRACTAL_TYPE == 3) {
            jw = vec4( 2.0 * (z.x * jw.x - z.y * jw.z) + px_size,
                       2.0 * (z.x * jw.y - z.y * jw.w),
                      -2.0 * (z.y * jw.x + z.x * jw.z),
                      -2.0 * (z.y * jw.y + z.x * jw.w) + px_size);
            delta = vec2((2.0 * Z.x + delta.x) * delta.x - (2.0 * Z.y + delta.y) * delta.y + dc_step.x,
                        -2.0 * (Z.x * delta.y + Z.y * delta.x + delta.x * delta.y) + dc_step.y);
        } else if (FRACTAL_TYPE == 4) {
            float sd = (z.x * z.x - z.y * z.y < 0.0) ? -1.0 : 1.0;
            jw = vec4(2.0 * sd * (z.x * jw.x - z.y * jw.z) + px_size,
                      2.0 * sd * (z.x * jw.y - z.y * jw.w),
                      2.0 * (z.y * jw.x + z.x * jw.z),
                      2.0 * (z.y * jw.y + z.x * jw.w) + px_size);
            float D = Z.x * Z.x - Z.y * Z.y;
            float d = (2.0 * Z.x + delta.x) * delta.x - (2.0 * Z.y + delta.y) * delta.y;
            delta = vec2(f32_diffabs(D, d) + dc_step.x,
                         2.0 * (Z.x * delta.y + Z.y * delta.x + delta.x * delta.y) + dc_step.y);
        } else if (FRACTAL_TYPE == 5) {
            float sx = (z.x < 0.0) ? -1.0 : 1.0;
            float sy = (z.y < 0.0) ? -1.0 : 1.0;
            float ax = abs(z.x);
            float ay = abs(z.y);
            float sd = (z.x * z.x - z.y * z.y < 0.0) ? -1.0 : 1.0;
            jw = vec4(2.0 * sd * (z.x * jw.x - z.y * jw.z) + px_size,
                      2.0 * sd * (z.x * jw.y - z.y * jw.w),
                      2.0 * (sx * ay * jw.x + sy * ax * jw.z),
                      2.0 * (sx * ay * jw.y + sy * ax * jw.w) + px_size);
            float D = Z.x * Z.x - Z.y * Z.y;
            float d = (2.0 * Z.x + delta.x) * delta.x - (2.0 * Z.y + delta.y) * delta.y;
            float dax = f32_diffabs(Z.x, delta.x);
            float day = f32_diffabs(Z.y, delta.y);
            delta = vec2(f32_diffabs(D, d) + dc_step.x,
                         2.0 * (abs(Z.x) * day + abs(Z.y) * dax + dax * day) + dc_step.y);
        } else if (FRACTAL_TYPE == 6) {
            vec2 nw = 2.0 * cmul(z, w) + phx_p * w_prev;
            w_prev = w;
            w = nw;
            if (phoenix_direct) {
                vec2 nz = vec2(z.x * z.x - z.y * z.y + phx_c + phx_p * phx_z_prev.x,
                               2.0 * z.x * z.y + phx_p * phx_z_prev.y);
                phx_z_prev = z;
                delta = nz;
            } else {
                vec2 term = 2.0 * Z + delta;
                vec2 nd = vec2(term.x * delta.x - term.y * delta.y + phx_p * delta_prev.x,
                               term.x * delta.y + term.y * delta.x + phx_p * delta_prev.y);
                delta_prev = delta;
                delta = nd;
            }
        } else {
            float nwx = 2.0 * (z.x * w.x - z.y * w.y);
            float nwy = 2.0 * (z.x * w.y + z.y * w.x);
            if (FRACTAL_TYPE == 0) {
                nwx += px_size;
            }
            w = vec2(nwx, nwy);
            vec2 term = 2.0 * Z + delta;
            delta = vec2(term.x * delta.x - term.y * delta.y + dc_step.x,
                         term.x * delta.y + term.y * delta.x + dc_step.y);
        }

        iter += 1;
        vec2 zn;
        if (FRACTAL_TYPE == 6) {
            if (!phoenix_direct) {
                ref_i += 1;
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
            ref_i += 1;
            Z = fetch_orbit(cur_base + ref_i);
            zn = Z + delta;
        }
        float zn2 = dot(zn, zn);

        if (zn2 > esc_r2 || !is_finite(zn2)) {
            escaped = true;
            esc_iter = iter;
            float zn2_s = is_finite(zn2) ? zn2 : esc_r2 * 2.0;
            float log2_abs_z = 0.5 * log2(zn2_s);
            smooth_nu = float(iter) + 1.0 - log2(max(1e-20, log2_abs_z));
            float ln_abs_z = log2_abs_z * 0.69314718;
            if (is_jac_2d()) {
                vec2 g = vec2(zn.x * jw.x + zn.y * jw.z,
                              zn.x * jw.y + zn.y * jw.w);
                float g_len = length(g);
                dist_px = (g_len > 0.0) ? (zn2_s * ln_abs_z / g_len) : 0.0;
                normal_u = (g_len > 1e-12) ? (g / g_len) : vec2(0.0);
            } else {
                float w_len = length(w);
                dist_px = (w_len > 0.0) ? (sqrt(zn2_s) * ln_abs_z / w_len) : 0.0;
                normal_u = cdiv_unit(zn, w);
            }
            return;
        }

        d2 = dot(delta, delta);
        if (allow_rebase && (zn2 < d2 || ref_i >= cur_len)) {
            delta = zn;
            d2 = zn2;
            ref_i = 0;
            cur_base = uCritOffset;
            cur_len = uCritLen;
            Z = fetch_orbit(cur_base);
        } else if (!allow_rebase && FRACTAL_TYPE != 6 && ref_i >= cur_len) {
            return;
        }

        if ((iter & 3) == 0 && iter >= 24 && (d2 > 1e-8 || uLog2Px > -22.0) && FRACTAL_TYPE != 6) {
            vec2 diff_z = abs(zn - saved_z);
            if (diff_z.x <= 2e-6 && diff_z.y <= 2e-6) {
                return;
            }
            if (brent_lam >= brent_pow) {
                saved_z = zn;
                brent_pow = min(brent_pow << 1, 256);
                brent_lam = 0;
            }
            brent_lam += 1;
        }
    }
}

void run_scaled_pixel(
    vec2 dc_m,
    int dc_e,
    out bool out_escaped,
    out int out_iter,
    out float out_smooth_nu,
    out float out_dist_px,
    out vec2 out_normal_u)
{
    out_escaped = false;
    out_iter = uMaxIter;
    out_smooth_nu = 0.0;
    out_dist_px = 0.0;
    out_normal_u = vec2(0.0);

    if (FRACTAL_TYPE == 0) {
        if (mandelbrot_cardioid_or_bulb(uRefCF.x, uRefCF.y, true)) {
            return;
        }
    }

    bool is_julia_like = (FRACTAL_TYPE == 1 || FRACTAL_TYPE == 6);
    bool allow_rebase = (FRACTAL_TYPE != 6);

    vec2 delta_m = is_julia_like ? dc_m : vec2(0.0);
    int delta_e = dc_e;
    float s_e = pow2_i(delta_e);
    vec2 dc_s = is_julia_like ? vec2(0.0) : dc_m;

    vec2 dprev_m = vec2(0.0);
    int dprev_e = dc_e;

    vec2 w = is_julia_like ? vec2(1.0, 0.0) : vec2(0.0);
    int ew = 0;
    float add1_w = 1.0;
    vec2 wprev = vec2(0.0);
    int ewprev = 0;

    vec4 jm = vec4(0.0);
    int ej = 0;
    float add1_j = 1.0;

    int ref_i = 0;
    int cur_base = 0;
    int cur_len = uRefLen;
    int iter = 0;
    const float esc_r2 = 65536.0;
    float phx_c = uParam.x;
    float phx_p = uParam.y;
    vec2 Z = fetch_orbit(0);
    bool phoenix_direct = false;
    vec2 phx_z_prev = vec2(0.0);

    while (iter < uMaxIter) {
        if (FRACTAL_TYPE == 6) {
            vec2 z = phoenix_direct ? delta_m : (delta_m * s_e + Z);
            vec2 nw_m;
            int nw_e;
            scaled_add_f2(2.0 * cmul(z, w), ew, phx_p * wprev, ewprev, nw_m, nw_e);
            rescale_f2(nw_m, nw_e);
            wprev = w; ewprev = ew;
            w = nw_m; ew = nw_e;

            if (phoenix_direct) {
                vec2 nz = vec2(z.x * z.x - z.y * z.y + phx_c + phx_p * phx_z_prev.x,
                               2.0 * z.x * z.y + phx_p * phx_z_prev.y);
                phx_z_prev = z;
                delta_m = nz;
                delta_e = 0;
                s_e = 1.0;
            } else {
                vec2 old_dm = delta_m;
                int old_de = delta_e;
                vec2 term = 2.0 * Z + delta_m * s_e;
                vec2 qm = cmul(term, delta_m);
                scaled_add_f2(qm, delta_e, phx_p * dprev_m, dprev_e, delta_m, delta_e);
                rescale_f2(delta_m, delta_e);
                s_e = pow2_i(delta_e);
                dprev_m = old_dm;
                dprev_e = old_de;
            }

            iter += 1;
            vec2 zn;
            if (!phoenix_direct) {
                ref_i += 1;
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
            float zn2 = dot(zn, zn);
            if (zn2 > esc_r2 || !is_finite(zn2)) {
                out_escaped = true;
                out_iter = iter;
                float zn2_s = is_finite(zn2) ? zn2 : esc_r2 * 2.0;
                float log2_abs_z = 0.5 * log2(zn2_s);
                out_smooth_nu = float(iter) + 1.0 - log2(max(1e-20, log2_abs_z));
                float ln_abs_z = log2_abs_z * 0.69314718;
                float wl = length(w);
                float ld = (wl > 0.0) ? (log2(sqrt(zn2_s) * ln_abs_z / wl) - (float(ew) + uLog2Px)) : -120.0;
                out_dist_px = (ld > 120.0) ? 1e30 : ((ld < -120.0) ? 0.0 : exp2(ld));
                out_normal_u = cdiv_unit(zn, w);
                return;
            }
            continue;
        }

        if (Z.x == 0.0 && Z.y == 0.0) {
            if (is_jac_2d()) {
                vec4 nj;
                vec2 sq;
                if (FRACTAL_TYPE == 2) {
                    float sx = (delta_m.x < 0.0) ? -1.0 : 1.0;
                    float sy = (delta_m.y < 0.0) ? -1.0 : 1.0;
                    float ax = abs(delta_m.x);
                    float ay = abs(delta_m.y);
                    nj = vec4(
                        2.0 * (delta_m.x * jm.x - delta_m.y * jm.z),
                        2.0 * (delta_m.x * jm.y - delta_m.y * jm.w),
                        2.0 * (sx * ay * jm.x + sy * ax * jm.z),
                        2.0 * (sx * ay * jm.y + sy * ax * jm.w)
                    );
                    sq = vec2(delta_m.x * delta_m.x - delta_m.y * delta_m.y,
                              2.0 * abs(delta_m.x * delta_m.y));
                } else if (FRACTAL_TYPE == 3) {
                    nj = vec4(
                         2.0 * (delta_m.x * jm.x - delta_m.y * jm.z),
                         2.0 * (delta_m.x * jm.y - delta_m.y * jm.w),
                        -2.0 * (delta_m.y * jm.x + delta_m.x * jm.z),
                        -2.0 * (delta_m.y * jm.y + delta_m.x * jm.w)
                    );
                    sq = vec2(delta_m.x * delta_m.x - delta_m.y * delta_m.y,
                              -2.0 * delta_m.x * delta_m.y);
                } else if (FRACTAL_TYPE == 4) {
                    float d0 = delta_m.x * delta_m.x - delta_m.y * delta_m.y;
                    float sd = (d0 < 0.0) ? -1.0 : 1.0;
                    nj = vec4(
                        2.0 * sd * (delta_m.x * jm.x - delta_m.y * jm.z),
                        2.0 * sd * (delta_m.x * jm.y - delta_m.y * jm.w),
                        2.0 * (delta_m.y * jm.x + delta_m.x * jm.z),
                        2.0 * (delta_m.y * jm.y + delta_m.x * jm.w)
                    );
                    sq = vec2(abs(d0), 2.0 * delta_m.x * delta_m.y);
                } else {
                    float d0 = delta_m.x * delta_m.x - delta_m.y * delta_m.y;
                    float sd = (d0 < 0.0) ? -1.0 : 1.0;
                    float sx = (delta_m.x < 0.0) ? -1.0 : 1.0;
                    float sy = (delta_m.y < 0.0) ? -1.0 : 1.0;
                    float ax = abs(delta_m.x);
                    float ay = abs(delta_m.y);
                    nj = vec4(
                        2.0 * sd * (delta_m.x * jm.x - delta_m.y * jm.z),
                        2.0 * sd * (delta_m.x * jm.y - delta_m.y * jm.w),
                        2.0 * (sx * ay * jm.x + sy * ax * jm.z),
                        2.0 * (sx * ay * jm.y + sy * ax * jm.w)
                    );
                    sq = vec2(abs(d0), 2.0 * abs(delta_m.x * delta_m.y));
                }
                scaled_add_f4(nj, delta_e + ej, vec4(1.0, 0.0, 0.0, 1.0), 0, jm, ej);
                rescale_f4_floor(jm, ej, 0);
                add1_j = pow2_neg(-ej);

                int sq_e = (sq.x == 0.0 && sq.y == 0.0) ? dc_e : (2 * delta_e);
                scaled_add_f2(sq, sq_e, dc_m, dc_e, delta_m, delta_e);
                rescale_f2_floor(delta_m, delta_e, dc_e);
                s_e = pow2_i(delta_e);
                dc_s = dc_m * pow2_neg(dc_e - delta_e);
            } else {
                vec2 nw = 2.0 * cmul(delta_m, w);
                int new_ew = delta_e + ew;
                if (FRACTAL_TYPE == 0) {
                    scaled_add_f2(nw, new_ew, vec2(1.0, 0.0), 0, w, ew);
                    rescale_f2_floor(w, ew, 0);
                    add1_w = pow2_neg(-ew);
                } else {
                    w = nw;
                    ew = new_ew;
                    rescale_f2(w, ew);
                }
                vec2 sq = cmul(delta_m, delta_m);
                int sq_e = (sq.x == 0.0 && sq.y == 0.0) ? dc_e : (2 * delta_e);
                if (FRACTAL_TYPE == 1) {
                    delta_m = sq;
                    delta_e = sq_e;
                    rescale_f2(delta_m, delta_e);
                    s_e = pow2_i(delta_e);
                } else {
                    scaled_add_f2(sq, sq_e, dc_m, dc_e, delta_m, delta_e);
                    rescale_f2_floor(delta_m, delta_e, dc_e);
                    s_e = pow2_i(delta_e);
                    dc_s = dc_m * pow2_neg(dc_e - delta_e);
                }
            }
        } else {
            vec2 z = delta_m * s_e + Z;

            if (is_jac_2d()) {
                if (FRACTAL_TYPE == 2) {
                    float sx = (z.x < 0.0) ? -1.0 : 1.0;
                    float sy = (z.y < 0.0) ? -1.0 : 1.0;
                    float ax = abs(z.x);
                    float ay = abs(z.y);
                    jm = vec4(2.0 * (z.x * jm.x - z.y * jm.z) + add1_j,
                              2.0 * (z.x * jm.y - z.y * jm.w),
                              2.0 * (sx * ay * jm.x + sy * ax * jm.z),
                              2.0 * (sx * ay * jm.y + sy * ax * jm.w) + add1_j);
                    float dax = scaled_diffabs(Z.x, delta_m.x, delta_e);
                    float day = scaled_diffabs(Z.y, delta_m.y, delta_e);
                    delta_m = vec2((delta_m.x * s_e + 2.0 * Z.x) * delta_m.x - (delta_m.y * s_e + 2.0 * Z.y) * delta_m.y + dc_s.x,
                                   2.0 * (abs(Z.x) * day + abs(Z.y) * dax + (dax * day) * s_e) + dc_s.y);
                } else if (FRACTAL_TYPE == 3) {
                    jm = vec4( 2.0 * (z.x * jm.x - z.y * jm.z) + add1_j,
                               2.0 * (z.x * jm.y - z.y * jm.w),
                              -2.0 * (z.y * jm.x + z.x * jm.z),
                              -2.0 * (z.y * jm.y + z.x * jm.w) + add1_j);
                    delta_m = vec2((delta_m.x * s_e + 2.0 * Z.x) * delta_m.x - (delta_m.y * s_e + 2.0 * Z.y) * delta_m.y + dc_s.x,
                                  -2.0 * (Z.x * delta_m.y + Z.y * delta_m.x + (delta_m.x * delta_m.y) * s_e) + dc_s.y);
                } else if (FRACTAL_TYPE == 4) {
                    float sd = (z.x * z.x - z.y * z.y < 0.0) ? -1.0 : 1.0;
                    jm = vec4(2.0 * sd * (z.x * jm.x - z.y * jm.z) + add1_j,
                              2.0 * sd * (z.x * jm.y - z.y * jm.w),
                              2.0 * (z.y * jm.x + z.x * jm.z),
                              2.0 * (z.y * jm.y + z.x * jm.w) + add1_j);
                    float D = Z.x * Z.x - Z.y * Z.y;
                    float d_m = (delta_m.x * s_e + 2.0 * Z.x) * delta_m.x - (delta_m.y * s_e + 2.0 * Z.y) * delta_m.y;
                    delta_m = vec2(scaled_diffabs(D, d_m, delta_e) + dc_s.x,
                                   2.0 * (Z.x * delta_m.y + Z.y * delta_m.x + (delta_m.x * delta_m.y) * s_e) + dc_s.y);
                } else {
                    float sx = (z.x < 0.0) ? -1.0 : 1.0;
                    float sy = (z.y < 0.0) ? -1.0 : 1.0;
                    float ax = abs(z.x);
                    float ay = abs(z.y);
                    float sd = (z.x * z.x - z.y * z.y < 0.0) ? -1.0 : 1.0;
                    jm = vec4(2.0 * sd * (z.x * jm.x - z.y * jm.z) + add1_j,
                              2.0 * sd * (z.x * jm.y - z.y * jm.w),
                              2.0 * (sx * ay * jm.x + sy * ax * jm.z),
                              2.0 * (sx * ay * jm.y + sy * ax * jm.w) + add1_j);
                    float D = Z.x * Z.x - Z.y * Z.y;
                    float d_m = (delta_m.x * s_e + 2.0 * Z.x) * delta_m.x - (delta_m.y * s_e + 2.0 * Z.y) * delta_m.y;
                    float dax = scaled_diffabs(Z.x, delta_m.x, delta_e);
                    float day = scaled_diffabs(Z.y, delta_m.y, delta_e);
                    delta_m = vec2(scaled_diffabs(D, d_m, delta_e) + dc_s.x,
                                   2.0 * (abs(Z.x) * day + abs(Z.y) * dax + (dax * day) * s_e) + dc_s.y);
                }
                vec4 ja_abs = abs(jm);
                float j_max = max(max(ja_abs.x, ja_abs.y), max(ja_abs.z, ja_abs.w));
                if (j_max > 1e5 || (j_max < 1e-5 && j_max > 0.0)) {
                    rescale_f4_floor(jm, ej, 0);
                    add1_j = pow2_neg(-ej);
                }
            } else {
                float nwx = 2.0 * (z.x * w.x - z.y * w.y);
                float nwy = 2.0 * (z.x * w.y + z.y * w.x);
                if (FRACTAL_TYPE == 0) {
                    nwx += add1_w;
                }
                w = vec2(nwx, nwy);
                float w_max = max(abs(w.x), abs(w.y));
                if (w_max > 1e5 || (w_max < 1e-5 && w_max > 0.0)) {
                    if (FRACTAL_TYPE == 0) {
                        rescale_f2_floor(w, ew, 0);
                        add1_w = pow2_neg(-ew);
                    } else {
                        rescale_f2(w, ew);
                    }
                }
                vec2 term = 2.0 * Z + delta_m * s_e;
                delta_m = vec2(term.x * delta_m.x - term.y * delta_m.y + dc_s.x,
                               term.x * delta_m.y + term.y * delta_m.x + dc_s.y);
            }

            float dm_max = max(abs(delta_m.x), abs(delta_m.y));
            if (dm_max > 1e5 || (dm_max < 1e-5 && dm_max > 0.0)) {
                if (FRACTAL_TYPE == 1) {
                    rescale_f2(delta_m, delta_e);
                    s_e = pow2_i(delta_e);
                } else {
                    rescale_f2_floor(delta_m, delta_e, dc_e);
                    s_e = pow2_i(delta_e);
                    dc_s = dc_m * pow2_neg(dc_e - delta_e);
                }
            }
        }

        ref_i += 1;
        iter += 1;
        Z = fetch_orbit(cur_base + ref_i);

        if (delta_e >= -40) {
            vec2 delta_f = delta_m * s_e;
            vec2 zn = Z + delta_f;
            float zn2 = dot(zn, zn);
            if (zn2 > esc_r2 || !is_finite(zn2)) {
                out_escaped = true;
                out_iter = iter;
                float zn2_s = is_finite(zn2) ? zn2 : esc_r2 * 2.0;
                float log2_abs_z = 0.5 * log2(zn2_s);
                out_smooth_nu = float(iter) + 1.0 - log2(max(1e-20, log2_abs_z));
                float ln_abs_z = log2_abs_z * 0.69314718;
                if (is_jac_2d()) {
                    vec2 gm = vec2(zn.x * jm.x + zn.y * jm.z, zn.x * jm.y + zn.y * jm.w);
                    float gl = length(gm);
                    float ld = (gl > 0.0) ? (log2(zn2_s * ln_abs_z / gl) - (float(ej) + uLog2Px)) : -120.0;
                    out_dist_px = (ld > 120.0) ? 1e30 : ((ld < -120.0) ? 0.0 : exp2(ld));
                    out_normal_u = (gl > 1e-12) ? (gm / gl) : vec2(0.0);
                } else {
                    float wl = length(w);
                    float ld = (wl > 0.0) ? (log2(sqrt(zn2_s) * ln_abs_z / wl) - (float(ew) + uLog2Px)) : -120.0;
                    out_dist_px = (ld > 120.0) ? 1e30 : ((ld < -120.0) ? 0.0 : exp2(ld));
                    out_normal_u = cdiv_unit(zn, w);
                }
                return;
            }
            if (allow_rebase && (zn2 < dot(delta_f, delta_f) || ref_i >= cur_len)) {
                delta_m = zn;
                delta_e = 0;
                if (FRACTAL_TYPE == 1) {
                    rescale_f2(delta_m, delta_e);
                    s_e = pow2_i(delta_e);
                } else {
                    rescale_f2_floor(delta_m, delta_e, dc_e);
                    s_e = pow2_i(delta_e);
                    dc_s = dc_m * pow2_neg(dc_e - delta_e);
                }
                ref_i = 0;
                cur_base = uCritOffset;
                cur_len = uCritLen;
                Z = fetch_orbit(uCritOffset);
            } else if (!allow_rebase && ref_i >= cur_len) {
                return;
            }
        } else {
            float Z2 = dot(Z, Z);
            if (Z2 > esc_r2) {
                out_escaped = true;
                out_iter = iter;
                float log2_abs_z = 0.5 * log2(Z2);
                out_smooth_nu = float(iter) + 1.0 - log2(max(1e-20, log2_abs_z));
                float ln_abs_z = log2_abs_z * 0.69314718;
                if (is_jac_2d()) {
                    vec2 gm = vec2(Z.x * jm.x + Z.y * jm.z, Z.x * jm.y + Z.y * jm.w);
                    float gl = length(gm);
                    float ld = (gl > 0.0) ? (log2(Z2 * ln_abs_z / gl) - (float(ej) + uLog2Px)) : -120.0;
                    out_dist_px = (ld > 120.0) ? 1e30 : ((ld < -120.0) ? 0.0 : exp2(ld));
                    out_normal_u = (gl > 1e-12) ? (gm / gl) : vec2(0.0);
                } else {
                    float wl = length(w);
                    float ld = (wl > 0.0) ? (log2(sqrt(Z2) * ln_abs_z / wl) - (float(ew) + uLog2Px)) : -120.0;
                    out_dist_px = (ld > 120.0) ? 1e30 : ((ld < -120.0) ? 0.0 : exp2(ld));
                    out_normal_u = cdiv_unit(Z, w);
                }
                return;
            }

            bool do_rebase = (ref_i >= cur_len);
            if (allow_rebase) {
                float z_max = max(abs(Z.x), abs(Z.y));
                if (!do_rebase && z_max <= 1e-8) {
                    if (z_max == 0.0) {
                        do_rebase = true;
                    } else {
                        int z_exp = f32_exp_ceil(z_max);
                        if (z_exp <= delta_e + 16) {
                            vec2 zn_m;
                            int zn_e;
                            vec2 zm = Z;
                            int ze = 0;
                            rescale_f2(zm, ze);
                            scaled_add_f2(zm, ze, delta_m, delta_e, zn_m, zn_e);
                            rescale_f2(zn_m, zn_e);
                            float zn2_m = dot(zn_m, zn_m);
                            float d2_m = dot(delta_m, delta_m);
                            int zn2_e = (zn2_m > 0.0) ? (f32_exp_ceil(zn2_m) + 2 * zn_e) : -1000000000;
                            int d2_e  = (d2_m > 0.0)  ? (f32_exp_ceil(d2_m)  + 2 * delta_e) : -1000000000;
                            if (zn2_e < d2_e || (zn2_e == d2_e && zn2_m < d2_m)) {
                                delta_m = zn_m;
                                delta_e = zn_e;
                                if (FRACTAL_TYPE == 1) {
                                    rescale_f2(delta_m, delta_e);
                                    s_e = pow2_i(delta_e);
                                } else {
                                    rescale_f2_floor(delta_m, delta_e, dc_e);
                                    s_e = pow2_i(delta_e);
                                    dc_s = dc_m * pow2_neg(dc_e - delta_e);
                                }
                                ref_i = 0;
                                cur_base = uCritOffset;
                                cur_len = uCritLen;
                                Z = fetch_orbit(uCritOffset);
                                continue;
                            }
                        }
                    }
                }
                if (do_rebase) {
                    if (z_max > 0.0) {
                        delta_m = Z + delta_m * s_e;
                        delta_e = 0;
                        if (FRACTAL_TYPE == 1) {
                            rescale_f2(delta_m, delta_e);
                            s_e = pow2_i(delta_e);
                        } else {
                            rescale_f2_floor(delta_m, delta_e, dc_e);
                            s_e = pow2_i(delta_e);
                            dc_s = dc_m * pow2_neg(dc_e - delta_e);
                        }
                    }
                    ref_i = 0;
                    cur_base = uCritOffset;
                    cur_len = uCritLen;
                    Z = fetch_orbit(uCritOffset);
                }
            } else if (do_rebase) {
                return;
            }
        }
    }
}

void main() {
    vec2 fragCoord = gl_FragCoord.xy + uTileOffset;
    vec2 jitter = r2_jitter(uSampleIndex);
    float im_sgn = im_sign_2d();
    float dx_px = (fragCoord.x + jitter.x) - 0.5 * uFullRes.x;
    float dy_px = im_sgn * ((fragCoord.y + jitter.y) - 0.5 * uFullRes.y);

    bool escaped = false;
    int esc_iter = uMaxIter;
    float smooth_nu = 0.0;
    float dist_px = 0.0;
    vec2 normal_u = vec2(0.0);

#if FRACTAL_TYPE == 7
    df pxs = df_make(uPxDF.x, uPxDF.y);
    df cre = df_add(df_make(uCenterDF.x, uCenterDF.y), df_mul_f(pxs, dx_px));
    df cim = df_add(df_make(uCenterDF.z, uCenterDF.w), df_mul_f(pxs, dy_px));
    eval_nova_df2(cre, cim, uParam.x, uParam.y, uMaxIter,
                  escaped, esc_iter, smooth_nu, dist_px, normal_u);
#elif USE_SCALED == 1
    FloatExp px_fe = fe_norm(uPxSizeM, uPxSizeE);
    FloatExp vo_re = fe_norm(uViewOffsetM.x, uViewOffsetE.x);
    FloatExp vo_im = fe_norm(uViewOffsetM.y, uViewOffsetE.y);
    FloatExp2 dc_fe = FloatExp2(
        fe_add(vo_re, fe_mul(fe_norm(dx_px, 0), px_fe)),
        fe_add(vo_im, fe_mul(fe_norm(dy_px, 0), px_fe))
    );
    vec2 dc_m;
    int dc_e;
    fe2_to_scaled(dc_fe, dc_m, dc_e);
    run_scaled_pixel(dc_m, dc_e, escaped, esc_iter, smooth_nu, dist_px, normal_u);
#else
    run_fp32_pixel(dx_px, dy_px, escaped, esc_iter, smooth_nu, dist_px, normal_u);
#endif

    vec3 rgb = shade_pixel(escaped, esc_iter, smooth_nu, dist_px, normal_u);
    vec3 out_lin = rgb;
    if (uSampleIndex > 0) {
        vec3 prev = texelFetch(uPrevAccum, ivec2(gl_FragCoord.xy), 0).rgb;
        float inv_n = 1.0 / float(uSampleIndex + 1);
        out_lin = mix(prev, rgb, inv_n);
    }
    fragColor = vec4(out_lin, 1.0);
}
`;
}
export function build3DFragmentSource(fractalType, useDeepDf32){
const ft = fractalType | 0;
const extra =(ft >= 14) ? getExtra3DGLSL(ft) : null;
return `#version 300 es
precision highp float;
precision highp int;

#define FRACTAL_TYPE ${fractalType}
#define DEEP_DF32 ${useDeepDf32 ? 1 : 0}

#define FLAG_ENABLE_DOF  2
#define FLAG_ENABLE_REFL 4
#define FLAG_DEEP_3D     16

uniform sampler2D uPrevAccum;
uniform vec2 uRes;
uniform vec2 uFullRes;
uniform vec2 uTileOffset;
uniform int uMaxIter;
uniform int uMaxSteps;
uniform int uSampleIndex;
uniform int uPaletteId;
uniform int uMaterialId;
uniform int uFlags;
uniform vec3 uCamPos;
uniform vec3 uCamPosLo;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamFwd;
uniform float uFovTan;
uniform float uPixelCone;
uniform float uParamA;
uniform vec4 uQuatC;
uniform float uMaxDist;
uniform float uDetailScale;
uniform float uNearT;
uniform float uCamDE;
uniform float uFocusDist;
uniform float uDofAperture;
uniform float uGlowStrength;

out vec4 fragColor;

${SHARED_DF_GLSL}
${SHARED_PALETTE_GLSL}

vec2 r2_disk(uint sample_idx) {
    float s = float(sample_idx + 17u);
    float u = fract(0.31 + s * 0.6180339887);
    float v = fract(0.73 + s * 0.3247179572);
    float r = sqrt(u);
    float ang = 6.28318530718 * v;
    return vec2(r * cos(ang), r * sin(ang));
}

float bound_radius_3d_gpu() {
    if (FRACTAL_TYPE >= 14) return ${extra ? extra.boundR.toFixed(4) : '2.5'};
    if (FRACTAL_TYPE == 9)  return 6.8;
    if (FRACTAL_TYPE == 11) return 4.2;
    if (FRACTAL_TYPE == 12) return 3.2;
    if (FRACTAL_TYPE == 10) return 2.2;
    if (FRACTAL_TYPE == 13) return 1.85;
    return 1.65;
}

float step_scale_3d_gpu() {
    if (FRACTAL_TYPE >= 14) return ${extra ? extra.stepScale.toFixed(4) : '0.65'};
    return 1.0;
}

float eval_3d_de(vec3 p, out vec3 out_trap) {
#if FRACTAL_TYPE >= 14
${extra ? extra.body : '    out_trap = vec3(0.0); return 1.0;'}
#elif FRACTAL_TYPE == 8 || FRACTAL_TYPE == 13
    vec3 z = p;
    float dr = 1.0;
    float r = 0.0;
    float power = uParamA;
    bool is_jb = (FRACTAL_TYPE == 13);
    vec3 c_add = is_jb ? uQuatC.xyz : p;
    float min_r = 1e9;
    float min_plane = 1e9;
    float iter_norm = 0.0;

    for (int i = 0; i < uMaxIter; ++i) {
        r = length(z);
        if (r > 2.5) break;
        min_r = min(min_r, r);
        min_plane = min(min_plane, min(abs(z.z), min(abs(z.y), abs(z.x))));
        iter_norm = float(i + 1) / float(uMaxIter);

        float theta = acos(clamp(z.z / max(r, 1e-12), -1.0, 1.0));
        float phi = atan(z.y, z.x);
        float rp_m1 = pow(max(r, 1e-12), power - 1.0);
        dr = rp_m1 * power * dr + (is_jb ? 0.0 : 1.0);
        float zr = rp_m1 * r;
        theta *= power;
        phi *= power;
        float st = sin(theta);
        z = zr * vec3(st * cos(phi), st * sin(phi), cos(theta)) + c_add;
    }
    r = length(z);
    out_trap = vec3(min_r, min_plane, iter_norm);
    return 0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6);
#elif FRACTAL_TYPE == 9
    vec4 q = vec4(p, 1.0);
    vec4 q0 = q;
    float scale = uParamA;
    float abs_scale = abs(scale);
    float min_r2 = 1e9;
    float min_ax = 1e9;
    float iter_norm = 0.0;

    for (int i = 0; i < uMaxIter; ++i) {
        q.xyz = clamp(q.xyz, -1.0, 1.0) * 2.0 - q.xyz;
        float r2 = dot(q.xyz, q.xyz);
        min_r2 = min(min_r2, r2);
        min_ax = min(min_ax, abs(q.y));
        iter_norm = float(i + 1) / float(uMaxIter);

        if (r2 < 0.25) {
            q *= 4.0;
        } else if (r2 < 1.0) {
            q /= r2;
        }
        q.xyz = q.xyz * scale + q0.xyz;
        q.w   = q.w   * abs_scale + 1.0;
        if (dot(q.xyz, q.xyz) > 1e6) break;
    }
    out_trap = vec3(sqrt(min_r2), min_ax, iter_norm);
    return (length(q.xyz) - abs(scale - 1.0)) / max(abs(q.w), 1e-6)
           - pow(abs_scale, 1.0 - float(uMaxIter));
#elif FRACTAL_TYPE == 11
    vec3 q = p;
    float de_fac = 1.0;
    vec3 csize = uQuatC.xyz;
    float r_val = uQuatC.w;
    float min_r2 = 1e9;
    float min_z = 1e9;

    for (int i = 0; i < uMaxIter; ++i) {
        q = 2.0 * clamp(q, -csize, csize) - q;
        float r2 = dot(q, q);
        min_r2 = min(min_r2, r2);
        min_z = min(min_z, abs(q.z));
        float k = max(r_val / max(r2, 1e-12), 1.0);
        q *= k;
        de_fac *= k;
    }
    float rxy = length(q.xy);
    float r3 = length(q);
    out_trap = vec3(sqrt(min_r2), min_z, clamp(log2(max(de_fac, 1.0)) * 0.08, 0.0, 1.0));
    float d_klein = 0.85 * max(rxy - 0.92784, abs(rxy * q.z) / max(r3, 1e-9)) / max(de_fac, 1e-9);
    float d_env = length(p) - 2.45;
    return max(d_klein, d_env);
#elif FRACTAL_TYPE == 12
    vec3 q = p;
    float dr = 1.0;
    float sc = uParamA;
    float c1 = cos(uQuatC.x), s1 = sin(uQuatC.x);
    float c2 = cos(uQuatC.y), s2 = sin(uQuatC.y);
    float min_r2 = 1e9;
    float min_ax = 1e9;

    for (int i = 0; i < uMaxIter; ++i) {
        float nx = c1 * q.x - s1 * q.y;
        float ny = s1 * q.x + c1 * q.y;
        q.x = nx; q.y = ny;
        float ny2 = c2 * q.y - s2 * q.z;
        float nz2 = s2 * q.y + c2 * q.z;
        q.y = ny2; q.z = nz2;

        q = abs(q);
        if (q.x < q.y) { float t = q.x; q.x = q.y; q.y = t; }
        if (q.x < q.z) { float t = q.x; q.x = q.z; q.z = t; }
        if (q.y < q.z) { float t = q.y; q.y = q.z; q.z = t; }

        min_r2 = min(min_r2, dot(q, q));
        min_ax = min(min_ax, abs(q.z));

        q.x = q.x * sc - (sc - 1.0);
        q.y = q.y * sc - (sc - 1.0);
        q.z = q.z * sc;
        if (q.z > 0.5 * (sc - 1.0)) q.z -= (sc - 1.0);
        dr *= sc;
    }
    vec3 bq = abs(q) - vec3(1.0);
    float box_d = length(max(bq, vec3(0.0))) + min(max(bq.x, max(bq.y, bq.z)), 0.0);
    out_trap = vec3(sqrt(min_r2), min_ax, clamp(float(uMaxIter) * 0.04, 0.0, 1.0));
    return box_d / dr;
#else
    vec4 q = vec4(p, 0.0);
    vec4 c = uQuatC;
    float dr = 1.0;
    float min_r2 = 1e9;
    float min_w = 1e9;
    float iter_norm = 0.0;

    for (int i = 0; i < uMaxIter; ++i) {
        float r2 = dot(q, q);
        if (r2 > 16.0) break;
        min_r2 = min(min_r2, r2);
        min_w = min(min_w, abs(q.w));
        iter_norm = float(i + 1) / float(uMaxIter);

        dr = 2.0 * sqrt(r2) * dr;
        q = vec4(q.x * q.x - dot(q.yzw, q.yzw), 2.0 * q.x * q.yzw) + c;
    }
    float r = length(q);
    out_trap = vec3(sqrt(min_r2), min_w, iter_norm);
    return 0.5 * r * log(max(r, 1e-6)) / max(dr, 1e-6);
#endif
}

float eval_3d_de_df3(df3 p, out vec3 out_trap) {
#if FRACTAL_TYPE >= 14
    return eval_3d_de(vec3(p.x.hi + p.x.lo, p.y.hi + p.y.lo, p.z.hi + p.z.lo), out_trap);
#elif FRACTAL_TYPE == 9
    df qx = p.x, qy = p.y, qz = p.z;
    df qw = df_make1(1.0);
    float scale = uParamA;
    float abs_scale = abs(scale);
    float min_r2 = 1e9, min_ax = 1e9, iter_norm = 0.0;

    for (int i = 0; i < uMaxIter; ++i) {
        qx = df_sub(df_mul_f(df_clamp(qx, -1.0, 1.0), 2.0), qx);
        qy = df_sub(df_mul_f(df_clamp(qy, -1.0, 1.0), 2.0), qy);
        qz = df_sub(df_mul_f(df_clamp(qz, -1.0, 1.0), 2.0), qz);
        df r2 = df_add(df_add(df_sqr(qx), df_sqr(qy)), df_sqr(qz));
        min_r2 = min(min_r2, r2.hi);
        min_ax = min(min_ax, abs(qy.hi));
        iter_norm = float(i + 1) / float(uMaxIter);

        if (r2.hi < 0.25) {
            qx = df_mul_f(qx, 4.0); qy = df_mul_f(qy, 4.0); qz = df_mul_f(qz, 4.0); qw = df_mul_f(qw, 4.0);
        } else if (r2.hi < 1.0) {
            df inv = df_div(df_make1(1.0), r2);
            qx = df_mul(qx, inv); qy = df_mul(qy, inv); qz = df_mul(qz, inv); qw = df_mul(qw, inv);
        }
        qx = df_add(df_mul_f(qx, scale), p.x);
        qy = df_add(df_mul_f(qy, scale), p.y);
        qz = df_add(df_mul_f(qz, scale), p.z);
        qw = df_add(df_mul_f(qw, abs_scale), df_make1(1.0));
        if (qx.hi * qx.hi + qy.hi * qy.hi + qz.hi * qz.hi > 1e6) break;
    }
    df r = df_sqrt(df_add(df_add(df_sqr(qx), df_sqr(qy)), df_sqr(qz)));
    out_trap = vec3(sqrt(max(min_r2, 0.0)), min_ax, iter_norm);
    return (df_to_f(r) - abs(scale - 1.0)) / max(abs(df_to_f(qw)), 1e-12)
           - pow(abs_scale, 1.0 - float(uMaxIter));
#elif FRACTAL_TYPE == 11
    df qx = p.x, qy = p.y, qz = p.z;
    df de_fac = df_make1(1.0);
    float cx = uQuatC.x, cy = uQuatC.y, cz = uQuatC.z, rv = uQuatC.w;
    float min_r2 = 1e9, min_z = 1e9;

    for (int i = 0; i < uMaxIter; ++i) {
        qx = df_sub(df_mul_f(df_clamp(qx, -cx, cx), 2.0), qx);
        qy = df_sub(df_mul_f(df_clamp(qy, -cy, cy), 2.0), qy);
        qz = df_sub(df_mul_f(df_clamp(qz, -cz, cz), 2.0), qz);
        df r2 = df_add(df_add(df_sqr(qx), df_sqr(qy)), df_sqr(qz));
        min_r2 = min(min_r2, r2.hi);
        min_z = min(min_z, abs(qz.hi));
        if (r2.hi < rv && r2.hi > 1e-24) {
            df k = df_div(df_make1(rv), r2);
            qx = df_mul(qx, k); qy = df_mul(qy, k); qz = df_mul(qz, k);
            de_fac = df_mul(de_fac, k);
        }
    }
    df rxy = df_sqrt(df_add(df_sqr(qx), df_sqr(qy)));
    df r3  = df_sqrt(df_add(df_add(df_sqr(qx), df_sqr(qy)), df_sqr(qz)));
    float rxyf = df_to_f(rxy);
    float r3f = max(df_to_f(r3), 1e-12);
    float d_klein = 0.85 * max(rxyf - 0.92784, abs(rxyf * df_to_f(qz)) / r3f) / max(df_to_f(de_fac), 1e-12);
    float d_env = length(vec3(p.x.hi, p.y.hi, p.z.hi)) - 2.45;
    out_trap = vec3(sqrt(max(min_r2, 0.0)), min_z, clamp(log2(max(de_fac.hi, 1.0)) * 0.08, 0.0, 1.0));
    return max(d_klein, d_env);
#elif FRACTAL_TYPE == 12
    df qx = p.x, qy = p.y, qz = p.z;
    float dr = 1.0;
    float sc = uParamA;
    float c1 = cos(uQuatC.x), s1 = sin(uQuatC.x);
    float c2 = cos(uQuatC.y), s2 = sin(uQuatC.y);
    float min_r2 = 1e9, min_ax = 1e9;

    for (int i = 0; i < uMaxIter; ++i) {
        df nx = df_sub(df_mul_f(qx, c1), df_mul_f(qy, s1));
        df ny = df_add(df_mul_f(qx, s1), df_mul_f(qy, c1));
        qx = nx; qy = ny;
        df ny2 = df_sub(df_mul_f(qy, c2), df_mul_f(qz, s2));
        df nz2 = df_add(df_mul_f(qy, s2), df_mul_f(qz, c2));
        qy = ny2; qz = nz2;

        qx = df_abs(qx); qy = df_abs(qy); qz = df_abs(qz);
        if (df_lt(qx, qy)) { df t = qx; qx = qy; qy = t; }
        if (df_lt(qx, qz)) { df t = qx; qx = qz; qz = t; }
        if (df_lt(qy, qz)) { df t = qy; qy = qz; qz = t; }

        min_r2 = min(min_r2, qx.hi * qx.hi + qy.hi * qy.hi + qz.hi * qz.hi);
        min_ax = min(min_ax, abs(qz.hi));

        df off = df_make1(sc - 1.0);
        qx = df_sub(df_mul_f(qx, sc), off);
        qy = df_sub(df_mul_f(qy, sc), off);
        qz = df_mul_f(qz, sc);
        if (qz.hi > 0.5 * (sc - 1.0)) qz = df_sub(qz, off);
        dr *= sc;
    }
    float bx = df_to_f(df_sub(df_abs(qx), df_make1(1.0)));
    float by = df_to_f(df_sub(df_abs(qy), df_make1(1.0)));
    float bz = df_to_f(df_sub(df_abs(qz), df_make1(1.0)));
    vec3 bq = vec3(bx, by, bz);
    float box_d = length(max(bq, vec3(0.0))) + min(max(bq.x, max(bq.y, bq.z)), 0.0);
    out_trap = vec3(sqrt(max(min_r2, 0.0)), min_ax, clamp(float(uMaxIter) * 0.04, 0.0, 1.0));
    return box_d / dr;
#elif FRACTAL_TYPE == 10
    df qx = p.x, qy = p.y, qz = p.z, qw = df_make1(0.0);
    df cx = df_make1(uQuatC.x), cy = df_make1(uQuatC.y), cz = df_make1(uQuatC.z), cw = df_make1(uQuatC.w);
    float dr = 1.0, min_r2 = 1e9, min_w = 1e9, iter_norm = 0.0;

    for (int i = 0; i < uMaxIter; ++i) {
        df r2 = df_add(df_add(df_sqr(qx), df_sqr(qy)), df_add(df_sqr(qz), df_sqr(qw)));
        if (r2.hi > 16.0) break;
        min_r2 = min(min_r2, r2.hi);
        min_w = min(min_w, abs(qw.hi));
        iter_norm = float(i + 1) / float(uMaxIter);
        dr = 2.0 * sqrt(max(r2.hi, 0.0)) * dr;

        df nx = df_add(df_sub(df_sqr(qx), df_add(df_add(df_sqr(qy), df_sqr(qz)), df_sqr(qw))), cx);
        df ny = df_add(df_mul_f(df_mul(qx, qy), 2.0), cy);
        df nz = df_add(df_mul_f(df_mul(qx, qz), 2.0), cz);
        df nw = df_add(df_mul_f(df_mul(qx, qw), 2.0), cw);
        qx = nx; qy = ny; qz = nz; qw = nw;
    }
    float r = sqrt(max(qx.hi * qx.hi + qy.hi * qy.hi + qz.hi * qz.hi + qw.hi * qw.hi, 1e-12));
    out_trap = vec3(sqrt(max(min_r2, 0.0)), min_w, iter_norm);
    return 0.5 * r * log(max(r, 1e-6)) / max(dr, 1e-6);
#else
    df zx = p.x, zy = p.y, zz = p.z;
    float dr = 1.0, r = 0.0;
    float power = uParamA;
    bool is_jb = (FRACTAL_TYPE == 13);
    df cx = p.x;
    df cy = p.y;
    df cz = p.z;
    if (is_jb) {
        cx = df_make1(uQuatC.x);
        cy = df_make1(uQuatC.y);
        cz = df_make1(uQuatC.z);
    }
    float min_r = 1e9, min_plane = 1e9, iter_norm = 0.0;

    for (int i = 0; i < uMaxIter; ++i) {
        df r2 = df_add(df_add(df_sqr(zx), df_sqr(zy)), df_sqr(zz));
        r = sqrt(max(r2.hi, 0.0));
        if (r > 2.5) break;
        min_r = min(min_r, r);
        min_plane = min(min_plane, min(abs(zz.hi), min(abs(zy.hi), abs(zx.hi))));
        iter_norm = float(i + 1) / float(uMaxIter);

        float theta = acos(clamp(df_to_f(zz) / max(r, 1e-12), -1.0, 1.0));
        float phi = atan(df_to_f(zy), df_to_f(zx));
        float rp_m1 = pow(max(r, 1e-12), power - 1.0);
        dr = rp_m1 * power * dr + (is_jb ? 0.0 : 1.0);
        float zr = rp_m1 * r;
        theta *= power;
        phi *= power;
        float st = sin(theta);
        zx = df_add(df_make1(zr * st * cos(phi)), cx);
        zy = df_add(df_make1(zr * st * sin(phi)), cy);
        zz = df_add(df_make1(zr * cos(theta)),    cz);
    }
    r = sqrt(max(zx.hi * zx.hi + zy.hi * zy.hi + zz.hi * zz.hi, 1e-12));
    out_trap = vec3(min_r, min_plane, iter_norm);
    return 0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6);
#endif
}

float eval_3d_de_only(vec3 p) {
    vec3 dummy;
    return eval_3d_de(p, dummy);
}

float eval_3d_de_df3_only(df3 p) {
    vec3 dummy;
    return eval_3d_de_df3(p, dummy);
}

df3 df3_add_f3(df3 p, vec3 v) {
    return df3(df_add(p.x, df_make1(v.x)), df_add(p.y, df_make1(v.y)), df_add(p.z, df_make1(v.z)));
}

vec3 calc_3d_normal(vec3 p, df3 p_df, float eps) {
    const vec2 k = vec2(1.0, -1.0);
    vec3 n;
#if DEEP_DF32 == 1
    n = k.xyy * eval_3d_de_df3_only(df3_add_f3(p_df, k.xyy * eps))
      + k.yyx * eval_3d_de_df3_only(df3_add_f3(p_df, k.yyx * eps))
      + k.yxy * eval_3d_de_df3_only(df3_add_f3(p_df, k.yxy * eps))
      + k.xxx * eval_3d_de_df3_only(df3_add_f3(p_df, k.xxx * eps));
#else
    n = k.xyy * eval_3d_de_only(p + k.xyy * eps)
      + k.yyx * eval_3d_de_only(p + k.yyx * eps)
      + k.yxy * eval_3d_de_only(p + k.yxy * eps)
      + k.xxx * eval_3d_de_only(p + k.xxx * eps);
#endif
    float len = length(n);
    return (len > 1e-14) ? (n / len) : vec3(0.0, 1.0, 0.0);
}

float calc_3d_ao(vec3 p, df3 p_df, vec3 n, float scale) {
    float occ = 0.0;
    float weight = 1.0;
    for (int i = 1; i <= 5; ++i) {
        float h = scale * (0.015 + 0.075 * float(i * i) * 0.25);
#if DEEP_DF32 == 1
        float d = eval_3d_de_df3_only(df3_add_f3(p_df, n * h));
#else
        float d = eval_3d_de_only(p + n * h);
#endif
        occ += clamp((h - d) / max(h, 1e-10), 0.0, 1.0) * weight;
        weight *= 0.62;
    }
    return clamp(1.0 - 0.85 * occ, 0.05, 1.0);
}

float calc_3d_soft_shadow(vec3 ro, df3 ro_df, vec3 rd, float mint, float maxt, float k) {
    float res = 1.0;
    float t = mint;
    float ph = 1e10;
    int max_it = (uDetailScale > 1.05) ? 16 : 32;
    for (int i = 0; i < max_it && t < maxt; ++i) {
#if DEEP_DF32 == 1
        float h = eval_3d_de_df3_only(df3_add_f3(ro_df, rd * t));
#else
        float h = eval_3d_de_only(ro + rd * t);
#endif
        if (h < mint * 0.22) return 0.0;
        float y = (i == 0) ? 0.0 : (h * h / (2.0 * ph));
        float d = sqrt(max(0.0, h * h - y * y));
        res = min(res, k * d / max(1e-9, t - y));
        ph = h;
        t += clamp(h, mint * 0.5, 0.35);
    }
    return clamp(res, 0.0, 1.0);
}

vec3 palette_3d_albedo(vec3 trap, int palette_id) {
    float t0 = clamp(trap.x, 0.0, 2.0);
    float t1 = clamp(trap.y, 0.0, 1.5);
    float phase = t0 * 2.8 + t1 * 2.0 + trap.z * 1.8;
    float L, C, H;
    eval_palette_lch(phase, palette_id, L, C, H);
    L = clamp(0.18 + 0.82 * L, 0.36, 0.90);
    return oklchToLinearP3(L, max(C, 0.0), H);
}

vec3 background_3d(vec3 rd, int palette_id) {
    float g = clamp(0.5 + 0.5 * rd.y, 0.0, 1.0);
    int pal = palette_id & 7;
    vec3 bot = vec3(0.012, 0.015, 0.028);
    vec3 top = vec3(0.055, 0.085, 0.160);
    vec3 sun_col = vec3(1.1, 0.95, 0.78);
    if (pal == 1) {
        bot = vec3(0.022, 0.012, 0.010);
        top = vec3(0.105, 0.052, 0.030);
    } else if (pal == 2 || pal == 5) {
        bot = vec3(0.010, 0.022, 0.024);
        top = vec3(0.032, 0.095, 0.115);
    } else if (pal == 3 || pal == 4) {
        bot = vec3(0.020, 0.010, 0.030);
        top = vec3(0.080, 0.035, 0.130);
    } else if (pal == 6 || pal == 7) {
        bot = vec3(0.015, 0.016, 0.020);
        top = vec3(0.060, 0.065, 0.078);
    }
    vec3 sky = mix(bot, top, smoothstep(0.0, 1.0, g));
    vec3 sun_dir = normalize(vec3(0.62, 0.72, 0.32));
    float sun_s = pow(max(dot(rd, sun_dir), 0.0), 24.0);
    return sky + sun_col * (sun_s * 0.45);
}

float hash31(vec3 p) {
    vec3 q = fract(p * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}

vec3 hash33(vec3 p) {
    vec3 q = fract(p * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yxz + 33.33);
    return fract((q.xxy + q.yxx) * q.zyx);
}

float vnoise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
    return mix(
        mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
        mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
        u.z
    );
}

float fbm3(vec3 p_in, int octaves) {
    vec3 p = p_in;
    float sum = 0.0;
    float amp = 0.5;
    float norm = 0.0;
    for (int i = 0; i < 4; ++i) {
        if (i >= octaves) break;
        sum += amp * vnoise3(p);
        norm += amp;
        p = vec3(p.x * 0.80 - p.z * 0.60, p.y * 0.80 + p.x * 0.60, p.z * 0.80 - p.y * 0.60) * 2.03 + 17.1;
        amp *= 0.5;
    }
    return sum / max(norm, 1e-4);
}

vec2 voronoi3(vec3 p) {
    vec3 n = floor(p - 0.5);
    vec3 f = p - n;
    float md1 = 8.0;
    float md2 = 8.0;
    for (int k = 0; k <= 1; ++k) {
        for (int j = 0; j <= 1; ++j) {
            for (int i = 0; i <= 1; ++i) {
                vec3 g = vec3(float(i), float(j), float(k));
                vec3 o = hash33(n + g);
                vec3 r = g + o - f;
                float d = dot(r, r);
                if (d < md1) {
                    md2 = md1;
                    md1 = d;
                } else if (d < md2) {
                    md2 = d;
                }
            }
        }
    }
    float f1 = sqrt(md1);
    return vec2(f1, sqrt(md2) - f1);
}

float mat_height(vec3 tp, int mat) {
    if (mat == 0) {
        float w = fbm3(tp * 0.55, 2);
        float vein = pow(1.0 - abs(sin(tp.x * 2.2 + tp.z * 1.4 + w * 5.2)), 4.0);
        float pores = vnoise3(tp * 6.5);
        return -vein * 0.45 + pores * 0.22;
    } else if (mat == 1) {
        float w = fbm3(tp * 0.65, 2);
        float dam = 0.5 + 0.5 * sin(tp.x * 5.0 + w * 7.0);
        vec2 vor = voronoi3(tp * 1.6);
        return -vor.x * 0.65 + dam * 0.25;
    } else if (mat == 2) {
        vec2 vor = voronoi3(tp * 1.4);
        float edge = smoothstep(0.12, 0.0, vor.y);
        return vor.x * 0.45 - edge * 0.55;
    } else if (mat == 3) {
        vec2 vor = voronoi3(tp * 1.6);
        float cracks = smoothstep(0.14, 0.01, vor.y);
        float org = fbm3(tp * 1.3, 2);
        return org * 0.55 - cracks * 0.70;
    }
    float cloud = fbm3(tp * 0.7, 2);
    float fiber = vnoise3(tp * 4.2 + cloud * 1.5);
    return cloud * 0.50 + fiber * 0.30;
}

vec3 perturb_3d_normal(vec3 tp, vec3 n, int mat, float strength, float fade) {
    float h = 0.015;
    float h0 = mat_height(tp, mat);
    float gx = (mat_height(tp + vec3(h, 0.0, 0.0), mat) - h0) / h;
    float gy = (mat_height(tp + vec3(0.0, h, 0.0), mat) - h0) / h;
    float gz = (mat_height(tp + vec3(0.0, 0.0, h), mat) - h0) / h;
    vec3 g = vec3(gx, gy, gz);
    vec3 g_tan = g - n * dot(g, n);
    return normalize(n - g_tan * (strength * fade));
}

float calc_3d_sss(vec3 p, df3 p_df, vec3 n_geo, vec3 nb, vec3 l_key, vec3 v, float sss_scale) {
    vec3 l_sss = normalize(l_key - n_geo * 0.35);
    float h1 = sss_scale * 0.35;
    float h2 = sss_scale * 0.85;
    float h3 = sss_scale * 1.65;
    float d1, d2, d3;
#if DEEP_DF32 == 1
    d1 = eval_3d_de_df3_only(df3_add_f3(p_df, l_sss * h1));
    d2 = eval_3d_de_df3_only(df3_add_f3(p_df, l_sss * h2));
    d3 = eval_3d_de_df3_only(df3_add_f3(p_df, l_sss * h3));
#else
    d1 = eval_3d_de_only(p + l_sss * h1);
    d2 = eval_3d_de_only(p + l_sss * h2);
    d3 = eval_3d_de_only(p + l_sss * h3);
#endif
    float trans = clamp((d1 / max(h1, 1e-6)) * 0.50 + (d2 / max(h2, 1e-6)) * 0.35 + (d3 / max(h3, 1e-6)) * 0.15, 0.0, 1.0);
    float fwd_scatter = pow(clamp(dot(v, -l_key + nb * 0.4), 0.0, 1.0), 3.0);
    float wrap_diff = 0.5 + 0.5 * dot(nb, -l_key);
    return trans * (0.35 + 0.65 * wrap_diff + 0.55 * fwd_scatter);
}

void main() {
    vec2 fragCoord = gl_FragCoord.xy + uTileOffset;
    vec2 jit = r2_jitter(uSampleIndex);
    float aspect = uFullRes.x / uFullRes.y;
    float u = (2.0 * (fragCoord.x + jit.x) / uFullRes.x - 1.0) * aspect;
    float v = 2.0 * (fragCoord.y + jit.y) / uFullRes.y - 1.0;

    vec3 ro = uCamPos;
    df3 ro_df = df3(df_make(uCamPos.x, uCamPosLo.x),
                    df_make(uCamPos.y, uCamPosLo.y),
                    df_make(uCamPos.z, uCamPosLo.z));
    vec3 right = uCamRight;
    vec3 up = uCamUp;
    vec3 fwd = uCamFwd;
    vec3 rd = normalize(fwd + (u * uFovTan) * right + (v * uFovTan) * up);

    if (uSampleIndex > 0 && (uFlags & FLAG_ENABLE_DOF) != 0 && uDofAperture > 1e-9) {
        uint pix_hash = uint(fragCoord.x) * 73856093u ^ uint(fragCoord.y) * 19349663u;
        vec2 lens = r2_disk(uint(uSampleIndex) + pix_hash) * uDofAperture;
        vec3 lens_off = right * lens.x + up * lens.y;
        float focus_t = max(uFocusDist, uCamDE * 0.6);
        vec3 focus_delta = rd * focus_t - lens_off;
        ro += lens_off;
#if DEEP_DF32 == 1
        ro_df = df3_add_f3(ro_df, lens_off);
#endif
        rd = normalize(focus_delta);
    }

    float cone_mult = mix(0.40, 0.16, min(1.0, float(uSampleIndex) / 16.0));
    float min_eps = (DEEP_DF32 == 1) ? 1e-11 : 1.5e-7;

    float bound_r = bound_radius_3d_gpu();
    float b = dot(ro, rd);
    float c_sph = dot(ro, ro) - bound_r * bound_r;
    float disc = b * b - c_sph;

    bool hit = false;
    float t = 0.0;
    vec3 hit_trap = vec3(0.0);
    float vol_glow = 0.0;

    if (disc >= 0.0) {
        float sqrt_d = sqrt(disc);
        float t_min = max(uNearT, -b - sqrt_d);
        float t_max = min(uMaxDist, -b + sqrt_d);

        if (t_max > t_min) {
            t = t_min;
            float omega = (DEEP_DF32 == 1) ? 1.12 : 1.22;
            if (FRACTAL_TYPE >= 14) omega = 1.0;
            float step_scale = step_scale_3d_gpu();
            float prev_d = 0.0;
            float step_len = 0.0;
            float glow_scale = max(uCamDE * 0.25, 1e-5);

            for (int i = 0; i < uMaxSteps && t < t_max; ++i) {
                float d;
#if DEEP_DF32 == 1
                df3 pos_df = df3_add_f3(ro_df, rd * t);
                d = eval_3d_de_df3(pos_df, hit_trap);
#else
                vec3 pos = ro + rd * t;
                d = eval_3d_de(pos, hit_trap);
#endif

                if (omega > 1.0 && d + prev_d < step_len) {
                    t -= step_len * (omega - 1.0) / omega;
                    omega = 1.0;
#if DEEP_DF32 == 1
                    d = eval_3d_de_df3(df3_add_f3(ro_df, rd * t), hit_trap);
#else
                    d = eval_3d_de(ro + rd * t, hit_trap);
#endif
                }

                float gx = max(d, 0.0) / max(glow_scale, t * 0.06);
                vol_glow += 1.0 / (1.0 + gx * gx);

                float surf_eps = max(min_eps, t * uPixelCone * cone_mult * uDetailScale);
                if (d < surf_eps) {
                    hit = true;
                    break;
                }

                prev_d = d;
                step_len = (FRACTAL_TYPE >= 14) ? (d * step_scale) : (d * omega);
                t += step_len;
            }
        }
    }

    vec3 bg = background_3d(rd, uPaletteId);
    vec3 rgb = bg;
    float glow_norm = clamp(vol_glow / float(max(uMaxSteps, 1)), 0.0, 1.0);

    if (hit) {
        vec3 pos = ro + rd * t;
        df3 pos_df = ro_df;
        if (DEEP_DF32 == 1) pos_df = df3_add_f3(ro_df, rd * t);
        float eps = max(min_eps, t * uPixelCone * (cone_mult * 1.45) * uDetailScale);
        vec3 N = calc_3d_normal(pos, pos_df, eps);
        vec3 V = -rd;

        vec3 L_key = normalize(0.55 * normalize(vec3(0.62, 0.72, 0.32)) + 0.45 * normalize(V + 0.35 * up + 0.25 * right));
        vec3 L_fill = normalize(-0.6 * right + 0.4 * up - 0.5 * fwd);
        vec3 H_key = normalize(L_key + V);

        float ao_scale = clamp(t * 0.32, eps * 5.0, 0.85);
        float ao = calc_3d_ao(pos, pos_df, N, ao_scale);
        float sh_max = clamp(t * 4.5, eps * 90.0, 4.5);
        vec3 sh_ro = pos + N * (eps * 3.5);
        df3 sh_ro_df = ro_df;
        if (DEEP_DF32 == 1) sh_ro_df = df3_add_f3(pos_df, N * (eps * 3.5));
        float sh = calc_3d_soft_shadow(sh_ro, sh_ro_df, L_key, max(eps * 4.5, min_eps * 8.0), sh_max, 10.0);

        vec3 albedo = palette_3d_albedo(hit_trap, uPaletteId);
        vec3 N_geo = N;
        bool hiq = (uDetailScale <= 1.05);
        int oct = hiq ? 4 : 1;
        float tex_scale = clamp(2.6 / max(uCamDE, 0.025), 3.0, 220.0);
        vec3 tp = pos * tex_scale;
        float bump_fade = clamp(1.0 - eps * tex_scale * 2.2, 0.0, 1.0);

        int mat = ((uMaterialId % 5) + 5) % 5;
        float bump_strength = 0.085;
        if (mat == 1) bump_strength = 0.14;
        else if (mat == 2) bump_strength = 0.13;
        else if (mat == 3) bump_strength = 0.11;
        else if (mat == 4) bump_strength = 0.065;

        vec3 Nb = N_geo;
        if (hiq && bump_fade > 0.02) {
            Nb = perturb_3d_normal(tp, N_geo, mat, bump_strength, bump_fade);
        }

        float ndl = max(dot(Nb, L_key), 0.0);
        float ndv = max(dot(Nb, V), 0.0);
        float ndh = max(dot(Nb, H_key), 0.0);

        float rough = 0.26;
        float metallic = 0.08;
        float refl_amt = 0.14;
        vec3 emissive = vec3(0.0);
        vec3 spec_tint = vec3(1.0);
        vec3 sss_term = vec3(0.0);

        if (mat == 0) {
            float warp = fbm3(tp * 0.55, oct);
            float vein = pow(1.0 - abs(sin(tp.x * 2.2 + tp.z * 1.4 + warp * 5.2)), 6.0);
            float speckle = hiq ? ((vnoise3(tp * 8.0) - 0.5) * 0.06) : 0.0;
            albedo = max(mix(albedo * 0.92 + 0.14, albedo * 0.28 + vec3(0.06, 0.08, 0.12), vein * 0.72) + speckle, vec3(0.0));
            rough = mix(0.14, 0.36, vein);
            metallic = 0.04;
            refl_amt = 0.26;
            if (hiq) {
                float sss_scale = clamp(t * 0.24, eps * 8.0, 0.55);
                float sss = calc_3d_sss(pos, pos_df, N_geo, Nb, L_key, V, sss_scale);
                vec3 warm_sss = mix(vec3(1.0, 0.86, 0.72), albedo * 1.2 + vec3(0.25, 0.20, 0.14), 0.45);
                sss_term = warm_sss * (sss * 0.22);
            }
        } else if (mat == 1) {
            float warp = fbm3(tp * 0.65, oct);
            float damascus = 0.5 + 0.5 * sin(tp.x * 5.0 + warp * 7.0);
            vec2 vor = hiq ? voronoi3(tp * 1.6) : vec2(0.35, 0.25);
            float ridge = smoothstep(0.16, 0.74, hit_trap.x) * (0.78 + 0.22 * damascus);
            vec3 gold_col = vec3(0.98, 0.76, 0.32) * (0.86 + 0.18 * (1.0 - vor.x) + 0.08 * damascus);
            vec3 obs_col = vec3(0.04, 0.045, 0.06);
            albedo = mix(obs_col, gold_col, ridge);
            rough = mix(0.11, 0.29, vor.x * 0.6 + 0.4 * (1.0 - ridge));
            metallic = mix(0.58, 0.95, ridge);
            refl_amt = 0.56;
            spec_tint = mix(vec3(0.90, 0.95, 1.0), albedo, metallic);
        } else if (mat == 2) {
            vec2 vor = hiq ? voronoi3(tp * 1.4) : vec2(0.35, 0.25);
            float fbm_lo = fbm3(tp * 0.9, oct);
            float thin_film = (1.0 - ndv) * 4.5 + hit_trap.x * 2.4 + vor.x * 2.6 + fbm_lo * 1.2;
            vec3 irid = oklchToLinearP3(0.76, 0.18, thin_film);
            float facet_edge = smoothstep(0.12, 0.0, vor.y);
            albedo = mix(albedo, irid, 0.60);
            rough = mix(0.09, 0.22, vor.x);
            metallic = 0.26;
            refl_amt = 0.48;
            spec_tint = mix(vec3(1.0), irid, 0.50) + vec3(0.25) * facet_edge;
            emissive = irid * (0.14 * (1.0 - ao) + 0.14 * pow(1.0 - ndv, 2.5) + 0.22 * facet_edge);
        } else if (mat == 3) {
            float warp = fbm3(tp * 0.7, oct);
            vec2 vor = hiq ? voronoi3(tp * 1.6) : vec2(0.35, 0.25);
            float cracks = smoothstep(0.14, 0.01, vor.y);
            float vein = max(smoothstep(0.32, 0.04, hit_trap.y) * smoothstep(0.15, 0.85, hit_trap.z), cracks * smoothstep(0.25, 0.85, ao));
            vec3 vein_col = oklchToLinearP3(0.84, 0.23, 3.0 + hit_trap.x * 3.2 + warp * 1.4);
            albedo = albedo * 0.18 + 0.015;
            rough = mix(0.16, 0.34, 1.0 - cracks);
            metallic = 0.16;
            refl_amt = 0.30;
            emissive = vein_col * (vein * 2.75);
        } else {
            float cloud = fbm3(tp * 0.7, oct);
            vec3 jade_base = mix(vec3(0.07, 0.36, 0.24), albedo * vec3(0.55, 1.15, 0.85), 0.38);
            albedo = mix(jade_base * 0.82, jade_base * 1.18, cloud);
            rough = mix(0.13, 0.26, cloud);
            metallic = 0.05;
            refl_amt = 0.36;
            if (hiq) {
                float sss_scale = clamp(t * 0.24, eps * 8.0, 0.55);
                float sss = calc_3d_sss(pos, pos_df, N_geo, Nb, L_key, V, sss_scale);
                float fwd_scatter = pow(clamp(dot(V, -L_key + Nb * 0.4), 0.0, 1.0), 3.0);
                vec3 sss_col = mix(vec3(0.18, 0.92, 0.56), albedo * 1.35 + vec3(0.12, 0.45, 0.25), 0.35);
                sss_term = sss_col * sss * (0.75 + 1.45 * fwd_scatter);
            }
        }

        float a2 = rough * rough * rough * rough;
        float denom_ggx = ndh * ndh * (a2 - 1.0) + 1.0;
        float D_ggx = a2 / max(3.14159265 * denom_ggx * denom_ggx, 1e-5);
        vec3 F0 = mix(vec3(0.045), albedo, metallic);
        vec3 F = F0 + (1.0 - F0) * pow(1.0 - ndv, 5.0);
        vec3 spec = spec_tint * (D_ggx * F * ndl * 0.45);

        vec3 key_col  = vec3(1.25, 1.15, 1.02);
        vec3 fill_col = vec3(0.32, 0.48, 0.78);
        vec3 rim_col  = vec3(0.55, 0.76, 1.05);

        vec3 diff_col = albedo * (1.0 - 0.75 * metallic);
        vec3 lit = diff_col * (key_col * (ndl * (0.24 + 0.76 * sh) * (0.58 + 0.42 * ao) * 1.25)
                             + fill_col * (max(dot(Nb, L_fill), 0.0) * 0.54 * ao)
                             + vec3(0.26, 0.30, 0.38) * ((0.5 + 0.5 * Nb.y) * ao))
                 + key_col * (spec * (0.30 + 0.70 * sh) * (0.45 + 0.55 * ao))
                 + rim_col * (pow(1.0 - ndv, 3.0) * ao * 0.44)
                 + emissive
                 + sss_term;

        if ((uFlags & FLAG_ENABLE_REFL) != 0 && refl_amt > 0.08 && hiq) {
            vec3 R = reflect(-V, Nb);
            if (dot(R, N_geo) < 0.05) {
                R = normalize(R - N_geo * (dot(R, N_geo) - 0.05));
            }
            vec3 env = background_3d(R, uPaletteId) * 1.6;
            float rt = max(eps * 6.0, min_eps * 16.0);
            float r_max = min(bound_r * 1.5, max(t * 2.5, 0.5));
            bool rhit = false;
            vec3 rtrap = vec3(0.0);
            for (int ri = 0; ri < 44 && rt < r_max; ++ri) {
#if DEEP_DF32 == 1
                float rd_d = eval_3d_de_df3(df3_add_f3(pos_df, R * rt), rtrap);
#else
                float rd_d = eval_3d_de(pos + R * rt, rtrap);
#endif
                if (rd_d < max(eps * 2.0, rt * uPixelCone * 1.2)) {
                    rhit = true;
                    break;
                }
                rt += rd_d * 1.15;
            }
            vec3 refl_col = rhit ? (palette_3d_albedo(rtrap, uPaletteId) * (0.45 + 0.55 * ao)) : env;
            lit += refl_col * F * refl_amt;
        }

        vec3 glow_tint = mix(vec3(0.22, 0.52, 0.88), albedo, 0.45);
        lit += glow_tint * (glow_norm * uGlowStrength * 0.28);

        float fog_scale = max(uCamDE * 6.5, bound_r * 0.45);
        float fog = 1.0 - exp(-0.075 * (t / fog_scale) * (t / fog_scale));
        rgb = mix(lit, bg, clamp(fog, 0.0, 0.80));
    } else {
        rgb += vec3(0.18, 0.36, 0.65) * (glow_norm * uGlowStrength * 0.38);
    }

    vec3 out_lin = rgb;
    if (uSampleIndex > 0) {
        vec3 prev = texelFetch(uPrevAccum, ivec2(gl_FragCoord.xy), 0).rgb;
        float inv_n = 1.0 / float(uSampleIndex + 1);
        out_lin = mix(prev, rgb, inv_n);
    }
    fragColor = vec4(out_lin, 1.0);
}
`;
}
export const BLOOM_FRAG_SRC = `#version 300 es
precision highp float;

uniform sampler2D uSrc;
uniform vec2 uDstSize;
uniform int uHorizontal;
uniform float uThreshold;
uniform float uKnee;

out vec4 fragColor;

float gauss_weight(int k) {
    if (k == 0) return 0.2270270;
    if (k == 1) return 0.1945946;
    if (k == 2) return 0.1216216;
    if (k == 3) return 0.0540541;
    return 0.0162162;
}

void main() {
    vec2 inv_dst = 1.0 / uDstSize;
    vec2 uv = gl_FragCoord.xy * inv_dst;

    vec3 acc = vec3(0.0);
    for (int i = -4; i <= 4; ++i) {
        vec2 off = (uHorizontal != 0) ? vec2(float(i) * inv_dst.x * 1.4, 0.0)
                                      : vec2(0.0, float(i) * inv_dst.y * 1.4);
        vec3 c = max(texture(uSrc, clamp(uv + off, vec2(0.0), vec2(1.0))).rgb, vec3(0.0));
        if (uHorizontal != 0) {
            float lum = max(c.r, max(c.g, c.b));
            float soft = clamp(lum - uThreshold + uKnee, 0.0, 2.0 * uKnee);
            soft = (soft * soft) / max(4.0 * uKnee, 1e-4);
            float contrib = max(soft, lum - uThreshold) / max(lum, 1e-4);
            c *= clamp(contrib, 0.0, 4.0);
        }
        acc += c * gauss_weight(abs(i));
    }
    fragColor = vec4(acc, 1.0);
}
`;
export const POST_FRAG_SRC = `#version 300 es
precision highp float;

#define FLAG_ENABLE_BLOOM 8

uniform sampler2D uSrc;
uniform sampler2D uBloom;
uniform vec2 uSrcSize;
uniform vec2 uDstSize;
uniform float uExposure;
uniform float uBloomStrength;
uniform float uCasStrength;
uniform int uFlags;

out vec4 fragColor;

vec3 agx_default_contrast_approx(vec3 x) {
    vec3 x2 = x * x;
    vec3 x4 = x2 * x2;
    return + 15.5     * x4 * x2
           - 40.14    * x4 * x
           + 31.96    * x4
           - 6.868    * x2 * x
           + 0.4298   * x2
           + 0.1191   * x
           - 0.00232;
}

vec3 agx_filmic_sdr(vec3 col) {
    const mat3 agx_mat = mat3(
        vec3(0.842479062253094, 0.0423282422610123, 0.0423756549057051),
        vec3(0.0784335999999992, 0.878468636469772, 0.0784336),
        vec3(0.0792237451477643, 0.0791661274605434, 0.879142973793104)
    );
    const mat3 agx_mat_inv = mat3(
        vec3( 1.19687900512017,   -0.0528968517574562, -0.0529716355144438),
        vec3(-0.0980208811401368,  1.15190312990417,   -0.0980434501171241),
        vec3(-0.0990297440797205, -0.0989611768448433,  1.15107367264116)
    );

    vec3 v = max(col, vec3(0.0));
    v = agx_mat * v;
    v = clamp(log2(max(v, vec3(1e-7))), -12.47393, 4.026069);
    v = (v - (-12.47393)) / (4.026069 - (-12.47393));
    v = agx_default_contrast_approx(v);
    v = agx_mat_inv * v;
    v = pow(clamp(v, 0.0, 1.0), vec3(1.28));
    float luma = dot(v, vec3(0.22897, 0.69174, 0.07929));
    v = mix(vec3(luma), v, 1.22);
    return clamp(v, 0.0, 1.0);
}

vec3 sample_catmull_rom_5tap(vec2 uv, vec2 tex_size) {
    vec2 pos = uv * tex_size;
    vec2 tc1 = floor(pos - 0.5) + 0.5;
    vec2 f = pos - tc1;
    vec2 f2 = f * f;
    vec2 f3 = f2 * f;

    vec2 w0 = f2 - 0.5 * (f3 + f);
    vec2 w1 = 1.5 * f3 - 2.5 * f2 + 1.0;
    vec2 w3 = 0.5 * (f3 - f2);
    vec2 w2 = 1.0 - w0 - w1 - w3;

    vec2 w12 = w1 + w2;
    vec2 inv_sz = 1.0 / tex_size;
    vec2 tc0 = (tc1 - 1.0) * inv_sz;
    vec2 tc3 = (tc1 + 2.0) * inv_sz;
    vec2 tc12 = (tc1 + w2 / max(w12, vec2(1e-5))) * inv_sz;

    vec3 r = vec3(0.0);
    r += texture(uSrc, clamp(vec2(tc12.x, tc0.y),  vec2(0.0), vec2(1.0))).rgb * (w12.x * w0.y);
    r += texture(uSrc, clamp(vec2(tc0.x,  tc12.y), vec2(0.0), vec2(1.0))).rgb * (w0.x  * w12.y);
    r += texture(uSrc, clamp(vec2(tc12.x, tc12.y), vec2(0.0), vec2(1.0))).rgb * (w12.x * w12.y);
    r += texture(uSrc, clamp(vec2(tc3.x,  tc12.y), vec2(0.0), vec2(1.0))).rgb * (w3.x  * w12.y);
    r += texture(uSrc, clamp(vec2(tc12.x, tc3.y),  vec2(0.0), vec2(1.0))).rgb * (w12.x * w3.y);
    float wsum = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
    return max(r / max(wsum, 1e-5), vec3(0.0));
}

void main() {
    vec2 uv = gl_FragCoord.xy / uDstSize;
    vec3 col;

    if (uSrcSize.x < uDstSize.x || uSrcSize.y < uDstSize.y) {
        col = sample_catmull_rom_5tap(uv, uSrcSize);
        if (uCasStrength > 0.001) {
            vec2 step_uv = 1.0 / uSrcSize;
            vec3 n  = texture(uSrc, clamp(uv + vec2(0.0, -step_uv.y), vec2(0.0), vec2(1.0))).rgb;
            vec3 so = texture(uSrc, clamp(uv + vec2(0.0,  step_uv.y), vec2(0.0), vec2(1.0))).rgb;
            vec3 e  = texture(uSrc, clamp(uv + vec2( step_uv.x, 0.0), vec2(0.0), vec2(1.0))).rgb;
            vec3 w  = texture(uSrc, clamp(uv + vec2(-step_uv.x, 0.0), vec2(0.0), vec2(1.0))).rgb;
            vec3 mn = min(col, min(min(n, so), min(e, w)));
            vec3 mx = max(col, max(max(n, so), max(e, w)));
            vec3 amp = sqrt(clamp(min(mn, max(vec3(0.0), 1.0 - mx)) / max(mx, vec3(1e-4)), 0.0, 1.0));
            vec3 weight = amp * (-0.125 * uCasStrength);
            col = max((col + (n + so + e + w) * weight) / (1.0 + 4.0 * weight), vec3(0.0));
        }
    } else {
        ivec2 px = clamp(ivec2(gl_FragCoord.xy), ivec2(0), ivec2(uSrcSize) - ivec2(1));
        col = texelFetch(uSrc, px, 0).rgb;
        if (uCasStrength > 0.001) {
            int max_x = int(uSrcSize.x) - 1;
            int max_y = int(uSrcSize.y) - 1;
            vec3 n  = texelFetch(uSrc, ivec2(px.x, max(px.y - 1, 0)), 0).rgb;
            vec3 so = texelFetch(uSrc, ivec2(px.x, min(px.y + 1, max_y)), 0).rgb;
            vec3 e  = texelFetch(uSrc, ivec2(min(px.x + 1, max_x), px.y), 0).rgb;
            vec3 w  = texelFetch(uSrc, ivec2(max(px.x - 1, 0), px.y), 0).rgb;
            vec3 mn = min(col, min(min(n, so), min(e, w)));
            vec3 mx = max(col, max(max(n, so), max(e, w)));
            vec3 amp = sqrt(clamp(min(mn, max(vec3(0.0), 1.5 - mx)) / max(mx, vec3(1e-4)), 0.0, 1.0));
            vec3 weight = amp * (-0.08 * uCasStrength);
            col = max((col + (n + so + e + w) * weight) / (1.0 + 4.0 * weight), vec3(0.0));
        }
    }

    if ((uFlags & FLAG_ENABLE_BLOOM) != 0 && uBloomStrength > 0.001) {
        vec3 bloom = texture(uBloom, uv).rgb;
        col += bloom * uBloomStrength;
    }

    vec3 oetf = agx_filmic_sdr(max(col * uExposure, vec3(0.0)));
    fragColor = vec4(oetf, 1.0);
}
`;
