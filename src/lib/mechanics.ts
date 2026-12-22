// ── 2D Stress & Strain mechanics — all formulas documented ──────────────────
// Sign convention (used everywhere in this app):
//  • Tensile normal stress  σ  > 0,  compressive σ < 0
//  • Shear stress τxy > 0 acts on +x face in +y direction (and on +y face in +x direction)
//  • Angle θ > 0 is counter-clockwise from original x-axis to x′ axis
//  • Tensile strain ε > 0, engineering shear strain γxy > 0 for decrease of right angle
//  • On Mohr's circle we plot (σ, τ) with τ positive UPWARD for visual clarity;
//    the element sign convention above is preserved in all calculations.

export const D2R = Math.PI / 180;
export const R2D = 180 / Math.PI;
export const fmt = (n: number, d = 2) =>
  n.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmtSigned = (n: number, d = 2) => (n >= 0 ? "+" : "") + fmt(n, d);

// ── STRESS ───────────────────────────────────────────────────────────────────
export interface StressInput { sx: number; sy: number; tau: number; theta: number; } // MPa, deg

export interface StressResult {
  avg: number; R: number;
  sigma1: number; sigma2: number;
  thetaP: number; // principal direction for σ1, in (-90, 90]
  thetaS: number; // max shear direction
  tauMax: number; tauMin: number;
  sxP: number; syP: number; tauP: number; // on plane θ
  absMaxShear: number;
  // Mohr points
  X: { x: number; y: number }; Y: { x: number; y: number }; Xp: { x: number; y: number };
  angle2theta: number; // 2θ in degrees for arc
  angle2thetaP: number; // 2θp
}

export function stressAnalysis({ sx, sy, tau, theta }: StressInput): StressResult {
  const avg = (sx + sy) / 2;
  const d = (sx - sy) / 2;
  const R = Math.hypot(d, tau);
  const sigma1 = avg + R;
  const sigma2 = avg - R;
  const thetaP = 0.5 * Math.atan2(2 * tau, sx - sy) * R2D;
  const thetaS = thetaP + 45;
  const t = theta * D2R, c2 = Math.cos(2 * t), s2 = Math.sin(2 * t);
  const sxP = avg + d * c2 + tau * s2;
  const syP = avg - d * c2 - tau * s2;
  const tauP = -d * s2 + tau * c2;
  // absolute maximum shear (plane stress, σz = 0)
  const absMaxShear = Math.max(Math.abs(sigma1 - sigma2) / 2, Math.abs(sigma1) / 2, Math.abs(sigma2) / 2);
  return {
    avg, R, sigma1, sigma2, thetaP, thetaS,
    tauMax: R, tauMin: -R,
    sxP, syP, tauP, absMaxShear,
    X: { x: sx, y: tau }, Y: { x: sy, y: -tau }, Xp: { x: sxP, y: tauP },
    angle2theta: 2 * theta, angle2thetaP: 2 * thetaP,
  };
}

// ── STRAIN ROSETTE ───────────────────────────────────────────────────────────
export type RosetteType = "rect" | "delta";
export interface RosetteInput {
  type: RosetteType;
  ea: number; eb: number; ec: number; // microstrain µε
  E: number; // GPa
  nu: number;
}
export interface RosetteResult {
  ex: number; ey: number; gamma: number; gammaHalf: number; // µε
  epsAvg: number; R: number; eps1: number; eps2: number; thetaP: number;
  sigmaX: number; sigmaY: number; tauXY: number; // MPa
  sigma1: number; sigma2: number; thetaPSigma: number; tauMax: number;
  G: number; // GPa
  // Mohr (strain) points: (ε, γ/2)
  X: { x: number; y: number }; Y: { x: number; y: number };
}

