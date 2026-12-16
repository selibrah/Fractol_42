'use strict';
const EXTRA_3D_GLSL ={
14:{
boundR: 2.35,
stepScale: 0.65,
body: `
    vec3 p0 = p;
    float s = 1.0;
    float min_r2 = 1e9;
    float min_plane = 1e9;
    for (int i = 0; i < 8; ++i) {
        p = -1.0 + 2.0 * fract(0.5 * p + 0.5);
        float r2 = dot(p, p);
        min_r2 = min(min_r2, r2);
        min_plane = min(min_plane, min(abs(p.x), min(abs(p.y), abs(p.z))));
        float k = uParamA / max(r2, 1e-4);
        p *= k;
        s *= k;
    }
    float d_foam = 0.25 * abs(p.y) / max(s, 1e-6);
    float d_sph = length(p0) - 1.95;
    out_trap = vec3(clamp(sqrt(min_r2), 0.0, 2.0), clamp(min_plane, 0.0, 1.5), clamp(log2(max(s, 1.0)) * 0.08, 0.0, 1.0));
    return max(d_foam, d_sph);
`,
},
15:{
boundR: 2.45,
stepScale: 0.50,
body: `
    p += vec3(0.0, 0.96, 0.0);
    vec3 p0 = p;
    float a = uParamA;
    float b = 0.05;
    float f = 1.0;
    vec2 box_sz = vec2(0.94, 0.94);
    float s = 1.0;
    float min_r2 = 1e9;
    float min_y = 1e9;
    for (int i = 0; i < 10; ++i) {
        p.x += (b / a) * p.y;
        p.xz -= 2.0 * box_sz * floor(0.5 * (p.xz / box_sz + 1.0));
        p.x -= (b / a) * p.y;
        if (p.y >= 0.5 * a) {
            p = vec3(-f * p.x, a - p.y, -f * p.z);
        }
        float r2 = dot(p, p);
        min_r2 = min(min_r2, r2);
        min_y = min(min_y, min(abs(p.y), abs(a - p.y)));
        if (r2 < 1.0) {
            float k = 1.0 / max(r2, 1e-4);
            p *= k;
            s *= k;
        }
        if (p.y < -1.5 || p.y > a + 1.5) break;
    }
    float d_k = min(p.y, a - p.y) / max(s, 1e-6);
    if (d_k > 0.06 && dot(p, p) > 1.0) {
        d_k = min(d_k, max(length(p) - 1.0, 0.06) / max(s, 1e-6));
    }
    float d_slab = max(abs(p0.y - 0.5 * a) - (0.5 * a - 0.05), length(p0 - vec3(0.0, 0.5 * a, 0.0)) - 1.98);
    out_trap = vec3(clamp(sqrt(min_r2), 0.0, 2.0), clamp(min_y, 0.0, 1.5), clamp(log2(max(s, 1.0)) * 0.09, 0.0, 1.0));
    return max(d_k, d_slab);
`,
},
16:{
boundR: 2.50,
stepScale: 0.60,
body: `
    vec3 p0 = p;
    vec3 csize = vec3(0.88, 0.92, 0.85);
    float de_fac = 1.0;
    float min_r2 = 1e9;
    float min_z = 1e9;
    for (int i = 0; i < 9; ++i) {
        p = 2.0 * clamp(p, -csize, csize) - p;
        float r2 = dot(p, p);
        min_r2 = min(min_r2, r2);
        min_z = min(min_z, abs(p.z));
        float k = max(uParamA / max(r2, 1e-6), 1.0);
        p = p * k + vec3(0.032, -0.024, 0.038);
        de_fac *= k;
    }
    float rxy = length(p.xy);
    float r3 = length(p);
    float d_coral = 0.80 * max(rxy - 0.90, abs(rxy * p.z) / max(r3, 1e-6)) / max(de_fac, 1e-6);
    float d_env = length(p0) - 2.20;
    out_trap = vec3(clamp(sqrt(min_r2), 0.0, 2.0), clamp(min_z, 0.0, 1.5), clamp(log2(max(de_fac, 1.0)) * 0.08, 0.0, 1.0));
    return max(d_coral, d_env);
`,
},
17:{
boundR: 1.85,
stepScale: 0.62,
body: `
    vec3 p0 = p;
    vec3 q = p * 0.68;
    float s = 0.68;
    float r_inv = uParamA;
    float r_inv2 = r_inv * r_inv;
    vec3 c_sph = normalize(vec3(1.0, 1.0, 1.0)) * sqrt(1.0 + r_inv2);
    float min_r2 = 1e9;
    float min_edge = 1e9;
    for (int i = 0; i < 11; ++i) {
        q = abs(q);
        if (q.x < q.y) { float t = q.x; q.x = q.y; q.y = t; }
        if (q.x < q.z) { float t = q.x; q.x = q.z; q.z = t; }
        if (q.y < q.z) { float t = q.y; q.y = q.z; q.z = t; }
        vec3 d_c = q - c_sph;
        float r2 = dot(d_c, d_c);
        min_r2 = min(min_r2, r2);
        min_edge = min(min_edge, length(q.yz));
        if (r2 < r_inv2) {
            float k = r_inv2 / max(r2, 1e-6);
            q = c_sph + d_c * k;
            s *= k;
        }
    }
    float d_strut = min(length(q.yz) - 0.052, length(q - vec3(0.46, 0.46, 0.0)) - 0.095) / max(s, 1e-6);
    float d_ball = length(p0) - 1.44;
    out_trap = vec3(clamp(sqrt(min_r2), 0.0, 2.0), clamp(min_edge * 2.2, 0.0, 1.5), clamp(log2(max(s, 1.0)) * 0.11, 0.0, 1.0));
    return max(d_strut, d_ball);
`,
},
18:{
boundR: 2.20,
stepScale: 0.85,
body: `
    vec3 q = p;
    float s = 1.0;
    float sc = uParamA;
    float min_r2 = 1e9;
    float min_ax = 1e9;
    for (int i = 0; i < 12; ++i) {
        if (q.x + q.y < 0.0) { float t = q.x; q.x = -q.y; q.y = -t; }
        if (q.x + q.z < 0.0) { float t = q.x; q.x = -q.z; q.z = -t; }
        if (q.y + q.z < 0.0) { float t = q.y; q.y = -q.z; q.z = -t; }
        min_r2 = min(min_r2, dot(q, q));
        min_ax = min(min_ax, min(abs(q.x), min(abs(q.y), abs(q.z))));
        q = q * sc - vec3(sc - 1.0);
        s *= sc;
    }
    float d_tet = (max(max(-q.x - q.y - q.z, q.x + q.y - q.z),
                       max(-q.x + q.y + q.z, q.x - q.y + q.z)) - 1.0) * 0.57735027;
    out_trap = vec3(clamp(sqrt(min_r2), 0.0, 2.0), clamp(min_ax, 0.0, 1.5), clamp(log2(max(s, 1.0)) * 0.07, 0.0, 1.0));
    return d_tet / max(s, 1e-6);
`,
},
19:{
boundR: 1.90,
stepScale: 0.78,
body: `
    const float PHI = 1.61803398875;
    vec3 n1 = 0.5 * vec3(-1.0, PHI - 1.0, PHI);
    vec3 n2 = 0.5 * vec3(-PHI, 1.0, PHI - 1.0);
    vec3 n3 = 0.5 * vec3(PHI - 1.0, -PHI, 1.0);
    vec3 v_ico = normalize(vec3(0.0, 1.0, PHI)) * 1.25;
    float c1 = cos(uParamA), s1 = sin(uParamA);
    vec3 q = p;
    float s = 1.0;
    float min_r2 = 1e9;
    float min_ax = 1e9;
    for (int i = 0; i < 10; ++i) {
        for (int j = 0; j < 3; ++j) {
            q = abs(q);
            q -= 2.0 * min(0.0, dot(q, n1)) * n1;
            q -= 2.0 * min(0.0, dot(q, n2)) * n2;
            q -= 2.0 * min(0.0, dot(q, n3)) * n3;
        }
        float nx = c1 * q.x - s1 * q.y;
        float ny = s1 * q.x + c1 * q.y;
        q.x = nx; q.y = ny;
        min_r2 = min(min_r2, dot(q, q));
        min_ax = min(min_ax, min(abs(q.x), abs(q.y)));
        q = q * 2.0 - v_ico;
        s *= 2.0;
    }
    float d = (length(q) - 1.22) / max(s, 1e-6);
    out_trap = vec3(clamp(sqrt(min_r2), 0.0, 2.0), clamp(min_ax * 1.4, 0.0, 1.5), clamp(log2(max(s, 1.0)) * 0.09, 0.0, 1.0));
    return d;
`,
},
20:{
boundR: 2.00,
stepScale: 0.72,
body: `
    const float PHI = 1.61803398875;
    vec3 n1 = normalize(vec3(-1.0, PHI - 1.0, PHI));
    vec3 n2 = normalize(vec3(PHI - 1.0, PHI, -1.0));
    vec3 n3 = normalize(vec3(PHI, -1.0, PHI - 1.0));
    vec3 v_dod = normalize(vec3(1.0, 1.0, 1.0)) * 1.18;
    vec3 face_n = normalize(vec3(0.0, 1.0, PHI));
    float c1 = cos(uParamA), s1 = sin(uParamA);
    float scale = 2.48;
    vec3 q = p;
    float s = 1.0;
    float min_r2 = 1e9;
    float min_ax = 1e9;
    for (int i = 0; i < 9; ++i) {
        for (int j = 0; j < 2; ++j) {
            q = abs(q);
            q -= 2.0 * min(0.0, dot(q, n1)) * n1;
            q -= 2.0 * min(0.0, dot(q, n2)) * n2;
            q -= 2.0 * min(0.0, dot(q, n3)) * n3;
        }
        float ny = c1 * q.y - s1 * q.z;
        float nz = s1 * q.y + c1 * q.z;
        q.y = ny; q.z = nz;
        min_r2 = min(min_r2, dot(q, q));
        min_ax = min(min_ax, abs(dot(q, face_n)));
        q = q * scale - v_dod * (scale - 1.0);
        s *= scale;
    }
    float d_dod = max(abs(dot(abs(q), face_n)), max(abs(dot(abs(q), face_n.yzx)), abs(dot(abs(q), face_n.zxy)))) - 0.88;
    float d = d_dod / max(s, 1e-6);
    out_trap = vec3(clamp(sqrt(min_r2), 0.0, 2.0), clamp(min_ax, 0.0, 1.5), clamp(log2(max(s, 1.0)) * 0.08, 0.0, 1.0));
    return d;
`,
},
21:{
boundR: 2.10,
stepScale: 0.72,
body: `
    vec3 q = p;
    float k = clamp(uParamA, 0.28, 0.48);
    float sc = 1.0 / k;
    float sc1 = sc - 1.0;
    float kz = 1.0 - 2.0 * k;
    float ky = 1.0 - 2.0 * k * k;
    float s = 1.0;
    float min_r2 = 1e9;
    float min_ax = 1e9;
    float hole_d = -1.0;
    for (int i = 0; i < 6; ++i) {
        q = abs(q);
        if (q.x < q.y) { float t = q.x; q.x = q.y; q.y = t; }
        if (q.x < q.z) { float t = q.x; q.x = q.z; q.z = t; }
        if (q.y < q.z) { float t = q.y; q.y = q.z; q.z = t; }
        min_r2 = min(min_r2, dot(q, q));
        min_ax = min(min_ax, abs(q.z));
        if (q.z < kz && q.y < ky) {
            vec3 out3 = max(q - vec3(1.0), vec3(0.0));
            float d_in = min(kz - q.z, ky - q.y);
            hole_d = length(vec2(length(out3), d_in)) / s;
            break;
        }
        q = q * sc - vec3(sc1);
        if (q.z < -1.0) {
            q.z += 2.0;
        }
        s *= sc;
    }
    float d_res = hole_d;
    if (hole_d < 0.0) {
        vec3 bq = abs(q) - vec3(1.0);
        d_res = (length(max(bq, vec3(0.0))) + min(max(bq.x, max(bq.y, bq.z)), 0.0)) / s;
    }
    out_trap = vec3(clamp(sqrt(min_r2), 0.0, 2.0), clamp(min_ax * 1.6, 0.0, 1.5), clamp(log2(max(s, 1.0)) * 0.12, 0.0, 1.0));
    return d_res;
`,
},
22:{
boundR: 2.65,
stepScale: 0.52,
body: `
    vec3 p0 = p + vec3(0.0, -0.05, 0.0);
    vec3 q = p0;
    float dr = 1.0;
    float scale = uParamA;
    float min_r2 = 1e9;
    float min_ax = 1e9;
    vec3 c_off = vec3(0.75, 0.42, 0.75);
    for (int i = 0; i < 11; ++i) {
        q.xz = clamp(q.xz, -1.0, 1.0) * 2.0 - q.xz;
        q.y = abs(q.y) - 0.18;
        float r2 = dot(q, q);
        min_r2 = min(min_r2, r2);
        min_ax = min(min_ax, min(abs(q.x), abs(q.z)));
        float k = clamp(1.0 / max(r2, 1e-5), 1.0, 4.0);
        q *= k;
        dr *= k;
        q = q * scale - c_off * (scale - 1.0);
        dr = dr * scale + 1.0;
        if (dot(q, q) > 1e5) break;
    }
    vec3 bq = abs(q) - vec3(1.15, 0.38, 1.15);
    float d_surf = (length(max(bq, vec3(0.0))) + min(max(bq.x, max(bq.y, bq.z)), 0.0)) / max(dr, 1e-6);
    vec3 crop = abs(p0) - vec3(1.65, 0.72, 1.65);
    float d_crop = length(max(crop, vec3(0.0))) + min(max(crop.x, max(crop.y, crop.z)), 0.0);
    out_trap = vec3(clamp(sqrt(min_r2), 0.0, 2.0), clamp(min_ax * 1.4, 0.0, 1.5), clamp(log2(max(dr, 1.0)) * 0.07, 0.0, 1.0));
    return max(d_surf, d_crop);
`,
},
23:{
boundR: 2.20,
stepScale: 0.62,
body: `
    vec3 q = p;
    float dr = 1.0;
    float sc = uParamA;
    float sc1 = sc - 1.0;
    float min_r2 = 1e9;
    float min_ax = 1e9;
    for (int i = 0; i < 9; ++i) {
        q = abs(q);
        if (q.x < q.y) { float t = q.x; q.x = q.y; q.y = t; }
        if (q.x < q.z) { float t = q.x; q.x = q.z; q.z = t; }
        if (q.y < q.z) { float t = q.y; q.y = q.z; q.z = t; }
        q = q * sc - vec3(sc1);
        if (q.z < -0.5 * sc1) q.z += sc1;
        dr *= sc;
        float r2 = dot(q, q);
        min_r2 = min(min_r2, r2);
        min_ax = min(min_ax, abs(q.z));
        if (r2 < 0.5) {
            q *= 2.0;
            dr *= 2.0;
        } else if (r2 < 1.0) {
            float k = 1.0 / max(r2, 1e-6);
            q *= k;
            dr *= k;
        }
    }
    vec3 bq = abs(q) - vec3(1.0);
    float d_box = (length(max(bq, vec3(0.0))) + min(max(bq.x, max(bq.y, bq.z)), 0.0)) / max(dr, 1e-6);
    out_trap = vec3(clamp(sqrt(min_r2), 0.0, 2.0), clamp(min_ax, 0.0, 1.5), clamp(log2(max(dr, 1.0)) * 0.06, 0.0, 1.0));
    return d_box;
`,
},
24:{
boundR: 2.50,
stepScale: 0.50,
body: `
    vec3 p0 = p;
    vec3 q = p * 0.85;
    float dr = 0.85;
    vec3 c = vec3(uParamA, 0.94, 1.18);
    float min_r2 = 1e9;
    float min_ax = 1e9;
    for (int i = 0; i < 11; ++i) {
        q = abs(q);
        float r2 = dot(q, q);
        min_r2 = min(min_r2, r2);
        min_ax = min(min_ax, min(abs(q.x), min(abs(q.y), abs(q.z))));
        float k = 1.0 / clamp(r2, 0.14, 1.0);
        q = q * k - c;
        dr *= k;
    }
    float d_beam = min(length(q.xy), min(length(q.yz), length(q.xz))) - 0.095;
    float d_kali = d_beam / max(dr, 1e-6);
    float d_bound = length(p0) - 1.95;
    out_trap = vec3(clamp(sqrt(min_r2), 0.0, 2.0), clamp(min_ax * 1.6, 0.0, 1.5), clamp(log2(max(dr, 1.0)) * 0.07, 0.0, 1.0));
    return max(d_kali, d_bound);
`,
},
25:{
boundR: 2.00,
stepScale: 0.72,
body: `
    vec3 p_s = p + vec3(0.0, 0.72, 0.0);
    vec3 c = vec3(-p_s.y, p_s.x, p_s.z);
    vec3 z = c;
    vec3 c_off = vec3(0.0, (uParamA - 1.0) * 0.35, (uParamA - 1.0) * 0.18);
    float dr = 1.0;
    float r = 0.0;
    float min_r = 1e9;
    float min_ax = 1e9;
    float iter_n = 0.0;
    for (int i = 0; i < 10; ++i) {
        r = length(z);
        if (r > 4.0) break;
        min_r = min(min_r, r);
        min_ax = min(min_ax, min(abs(z.y), abs(z.z)));
        iter_n = float(i + 1) / 10.0;
        dr = 2.0 * r * dr + 1.0;
        float t = z.y * z.y + z.z * z.z;
        float inv = (t > 1e-12) ? inversesqrt(t) : 0.0;
        float nx = z.x * z.x - t;
        float ny = 2.0 * z.x * (z.y * z.y - z.z * z.z) * inv;
        float nz = 4.0 * z.x * z.y * z.z * inv;
        z = vec3(nx, ny, nz) + c + c_off;
    }
    r = length(z);
    out_trap = vec3(clamp(min_r, 0.0, 2.0), clamp(min_ax, 0.0, 1.5), iter_n);
    return 0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6);
`,
},
26:{
boundR: 2.10,
stepScale: 0.65,
body: `
    vec3 p_s = p + vec3(-0.35, -0.20, -0.20);
    vec3 z = p_s;
    float dr = 1.0;
    float r = 0.0;
    float power = uParamA;
    float min_r = 1e9;
    float min_pl = 1e9;
    float iter_n = 0.0;
    for (int i = 0; i < 11; ++i) {
        r = length(z);
        if (r > 3.5) break;
        min_r = min(min_r, r);
        min_pl = min(min_pl, min(abs(z.x), min(abs(z.y), abs(z.z))));
        iter_n = float(i + 1) / 11.0;
        vec3 az = abs(z);
        if (abs(power - 2.0) < 0.05) {
            dr = 2.0 * r * dr + 1.0;
            float nx = az.x * az.x - az.y * az.y - az.z * az.z;
            float ny = 2.0 * az.x * az.y;
            float nz = 2.0 * az.x * az.z;
            z = vec3(nx, ny, nz) + p_s;
        } else {
            float theta = acos(clamp(az.z / max(r, 1e-9), -1.0, 1.0));
            float phi = atan(az.y, az.x);
            float rp_m1 = pow(max(r, 1e-9), power - 1.0);
            dr = rp_m1 * power * dr + 1.0;
            float zr = rp_m1 * r;
            theta *= power;
            phi *= power;
            float st = sin(theta);
            z = zr * vec3(st * cos(phi), st * sin(phi), cos(theta)) + p_s;
        }
    }
    r = length(z);
    out_trap = vec3(clamp(min_r, 0.0, 2.0), clamp(min_pl, 0.0, 1.5), iter_n);
    return 0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6);
`,
},
27:{
boundR: 2.00,
stepScale: 0.72,
body: `
    vec3 z = p;
    float dr = 1.0;
    float r = 0.0;
    float power = uParamA;
    float min_r = 1e9;
    float min_pl = 1e9;
    float iter_n = 0.0;
    for (int i = 0; i < 11; ++i) {
        r = length(z);
        if (r > 3.0) break;
        min_r = min(min_r, r);
        min_pl = min(min_pl, min(abs(z.x), min(abs(z.y), abs(z.z))));
        iter_n = float(i + 1) / 11.0;
        float theta = acos(clamp(z.z / max(r, 1e-9), -1.0, 1.0));
        float phi = -atan(z.y, z.x);
        float rp_m1 = pow(max(r, 1e-9), power - 1.0);
        dr = rp_m1 * power * dr + 1.0;
        float zr = rp_m1 * r;
        theta *= power;
        phi *= power;
        float st = sin(theta);
        z = zr * vec3(st * cos(phi), st * sin(phi), -cos(theta)) + p;
    }
    r = length(z);
    out_trap = vec3(clamp(min_r, 0.0, 2.0), clamp(min_pl, 0.0, 1.5), iter_n);
    return 0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6);
`,
},
28:{
boundR: 1.90,
stepScale: 0.78,
body: `
    vec3 p_s = p + vec3(-0.55, 0.0, 0.0);
    vec3 z = p_s;
    vec3 c = mix(p_s, vec3(-0.72, 0.24, 0.18), uParamA);
    float dr = 1.0;
    float r = 0.0;
    float min_r = 1e9;
    float min_ax = 1e9;
    float iter_n = 0.0;
    for (int i = 0; i < 10; ++i) {
        r = length(z);
        if (r > 3.5) break;
        min_r = min(min_r, r);
        min_ax = min(min_ax, min(abs(z.y), abs(z.z)));
        iter_n = float(i + 1) / 10.0;
        dr = 2.0 * r * dr + (1.0 - uParamA);
        float nx = z.x * z.x - z.y * z.y - z.z * z.z;
        float ny = z.y * (2.0 * z.x - z.z);
        float nz = z.z * (2.0 * z.x + z.y);
        z = vec3(nx, ny, nz) + c;
    }
    r = length(z);
    out_trap = vec3(clamp(min_r, 0.0, 2.0), clamp(min_ax, 0.0, 1.5), iter_n);
    return 0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6);
`,
},
29:{
boundR: 2.10,
stepScale: 0.64,
body: `
    vec4 c4 = vec4(
        abs(p.x + p.y + p.z),
        abs(-p.x - p.y + p.z),
        abs(-p.x + p.y - p.z),
        abs(p.x - p.y - p.z)
    ) - vec4(uParamA);
    vec4 z4 = c4;
    float dr = 1.0;
    float r = 0.0;
    float min_r = 1e9;
    float min_w = 1e9;
    float iter_n = 0.0;
    for (int i = 0; i < 11; ++i) {
        r = length(z4);
        if (r > 6.0) break;
        min_r = min(min_r, r);
        min_w = min(min_w, min(abs(z4.x - z4.w), abs(z4.y + z4.z)));
        iter_n = float(i + 1) / 11.0;
        dr = 2.0 * r * dr + 1.0;
        z4 = vec4(
            z4.x * z4.x - z4.y * z4.y - z4.z * z4.z + z4.w * z4.w,
            2.0 * (z4.x * z4.y - z4.z * z4.w),
            2.0 * (z4.x * z4.z - z4.y * z4.w),
            2.0 * (z4.x * z4.w + z4.y * z4.z)
        ) + c4;
    }
    r = length(z4);
    out_trap = vec3(clamp(min_r, 0.0, 2.0), clamp(min_w, 0.0, 1.5), iter_n);
    return 0.45 * log(max(r, 1e-6)) * r / max(dr, 1e-6);
`,
},
30:{
boundR: 1.85,
stepScale: 0.68,
body: `
    vec3 z = p;
    float dr = 1.0;
    float r = 0.0;
    float c1 = cos(uParamA), s1 = sin(uParamA);
    float min_r = 1e9;
    float min_ax = 1e9;
    float iter_n = 0.0;
    for (int i = 0; i < 8; ++i) {
        z = abs(z);
        if (z.x < z.y) { float t = z.x; z.x = z.y; z.y = t; }
        if (z.x < z.z) { float t = z.x; z.x = z.z; z.z = t; }
        if (z.y < z.z) { float t = z.y; z.y = z.z; z.z = t; }
        float nx = c1 * z.x - s1 * z.y;
        float ny = s1 * z.x + c1 * z.y;
        z.x = nx; z.y = ny;
        r = length(z);
        if (r > 3.0) break;
        min_r = min(min_r, r);
        min_ax = min(min_ax, abs(z.z));
        iter_n = float(i + 1) / 8.0;
        float theta = acos(clamp(z.z / max(r, 1e-9), -1.0, 1.0));
        float phi = atan(z.y, z.x);
        float r3 = r * r * r;
        dr = 4.0 * r3 * dr + 1.0;
        float zr = r3 * r;
        theta *= 4.0;
        phi *= 4.0;
        float st = sin(theta);
        z = zr * vec3(st * cos(phi), st * sin(phi), cos(theta)) + p;
    }
    r = length(z);
    out_trap = vec3(clamp(min_r, 0.0, 2.0), clamp(min_ax, 0.0, 1.5), iter_n);
    return 0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6);
`,
},
31:{
boundR: 2.00,
stepScale: 0.58,
body: `
    vec4 z = vec4(p, 0.0);
    vec4 c = vec4(-0.44, 0.56, uParamA, 0.16);
    float dr = 1.0;
    float r2 = 0.0;
    float min_r2 = 1e9;
    float min_w = 1e9;
    float iter_n = 0.0;
    for (int i = 0; i < 12; ++i) {
        r2 = dot(z, z);
        if (r2 > 16.0) break;
        min_r2 = min(min_r2, r2);
        min_w = min(min_w, abs(z.w));
        iter_n = float(i + 1) / 12.0;
        dr = 2.0 * sqrt(max(r2, 1e-12)) * dr;
        z = vec4(
            z.x * z.x - z.y * z.y - z.z * z.z + z.w * z.w,
            2.0 * (z.x * z.y - z.z * z.w),
            2.0 * (z.x * z.z - z.y * z.w),
            2.0 * (z.x * z.w + z.y * z.z)
        ) + c;
    }
    float r = sqrt(max(dot(z, z), 1e-12));
    out_trap = vec3(clamp(sqrt(min_r2), 0.0, 2.0), clamp(min_w, 0.0, 1.5), iter_n);
    return 0.5 * r * log(max(r, 1e-6)) / max(dr, 1e-6);
`,
},
32:{
boundR: 1.90,
stepScale: 0.45,
body: `
    vec3 q = p + vec3(0.0, 0.05, 0.0);
    float s = 1.0;
    float d_best = 1e9;
    float min_r = 1e9;
    float min_ax = 1e9;
    float best_lvl = 0.0;
    for (int i = 0; i < 7; ++i) {
        float r_xz = length(q.xz);
        vec2 cone_d = vec2(r_xz * 0.894427 + (q.y - 1.05) * 0.447214, -q.y - 0.85);
        float d_cone = (max(cone_d.x, cone_d.y) + 0.02);
        float d_scaled = d_cone / s;
        if (d_scaled < d_best) {
            d_best = d_scaled;
            best_lvl = float(i) / 6.0;
        }
        min_r = min(min_r, length(q));
        min_ax = min(min_ax, r_xz);
        float h = clamp(1.05 - q.y, 0.14, 1.80);
        float k_step = 1.32;
        float tier = clamp(floor(log(h / 0.16) / log(k_step) + 0.5), 0.0, 8.0);
        float h_k = 0.16 * pow(k_step, tier);
        float y_k = 1.05 - h_k;
        float r_k = 0.46 * h_k;
        float sectors = 9.0;
        float twist = tier * (0.5 + uParamA) * (6.2831853 / sectors);
        float ang = atan(q.z, q.x) - twist;
        float sect = floor(ang * (sectors / 6.2831853) + 0.5);
        float bud_a = sect * (6.2831853 / sectors) + twist;
        float ca = cos(bud_a), sa = sin(bud_a);
        vec3 bud_pos = vec3(r_k * ca, y_k, r_k * sa);
        vec3 d_local = q - bud_pos;
        float radial = d_local.x * ca + d_local.z * sa;
        float tang = -d_local.x * sa + d_local.z * ca;
        float up_y = d_local.y;
        float ct = 0.56, st = 0.8285;
        vec3 rotated = vec3(
            radial * ct - up_y * st,
            radial * st + up_y * ct,
            tang
        );
        float bud_scale = 0.25 * h_k;
        q = rotated / bud_scale;
        q.y -= 0.10;
        s /= bud_scale;
    }
    out_trap = vec3(clamp(min_r * 0.8, 0.0, 2.0), clamp(min_ax, 0.0, 1.5), best_lvl);
    return d_best;
`,
},
33:{
boundR: 2.20,
stepScale: 0.50,
body: `
    vec4 z = vec4(1.0, 0.0, 0.0, 0.0);
    vec4 c = vec4(p * 0.65, 0.0);
    float R = uParamA;
    vec2 dz1 = vec2(0.0, 0.0);
    vec2 dz2 = vec2(0.0, 0.0);
    float min_r = 1e9;
    float min_dlt = 1e9;
    float iter_n = 0.0;
    for (int i = 0; i < 14; ++i) {
        float r2 = dot(z, z);
        if (r2 > 25.0) break;
        min_r = min(min_r, sqrt(r2));
        iter_n = float(i + 1) / 14.0;
        vec2 u1 = vec2(z.x + z.w, z.y - z.z);
        vec2 u2 = vec2(z.x - z.w, z.y + z.z);
        vec2 c1 = vec2(c.x + c.w, c.y - c.z);
        vec2 c2 = vec2(c.x - c.w, c.y + c.z);
        vec2 u1_2 = vec2(u1.x * u1.x - u1.y * u1.y, 2.0 * u1.x * u1.y);
        vec2 u2_2 = vec2(u2.x * u2.x - u2.y * u2.y, 2.0 * u2.x * u2.y);
        vec2 inv_u1_2 = vec2(u1_2.x, -u1_2.y) / max(dot(u1_2, u1_2), 1e-6);
        vec2 inv_u2_2 = vec2(u2_2.x, -u2_2.y) / max(dot(u2_2, u2_2), 1e-6);
        vec2 u1_3 = vec2(u1_2.x * u1.x - u1_2.y * u1.y, u1_2.x * u1.y + u1_2.y * u1.x);
        vec2 u2_3 = vec2(u2_2.x * u2.x - u2_2.y * u2.y, u2_2.x * u2.y + u2_2.y * u2.x);
        vec2 inv_u1_3 = vec2(u1_3.x, -u1_3.y) / max(dot(u1_3, u1_3), 1e-6);
        vec2 inv_u2_3 = vec2(u2_3.x, -u2_3.y) / max(dot(u2_3, u2_3), 1e-6);
        vec2 fp1 = vec2(1.0, 0.0) - (R / 3.0) * (vec2(1.0, 0.0) + 2.0 * inv_u1_3);
        vec2 fp2 = vec2(1.0, 0.0) - (R / 3.0) * (vec2(1.0, 0.0) + 2.0 * inv_u2_3);
        dz1 = vec2(fp1.x * dz1.x - fp1.y * dz1.y, fp1.x * dz1.y + fp1.y * dz1.x) + vec2(0.65, 0.0);
        dz2 = vec2(fp2.x * dz2.x - fp2.y * dz2.y, fp2.x * dz2.y + fp2.y * dz2.x) + vec2(0.65, 0.0);
        vec2 nu1 = u1 - (R / 3.0) * (u1 - inv_u1_2) + c1;
        vec2 nu2 = u2 - (R / 3.0) * (u2 - inv_u2_2) + c2;
        vec4 zn = 0.5 * vec4(nu1.x + nu2.x, nu1.y + nu2.y, nu2.y - nu1.y, nu1.x - nu2.x);
        float dlt = length(zn - z);
        min_dlt = min(min_dlt, dlt);
        z = zn;
    }
    float r = length(z);
    float dr = max(max(length(dz1), length(dz2)), 1.0);
    out_trap = vec3(clamp(min_r, 0.0, 2.0), clamp(min_dlt * 1.4, 0.0, 1.5), iter_n);
    return (r - 1.28) / dr;
`,
},
};
export function getExtra3DGLSL(ft){
return EXTRA_3D_GLSL[ft | 0] || null;
}
