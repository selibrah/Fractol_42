'use strict';
const SPECS =[
[14, 'apollonian_foam', 'Apollonian Foam 3D', 'Apollonian', 'Kleinian & Inversion', 'Right-drag morphs Inversion', 2.35, 0.65, 2.85, 2.05, 3.45, 0, 0, 0, 'Inversion', 1.26, 1.05, 1.55, 8],
[15, 'jos_kleinian', 'Jos-Kleinian 3D', 'Jos-Kleinian', 'Kleinian & Inversion', 'Right-drag morphs KleinR', 2.45, 0.50, 2.65, 1.38, 2.85, 0, 0.96, 0, 'KleinR', 1.92, 1.80, 2.02, 10],
[16, 'kleinian_coral', 'Kleinian Coral 3D', 'Coral 3D', 'Kleinian & Inversion', 'Right-drag morphs Inversion R2', 2.50, 0.60, 3.25, 2.15, 3.65, 0, 0, 0, 'Inversion R2', 1.18, 0.85, 1.55, 9],
[17, 'hyperbolic_honeycomb', 'Hyperbolic Honeycomb', 'Honeycomb', 'Kleinian & Inversion', 'Right-drag morphs Mirror Radius', 1.85, 0.62, 2.25, 1.65, 2.65, 0, 0, 0, 'Mirror Radius', 0.78, 0.55, 0.95, 11],
[18, 'sierpinski_tetra', 'Sierpiński Tetrix', 'Tetrix', 'Polyhedral KIFS', 'Right-drag morphs Scale', 2.20, 0.85, 2.75, 2.05, 3.05, 0, 0, 0, 'Scale', 2.00, 1.70, 2.30, 12],
[19, 'sierpinski_icosa', 'Sierpiński Icosahedron', 'Icosahedron', 'Polyhedral KIFS', 'Right-drag morphs Twist', 1.90, 0.78, 2.35, 1.75, 2.65, 0, 0, 0, 'Twist', 0.06, -0.50, 0.50, 10],
[20, 'sierpinski_dodeca', 'Sierpiński Dodecahedron', 'Dodecahedron', 'Polyhedral KIFS', 'Right-drag morphs Twist', 2.00, 0.72, 2.25, 1.75, 2.55, 0, 0, 0, 'Twist', 0.05, -0.45, 0.45, 9],
[21, 'jerusalem_cube', 'Jerusalem Cube', 'Jerusalem', 'Polyhedral KIFS', 'Right-drag morphs Slit Ratio', 2.10, 0.72, 2.55, 2.15, 2.95, 0, 0, 0, 'Slit Ratio', 0.414, 0.28, 0.48, 6],
[22, 'amazing_surface', 'Amazing Surface', 'Amazing Surf', 'Hybrid Folds', 'Right-drag morphs Fold Scale', 2.65, 0.52, 2.45, 2.15, 2.45, 0, -0.05, 0, 'Fold Scale', 1.78, 1.45, 2.15, 11],
[23, 'mengerbox_hybrid', 'Mandelbox–Menger', 'MengerBox', 'Hybrid Folds', 'Right-drag morphs Scale', 2.20, 0.62, 2.65, 2.05, 3.05, 0, 0, 0, 'Scale', 2.80, 2.20, 3.20, 9],
[24, 'kaliset_3d', 'Kaliset / KaliBox', 'Kaliset', 'Hybrid Folds', 'Right-drag morphs Kali C', 2.50, 0.50, 2.45, 1.85, 2.65, 0, 0, 0, 'Kali C', 1.02, 0.72, 1.35, 11],
[25, 'benesi_pine', 'Benesi Pine Tree', 'Benesi Pine', 'Hybrid Folds', 'Right-drag morphs Pine Morph', 2.00, 0.72, 2.45, 1.45, 2.65, 0, 0.72, 0, 'Pine Morph', 1.00, 0.50, 1.50, 10],
[26, 'burning_ship_3d', 'Burning Ship 3D', 'Ship 3D', 'Exotic Bulbs', 'Right-drag morphs Power', 2.10, 0.65, 1.85, 1.55, 2.25, -0.35, -0.20, -0.20, 'Power', 2.00, 2.00, 8.00, 11],
[27, 'tricorn_3d', 'Mandelbar / Tricorn 3D', 'Tricorn 3D', 'Exotic Bulbs', 'Right-drag morphs Power', 2.00, 0.72, 2.10, 1.65, 2.35, 0, 0, 0, 'Power', 3.00, 2.00, 8.00, 11],
[28, 'bristorbrot_3d', 'Bristorbrot 3D', 'Bristorbrot', 'Exotic Bulbs', 'Right-drag morphs Julia Blend', 1.90, 0.78, 1.65, 1.48, 2.38, -0.55, 0, 0, 'Julia Blend', 0.00, 0.00, 1.00, 10],
[29, 'aexion_c', "Aexion's C 4D→3D", 'Aexion C', 'Exotic Bulbs', 'Right-drag morphs C-Add Offset', 2.10, 0.64, 2.15, 1.75, 2.45, 0, 0, 0, 'C-Add Offset', 0.92, 0.45, 1.35, 11],
[30, 'octabulb_hybrid', 'OctaBulb 3D', 'OctaBulb', 'Organic & Algebraic', 'Right-drag morphs Rotation', 1.85, 0.68, 2.15, 1.65, 2.40, 0, 0, 0, 'Rotation', 0.32, -0.80, 0.80, 8],
[31, 'hypercomplex_julia', 'Hypercomplex Julia 3D', 'HyperJulia', 'Organic & Algebraic', 'Right-drag morphs Julia Z', 2.00, 0.58, 2.25, 1.65, 2.55, 0, 0, 0, 'Julia Z', 0.22, -0.60, 0.60, 12],
[32, 'romanesco_spiral', 'Romanesco Spiral IFS', 'Romanesco', 'Organic & Algebraic', 'Right-drag morphs Spiral Twist', 1.90, 0.45, 2.35, 0.95, 2.55, 0, 0.05, 0, 'Spiral Twist', 0.38, 0.10, 0.80, 7],
[33, 'nova_bulb_3d', '3D Nova / Newton Bulb', 'Nova 3D', 'Organic & Algebraic', 'Right-drag morphs Relaxation R', 2.20, 0.50, 2.55, 1.75, 2.80, 0, 0, 0, 'Relaxation R', 1.00, 0.65, 1.35, 14],
];
export const EXTRA_3D_FRACTALS = SPECS.map(([
id, slug, name, shortName, category, rightDragHint, boundR, stepScale,
cx, cy, cz, tx, ty, tz, paramLabel, paramDefault, paramMin, paramMax, maxIter,
]) =>{
const dx = cx - tx, dy = cy - ty, dz = cz - tz;
const initDist = Math.hypot(dx, dy, dz);
return{
id, slug, name, shortName, category, is3D: true, keyNum: null, rightDragHint,
boundR, stepScale,
initYaw: Math.atan2(dx, dz),
initPitch: Math.asin(dy / initDist),
initDist,
paramLabel, paramDefault, paramMin, paramMax, maxIter,
};
});
export const EXTRA_3D_BY_ID = new Map(EXTRA_3D_FRACTALS.map((f) =>[f.id, f]));
let _cpuEvalImpl = null;
export function registerExtra3DCPU(fn){ _cpuEvalImpl = fn;}
export function hasExtra3DCPU(){ return typeof _cpuEvalImpl === 'function';}
export function evalExtra3DDE(type, x, y, z, paramA){
if(_cpuEvalImpl) return _cpuEvalImpl(type, x, y, z, paramA);
const ex = EXTRA_3D_BY_ID.get(type);
const r = Math.hypot(x, y, z);
return Math.max(0.05, r -(ex ? ex.boundR * 0.52 : 1.0));
}