export function rosetteAnalysis(inp: RosetteInput): RosetteResult {
  const { ea, eb, ec, E, nu } = inp;
  let ex: number, ey: number, gamma: number;
  if (inp.type === "rect") {
    // 0° → εx, 90° → εy, 45° → ε45 = (εx+εy)/2 + γ/2
    ex = ea; ey = ec;
    gamma = 2 * eb - ex - ey;
  } else {
    // 0° → εx ; 60° & 120° solve linear system
    // ε60 = ¼εx + ¾εy + (γ/2)sin120°,  ε120 = ¼εx + ¾εy + (γ/2)sin240°
    ex = ea;
    ey = (eb + ec - 0.5 * ex) / 1.5;
    gamma = (eb - ec) / Math.sin(60 * D2R); // (eb-ec) = γ·sin60°
  }
  const gammaHalf = gamma / 2;
  const epsAvg = (ex + ey) / 2;
  const d = (ex - ey) / 2;
  const R = Math.hypot(d, gammaHalf);
  const eps1 = epsAvg + R, eps2 = epsAvg - R;
  const thetaP = 0.5 * Math.atan2(gamma, ex - ey) * R2D;

  // Plane-stress isotropic elasticity
  const E_MPa = E * 1000;
  const denom = 1 - nu * nu;
  const sigmaX = (E_MPa / denom) * (ex * 1e-6 + nu * ey * 1e-6);
  const sigmaY = (E_MPa / denom) * (ey * 1e-6 + nu * ex * 1e-6);
  const G = E / (2 * (1 + nu)); // GPa
  const tauXY = G * 1000 * gamma * 1e-6; // MPa
  const sAvg = (sigmaX + sigmaY) / 2;
  const sR = Math.hypot((sigmaX - sigmaY) / 2, tauXY);
  const sigma1 = sAvg + sR, sigma2 = sAvg - sR;
  const thetaPSigma = 0.5 * Math.atan2(2 * tauXY, sigmaX - sigmaY) * R2D;

  return {
    ex, ey, gamma, gammaHalf, epsAvg, R, eps1, eps2, thetaP,
    sigmaX, sigmaY, tauXY, sigma1, sigma2, thetaPSigma, tauMax: sR, G,
    X: { x: ex, y: gammaHalf }, Y: { x: ey, y: -gammaHalf },
  };
}

// ── VALIDATION CASES (hand-calculated) ───────────────────────────────────────
export interface ValidationCase {
  id: string; kind: "stress" | "rect" | "delta";
  title: string; subtitle: string;
  inputs: string; handCalc: string[];
  expected: { label: string; value: number; unit: string; prompt?: string }[];
  stress?: StressInput; rosette?: RosetteInput;
}

export const VALIDATION_CASES: ValidationCase[] = [
  {
    id: "S1", kind: "stress", title: "Stress Case S1 — Biaxial + Shear",
    subtitle: "σx = 80, σy = 20, τxy = 30 MPa, θ = 30°",
    inputs: "σx = 80 MPa,  σy = 20 MPa,  τxy = 30 MPa,  θ = 30°",
    handCalc: [
      "σavg = (80+20)/2 = 50.00 MPa",
      "R = √[((80−20)/2)² + 30²] = √[30²+30²] = 42.43 MPa",
      "σ1,2 = 50 ± 42.43  →  σ1 = 92.43 MPa,  σ2 = 7.57 MPa",
      "θp = ½·atan2(60, 60) = 22.50°",
      "τmax(in-plane) = R = 42.43 MPa at θs = 67.50°",
      "σx′ (θ=30°) = 50 + 30·cos60° + 30·sin60° = 90.98 MPa",
      "τx′y′ (θ=30°) = −30·sin60° + 30·cos60° = −10.98 MPa",
    ],
    expected: [
      { label: "σ₁ principal", value: 92.43, unit: "MPa", prompt: "σ₁ = (80+20)/2 + √[((80−20)/2)² + 30²]" },
      { label: "σ₂ principal", value: 7.57, unit: "MPa", prompt: "σ₂ = (80+20)/2 − √[((80−20)/2)² + 30²]" },
      { label: "θp (σ₁ direction)", value: 22.5, unit: "°", prompt: "θp = ½·atan2(2·30, 80−20)" },
      { label: "τmax in-plane", value: 42.43, unit: "MPa", prompt: "τmax = √[((80−20)/2)² + 30²]" },
      { label: "σx′ at θ=30°", value: 90.98, unit: "MPa", prompt: "σx′ = (80+20)/2 + ((80−20)/2)·cos60° + 30·sin60°" },
      { label: "τx′y′ at θ=30°", value: -10.98, unit: "MPa", prompt: "τx′y′ = −((80−20)/2)·sin60° + 30·cos60°" },
    ],
    stress: { sx: 80, sy: 20, tau: 30, theta: 30 },
  },
  {
    id: "S2", kind: "stress", title: "Stress Case S2 — Negative Shear",
    subtitle: "σx = −50, σy = 30, τxy = −40 MPa, θ = −20°",
    inputs: "σx = −50 MPa,  σy = 30 MPa,  τxy = −40 MPa,  θ = −20°",
    handCalc: [
      "σavg = (−50+30)/2 = −10.00 MPa",
      "R = √[((−50−30)/2)² + (−40)²] = √[40²+40²] = 56.57 MPa",
      "σ1,2 = −10 ± 56.57  →  σ1 = 46.57 MPa,  σ2 = −66.57 MPa",
      "θp = ½·atan2(−80, −80) = −67.50°",
      "τmax(in-plane) = 56.57 MPa",
      "σx′ (θ=−20°) = −10 −40·cos(−40°) −40·sin(−40°) = −14.93 MPa",
      "τx′y′ (θ=−20°) = 40·sin(−40°) −40·cos(−40°) = −56.35 MPa",
    ],
    expected: [
      { label: "σ₁ principal", value: 46.57, unit: "MPa", prompt: "σ₁ = (−50+30)/2 + √[((−50−30)/2)² + (−40)²]" },
      { label: "σ₂ principal", value: -66.57, unit: "MPa", prompt: "σ₂ = (−50+30)/2 − √[((−50−30)/2)² + (−40)²]" },
      { label: "θp (σ₁ direction)", value: -67.5, unit: "°", prompt: "θp = ½·atan2(2·(−40), −50−30)" },
      { label: "τmax in-plane", value: 56.57, unit: "MPa", prompt: "τmax = √[((−50−30)/2)² + (−40)²]" },
      { label: "σx′ at θ=−20°", value: -14.93, unit: "MPa", prompt: "σx′ = (−50+30)/2 + ((−50−30)/2)·cos(−40°) + (−40)·sin(−40°)" },
      { label: "τx′y′ at θ=−20°", value: -56.35, unit: "MPa", prompt: "τx′y′ = −((−50−30)/2)·sin(−40°) + (−40)·cos(−40°)" },
    ],
    stress: { sx: -50, sy: 30, tau: -40, theta: -20 },
  },
  {
    id: "R1", kind: "rect", title: "Rosette R1 — Rectangular 0°/45°/90°",
    subtitle: "εa=400, εb=200, εc=−100 µε · E=200 GPa, ν=0.30 (steel)",
    inputs: "εa(0°)=400 µε, εb(45°)=200 µε, εc(90°)=−100 µε, E=200 GPa, ν=0.30",
    handCalc: [
      "εx = εa = 400 µε,   εy = εc = −100 µε",
      "γxy = 2εb − εx − εy = 400 − 400 + 100 = 100 µε",
      "εavg = 150 µε,  Rε = √[250²+50²] = 254.95 µε",
      "ε1 = 404.95 µε,  ε2 = −104.95 µε,  θp = ½·atan2(100,500) = 5.65°",
      "σx = E/(1−ν²)·(εx+νεy) = 81.32 MPa,  σy = 4.40 MPa",
      "τxy = G·γxy = 76.92 GPa × 100 µε = 7.69 MPa",
      "σ1 = 82.08 MPa,  σ2 = 3.64 MPa  (from σx, σy, τxy)",
    ],
    expected: [
      { label: "εx", value: 400, unit: "µε", prompt: "εx = εa" },
      { label: "εy", value: -100, unit: "µε", prompt: "εy = εc" },
      { label: "γxy (eng. shear)", value: 100, unit: "µε", prompt: "γxy = 2εb − εx − εy" },
      { label: "ε₁ principal", value: 404.95, unit: "µε", prompt: "ε₁ = (εx+εy)/2 + √[((εx−εy)/2)² + (γxy/2)²]" },
      { label: "ε₂ principal", value: -104.95, unit: "µε", prompt: "ε₂ = (εx+εy)/2 − √[((εx−εy)/2)² + (γxy/2)²]" },
      { label: "σ₁ principal stress", value: 82.08, unit: "MPa", prompt: "σ₁ = (σx+σy)/2 + √[((σx−σy)/2)² + τxy²],  σx = E/(1−ν²)·(εx+νεy),  σy = E/(1−ν²)·(εy+νεx),  τxy = G·γxy" },
      { label: "σ₂ principal stress", value: 3.64, unit: "MPa", prompt: "σ₂ = (σx+σy)/2 − √[((σx−σy)/2)² + τxy²]   (same σx, σy, τxy)" },
    ],
    rosette: { type: "rect", ea: 400, eb: 200, ec: -100, E: 200, nu: 0.3 },
  },
  {
    id: "D1", kind: "delta", title: "Rosette D1 — Delta 0°/60°/120°",
    subtitle: "εa=500, εb=100, εc=200 µε · E=70 GPa, ν=0.33 (aluminium)",
    inputs: "εa(0°)=500 µε, εb(60°)=100 µε, εc(120°)=200 µε, E=70 GPa, ν=0.33",
    handCalc: [
      "εx = εa = 500 µε",
      "εy = (εb+εc − ½εx)/1.5 = (300−250)/1.5 = 33.33 µε",
      "γxy = (εb−εc)/sin60° = −100/0.866 = −115.47 µε",
      "εavg = 266.67 µε,  Rε = √[233.33²+57.74²] = 240.37 µε",
      "ε1 = 507.04 µε,  ε2 = 26.30 µε,  θp = ½·atan2(−115.47,466.67) = −6.94°",
      "σx = 40.14 MPa,  σy = 15.56 MPa,  τxy = −3.04 MPa",
      "σ1 = 40.51 MPa,  σ2 = 15.19 MPa",
    ],
    expected: [
      { label: "εx", value: 500, unit: "µε", prompt: "εx = εa" },
      { label: "εy", value: 33.33, unit: "µε", prompt: "εy = (εb + εc − ½εx)/1.5" },
      { label: "γxy (eng. shear)", value: -115.47, unit: "µε", prompt: "γxy = (εb − εc)/sin60°" },
      { label: "ε₁ principal", value: 507.04, unit: "µε", prompt: "ε₁ = (εx+εy)/2 + √[((εx−εy)/2)² + (γxy/2)²]" },
      { label: "ε₂ principal", value: 26.3, unit: "µε", prompt: "ε₂ = (εx+εy)/2 − √[((εx−εy)/2)² + (γxy/2)²]" },
      { label: "σ₁ principal stress", value: 40.51, unit: "MPa", prompt: "σ₁ = (σx+σy)/2 + √[((σx−σy)/2)² + τxy²],  σx = E/(1−ν²)·(εx+νεy),  σy = E/(1−ν²)·(εy+νεx),  τxy = G·γxy" },
      { label: "σ₂ principal stress", value: 15.19, unit: "MPa", prompt: "σ₂ = (σx+σy)/2 − √[((σx−σy)/2)² + τxy²]   (same σx, σy, τxy)" },
    ],
    rosette: { type: "delta", ea: 500, eb: 100, ec: 200, E: 70, nu: 0.33 },
  },
];

export function computedForCase(c: ValidationCase): { label: string; value: number; unit: string }[] {
  if (c.stress) {
    const r = stressAnalysis(c.stress);
    return [
      { label: "σ₁ principal", value: r.sigma1, unit: "MPa" },
      { label: "σ₂ principal", value: r.sigma2, unit: "MPa" },
      { label: "θp (σ₁ direction)", value: r.thetaP, unit: "°" },
      { label: "τmax in-plane", value: r.tauMax, unit: "MPa" },
      { label: "σx′ at θ=" + c.stress.theta + "°", value: r.sxP, unit: "MPa" },
      { label: "τx′y′ at θ=" + c.stress.theta + "°", value: r.tauP, unit: "MPa" },
    ];
  }
  const r = rosetteAnalysis(c.rosette!);
  return [
    { label: "εx", value: r.ex, unit: "µε" },
    { label: "εy", value: r.ey, unit: "µε" },
    { label: "γxy (eng. shear)", value: r.gamma, unit: "µε" },
    { label: "ε₁ principal", value: r.eps1, unit: "µε" },
    { label: "ε₂ principal", value: r.eps2, unit: "µε" },
    { label: "σ₁ principal stress", value: r.sigma1, unit: "MPa" },
    { label: "σ₂ principal stress", value: r.sigma2, unit: "MPa" },
  ];
}
