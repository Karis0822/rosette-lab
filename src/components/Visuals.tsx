import { D2R, fmt, fmtSigned, type RosetteType } from "../lib/mechanics";

// ── shared geometry helpers ──────────────────────────────────────────────────
function useScale(minX: number, maxX: number, minY: number, maxY: number, W: number, H: number, padX = 64, padY = 48) {
  const rangeX = Math.max(maxX - minX, 1), rangeY = Math.max(maxY - minY, 1);
  const s = Math.min((W - padX * 2) / rangeX, (H - padY * 2) / rangeY);
  const cxData = (minX + maxX) / 2, cyData = (minY + maxY) / 2;
  const mx = (v: number) => W / 2 + (v - cxData) * s;
  const my = (v: number) => H / 2 - (v - cyData) * s;
  return { s, mx, my };
}

/**
 * Draws a directed circular arc in SVG coordinates (where angle increases CW).
 * Splits near-180° arcs into two segments so SVG never mis-renders semicircles.
 */
function AngleArc({
  cx, cy, r, startA, deltaA, color, strokeWidth = 1.8, dashed = false, arrow = true,
}: {
  cx: number; cy: number; r: number; startA: number; deltaA: number;
  color: string; strokeWidth?: number; dashed?: boolean; arrow?: boolean;
}) {
  if (r < 4 || Math.abs(deltaA) < 0.03) return null;
  const sweep = deltaA >= 0 ? 1 : 0;
  const endA = startA + deltaA;
  const x0 = cx + r * Math.cos(startA), y0 = cy + r * Math.sin(startA);
  const x1 = cx + r * Math.cos(endA), y1 = cy + r * Math.sin(endA);

  let d: string;
  if (Math.abs(deltaA) >= Math.PI - 0.04) {
    const midA = startA + deltaA / 2;
    const xm = cx + r * Math.cos(midA), ym = cy + r * Math.sin(midA);
    d = `M ${x0} ${y0} A ${r} ${r} 0 0 ${sweep} ${xm} ${ym} A ${r} ${r} 0 0 ${sweep} ${x1} ${y1}`;
  } else {
    const large = Math.abs(deltaA) > Math.PI ? 1 : 0;
    d = `M ${x0} ${y0} A ${r} ${r} 0 ${large} ${sweep} ${x1} ${y1}`;
  }

  // Tangent angle at the tip in direction of travel
  const tanA = endA + (deltaA >= 0 ? Math.PI / 2 : -Math.PI / 2);
  const ah = 6.5;
  const p1x = x1 - ah * Math.cos(tanA - 0.44), p1y = y1 - ah * Math.sin(tanA - 0.44);
  const p2x = x1 - ah * Math.cos(tanA + 0.44), p2y = y1 - ah * Math.sin(tanA + 0.44);

  return (
    <g>
      <path d={d} fill="none" stroke={color} strokeWidth={strokeWidth} strokeDasharray={dashed ? "4 3" : undefined} strokeLinecap="round" />
      {arrow && <polygon points={`${x1},${y1} ${p1x},${p1y} ${p2x},${p2y}`} fill={color} />}
    </g>
  );
}

function Dot({
  x, y, color, label, sub, dx = 0, dy = -16, anchor = "middle", r = 6.5,
}: {
  x: number; y: number; color: string; label: string; sub?: string;
  dx?: number; dy?: number; anchor?: "start" | "middle" | "end"; r?: number;
}) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={color} stroke="white" strokeWidth={2.4} />
      <circle cx={x} cy={y} r={2.2} fill="white" />
      <g transform={`translate(${x + dx},${y + dy})`}>
        <text textAnchor={anchor} fontSize={11} fontWeight={700} fill="#101E2E" style={{ paintOrder: "stroke", stroke: "white", strokeWidth: 4.5 }}>{label}</text>
        {sub && (
          <text y={12.5} textAnchor={anchor} fontSize={9.5} fill="#5B6B7F" fontFamily="JetBrains Mono" style={{ paintOrder: "stroke", stroke: "white", strokeWidth: 4.5 }}>
            {sub}
          </text>
        )}
      </g>
    </g>
  );
}

/** Places a point label radially outward from the circle centre so labels stay clear of the interior. */
function radialLabelOffset(px: number, py: number, cx: number, cy: number, dist = 22) {
  const ang = Math.atan2(py - cy, px - cx);
  const cos = Math.cos(ang), sin = Math.sin(ang);
  const dx = cos * dist;
  const dy = sin * dist + (sin >= 0 ? 4 : -4);
  const anchor: "start" | "middle" | "end" = cos > 0.35 ? "start" : cos < -0.35 ? "end" : "middle";
  return { dx, dy, anchor };
}

// ── MOHR'S CIRCLE (stress) ───────────────────────────────────────────────────
export function MohrCircle({ avg, R, X, Y, Xp, sigma1, sigma2, theta, thetaP, unit = "MPa" }: {
  avg: number; R: number; X: { x: number; y: number }; Y: { x: number; y: number }; Xp: { x: number; y: number };
  sigma1: number; sigma2: number; theta: number; thetaP: number; unit?: string;
}) {
  const W = 640, H = 420;
  const effR = Math.max(R, 10);
  const xs = [sigma2, sigma1, X.x, Y.x, Xp.x, 0];
  const minX = Math.min(...xs) - effR * 0.32 - 6, maxX = Math.max(...xs) + effR * 0.32 + 6;
  const minY = -effR * 1.32 - 6, maxY = effR * 1.32 + 6;
  const { s, mx, my } = useScale(minX, maxX, minY, maxY, W, H, 70, 50);
  const cx = mx(avg), cy = my(0), r = R * s;
  const x0 = Math.min(Math.max(mx(0), 28), W - 28);
  const y0 = cy;

  const hasCircle = R > 1e-4;
  // SVG screen angle of X: since τ is plotted upward, screen angle aX = atan2(-τ, d) = -2θp
  const aX = Math.atan2(-X.y, X.x - avg);
  const delta2Theta = 2 * theta * D2R; // +θ (CCW on element) -> CW (+delta) on τ-upward circle
  const delta2ThetaP = 2 * thetaP * D2R; // from X (-2θp) to σ₁ (0)

  const xPos = { x: mx(X.x), y: my(X.y) };
  const yPos = { x: mx(Y.x), y: my(Y.y) };
  const xpPos = { x: mx(Xp.x), y: my(Xp.y) };
  const s1Pos = { x: mx(sigma1), y: cy };
  const s2Pos = { x: mx(sigma2), y: cy };

  const xOff = radialLabelOffset(xPos.x, xPos.y, cx, cy, 18);
  const yOff = radialLabelOffset(yPos.x, yPos.y, cx, cy, 18);
  const xpOff = radialLabelOffset(xpPos.x, xpPos.y, cx, cy, 20);
  // Nudge σ₁ away from X or X′ if they are close to the +σ axis
  const nearS1Top = (X.x > avg && X.y >= 0 && Math.abs(X.y) < R * 0.45) || (Xp.x > avg && Xp.y >= 0 && Math.abs(Xp.y) < R * 0.45);
  const s1Dy = nearS1Top ? 22 : -18;
  const nearS2Bot = (Y.x < avg && Y.y <= 0 && Math.abs(Y.y) < R * 0.45);
  const s2Dy = nearS2Bot ? -18 : 22;

  const midArc2Theta = aX + delta2Theta / 2;
  const arcRTheta = Math.min(r * 0.42, 62);
  const arcRPrincipal = Math.min(r * 0.27, 40);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
      {/* axes */}
      <line x1={12} y1={y0} x2={W - 12} y2={y0} stroke="#101E2E" strokeWidth={1.4} />
      <polygon points={`${W - 10},${y0} ${W - 20},${y0 - 4.5} ${W - 20},${y0 + 4.5}`} fill="#101E2E" />
      <line x1={x0} y1={H - 12} x2={x0} y2={12} stroke="#101E2E" strokeWidth={1.4} />
      <polygon points={`${x0},10 ${x0 - 4.5},20 ${x0 + 4.5},20`} fill="#101E2E" />
      <text x={W - 14} y={y0 - 10} textAnchor="end" fontSize={12.5} fontWeight={700} fill="#101E2E" fontStyle="italic">σ ({unit})</text>
      <text x={x0 + 10} y={22} fontSize={12.5} fontWeight={700} fill="#101E2E" fontStyle="italic">τ ({unit})</text>
      <text x={x0 + 6} y={y0 + 14} fontSize={10} fontFamily="JetBrains Mono" fill="#8A9BAE">0</text>

      {hasCircle ? (
        <>
          {/* circle */}
          <circle cx={cx} cy={cy} r={r} fill="rgba(232,93,38,0.06)" stroke="#E85D26" strokeWidth={2.5} />
          {/* diameter X-C-Y */}
          <line x1={yPos.x} y1={yPos.y} x2={xPos.x} y2={xPos.y} stroke="#E85D26" strokeWidth={1.4} strokeDasharray="5 3" opacity={0.8} />
          {/* radius to X′ */}
          <line x1={cx} y1={cy} x2={xpPos.x} y2={xpPos.y} stroke="#0E7C7B" strokeWidth={1.8} />
          {/* radius to σ₁ */}
          <line x1={cx} y1={cy} x2={s1Pos.x} y2={cy} stroke="#13294B" strokeWidth={1.5} opacity={0.75} />

          {/* directed inner angle arcs */}
          {Math.abs(thetaP) > 0.5 && (
            <AngleArc cx={cx} cy={cy} r={arcRPrincipal} startA={aX} deltaA={delta2ThetaP} color="#13294B" strokeWidth={1.6} dashed />
          )}
          {Math.abs(theta) > 0.5 && (
            <>
              <AngleArc cx={cx} cy={cy} r={arcRTheta} startA={aX} deltaA={delta2Theta} color="#0E7C7B" strokeWidth={2} />
              <text
                x={cx + (arcRTheta + 18) * Math.cos(midArc2Theta)}
                y={cy + (arcRTheta + 18) * Math.sin(midArc2Theta) + 4}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={700}
                fontFamily="JetBrains Mono"
                fill="#0E7C7B"
                style={{ paintOrder: "stroke", stroke: "white", strokeWidth: 4 }}
              >
                2θ = {fmtSigned(2 * theta, 0)}°
              </text>
            </>
          )}

          {/* points */}
          <Dot x={s1Pos.x} y={s1Pos.y} color="#13294B" label="σ₁" sub={fmt(sigma1, 1)} dx={14} dy={s1Dy} anchor="start" />
          <Dot x={s2Pos.x} y={s2Pos.y} color="#64748B" label="σ₂" sub={fmt(sigma2, 1)} dx={-14} dy={s2Dy} anchor="end" />
          <Dot x={yPos.x} y={yPos.y} color="#13294B" label="Y" sub={`(${fmt(Y.x, 0)}, ${fmtSigned(Y.y, 0)})`} dx={yOff.dx} dy={yOff.dy} anchor={yOff.anchor} />
          <Dot x={xPos.x} y={xPos.y} color="#E85D26" label="X" sub={`(${fmt(X.x, 0)}, ${fmtSigned(X.y, 0)})`} dx={xOff.dx} dy={xOff.dy} anchor={xOff.anchor} />
          {Math.abs(theta) > 0.05 && (
            <Dot x={xpPos.x} y={xpPos.y} color="#0E7C7B" label="X′" sub={`(${fmt(Xp.x, 1)}, ${fmtSigned(Xp.y, 1)})`} dx={xpOff.dx} dy={xpOff.dy} anchor={xpOff.anchor} />
          )}

          {/* centre & R */}
          <circle cx={cx} cy={cy} r={4.5} fill="#101E2E" stroke="white" strokeWidth={2} />
          <text x={cx} y={cy + 20} textAnchor="middle" fontSize={10} fontWeight={700} fill="#101E2E" style={{ paintOrder: "stroke", stroke: "white", strokeWidth: 4 }}>
            C ({fmt(avg, 1)})
          </text>
          <text x={cx} y={cy - r - 10} textAnchor="middle" fontSize={10} fontFamily="JetBrains Mono" fontWeight={600} fill="#E85D26" style={{ paintOrder: "stroke", stroke: "white", strokeWidth: 4 }}>
            τmax = R = {fmt(R, 1)} {unit} · 2θp = {fmtSigned(2 * thetaP, 1)}°
          </text>
        </>
      ) : (
        <>
          <Dot x={cx} y={cy} color="#E85D26" label="Hydrostatic state" sub={`σ₁ = σ₂ = ${fmt(avg, 1)} ${unit}, R = 0`} dy={-18} />
        </>
      )}
    </svg>
  );
}

// ── STRAIN MOHR (with rosette gauges A, B, C plotted directly on circle) ─────
export function StrainMohr({
  avg, R, X, Y, eps1, eps2, thetaP = 0, type = "rect",
}: {
  avg: number; R: number; X: { x: number; y: number }; Y: { x: number; y: number };
  eps1: number; eps2: number; thetaP?: number; type?: RosetteType;
}) {
  const W = 640, H = 370;
  const effR = Math.max(R, 20);
  const xs = [eps2, eps1, X.x, Y.x, 0];
  const minX = Math.min(...xs) - effR * 0.34 - 10, maxX = Math.max(...xs) + effR * 0.34 + 10;
  const minY = -effR * 1.36 - 10, maxY = effR * 1.36 + 10;
  const { s, mx, my } = useScale(minX, maxX, minY, maxY, W, H, 72, 48);
  const cx = mx(avg), cy = my(0), r = R * s;
  const x0 = Math.min(Math.max(mx(0), 28), W - 28);
  const y0 = cy;

  const hasCircle = R > 1e-4;
  const d = (X.x - Y.x) / 2;
  const g2 = X.y; // γxy / 2

  // Exact Mohr points for gauges a, b, c at physical angles α
  const gaugeAngles = type === "rect" ? [0, 45, 90] : [0, 60, 120];
  const gaugeNames = ["A (0°)", type === "rect" ? "B (45°)" : "B (60°)", type === "rect" ? "C (90°)" : "C (120°)"];
  const gaugePoints = gaugeAngles.map((a, i) => {
    const c2 = Math.cos(2 * a * D2R), s2 = Math.sin(2 * a * D2R);
    const exA = avg + d * c2 + g2 * s2;
    const g2A = -d * s2 + g2 * c2;
    return { name: gaugeNames[i], eps: exA, g2: g2A, px: mx(exA), py: my(g2A) };
  });

  const aX = Math.atan2(-X.y, X.x - avg);
  const delta2ThetaP = 2 * thetaP * D2R;
  const arcR = Math.min(r * 0.34, 48);

  const s1Pos = { x: mx(eps1), y: cy };
  const s2Pos = { x: mx(eps2), y: cy };
  // Smart vertical offset for ε₁ and ε₂ so they don't collide with nearby gauge points
  const nearS1Top = gaugePoints.some((g) => g.eps > avg && g.g2 >= 0 && Math.abs(g.g2) < R * 0.55);
  const nearS2Bot = gaugePoints.some((g) => g.eps < avg && g.g2 <= 0 && Math.abs(g.g2) < R * 0.55);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
      {/* axes */}
      <line x1={12} y1={y0} x2={W - 12} y2={y0} stroke="#101E2E" strokeWidth={1.4} />
      <polygon points={`${W - 10},${y0} ${W - 20},${y0 - 4.5} ${W - 20},${y0 + 4.5}`} fill="#101E2E" />
      <line x1={x0} y1={H - 12} x2={x0} y2={12} stroke="#101E2E" strokeWidth={1.4} />
      <polygon points={`${x0},10 ${x0 - 4.5},20 ${x0 + 4.5},20`} fill="#101E2E" />
      <text x={W - 14} y={y0 - 10} textAnchor="end" fontSize={12.5} fontWeight={700} fill="#101E2E" fontStyle="italic">ε (µε)</text>
      <text x={x0 + 10} y={22} fontSize={12.5} fontWeight={700} fill="#101E2E" fontStyle="italic">γ/2 (µε)</text>
      <text x={x0 + 6} y={y0 + 14} fontSize={10} fontFamily="JetBrains Mono" fill="#8A9BAE">0</text>

      {hasCircle ? (
        <>
          <circle cx={cx} cy={cy} r={r} fill="rgba(14,124,123,0.06)" stroke="#0E7C7B" strokeWidth={2.5} />

          {/* Diameter X-C-Y */}
          <line x1={mx(Y.x)} y1={my(Y.y)} x2={mx(X.x)} y2={my(X.y)} stroke="#0E7C7B" strokeWidth={1.4} strokeDasharray="5 3" opacity={0.8} />

          {/* Radii to rosette gauges B and C (shows 90° spacing for rect, 120° equilateral spacing for delta) */}
          {gaugePoints.slice(1).map((g) => (
            <line key={g.name} x1={cx} y1={cy} x2={g.px} y2={g.py} stroke="#E85D26" strokeWidth={1.2} strokeDasharray="3 3" opacity={0.65} />
          ))}

          {/* Principal axis radius & 2θp arc */}
          <line x1={cx} y1={cy} x2={s1Pos.x} y2={cy} stroke="#13294B" strokeWidth={1.5} opacity={0.75} />
          {Math.abs(thetaP) > 0.5 && (
            <AngleArc cx={cx} cy={cy} r={arcR} startA={aX} deltaA={delta2ThetaP} color="#13294B" strokeWidth={1.7} dashed />
          )}

          {/* Principal strain points */}
          <Dot x={s1Pos.x} y={s1Pos.y} color="#13294B" label="ε₁" sub={fmt(eps1, 1)} dx={14} dy={nearS1Top ? 22 : -18} anchor="start" />
          <Dot x={s2Pos.x} y={s2Pos.y} color="#64748B" label="ε₂" sub={fmt(eps2, 1)} dx={-14} dy={nearS2Bot ? -18 : 22} anchor="end" />

          {/* Rosette gauge points A, B, C directly on Mohr's circle */}
          {gaugePoints.map((g, i) => {
            const off = radialLabelOffset(g.px, g.py, cx, cy, 18);
            const col = i === 0 ? "#0E7C7B" : i === 1 ? "#E85D26" : "#13294B";
            return (
              <Dot
                key={g.name}
                x={g.px}
                y={g.py}
                color={col}
                label={g.name}
                sub={`(${fmt(g.eps, 0)}, ${fmtSigned(g.g2, 0)})`}
                dx={off.dx}
                dy={off.dy}
                anchor={off.anchor}
              />
            );
          })}

          {/* Centre & top readout */}
          <circle cx={cx} cy={cy} r={4.5} fill="#101E2E" stroke="white" strokeWidth={2} />
          <text x={cx} y={cy + 20} textAnchor="middle" fontSize={10} fontWeight={700} fill="#101E2E" style={{ paintOrder: "stroke", stroke: "white", strokeWidth: 4 }}>
            C ({fmt(avg, 1)})
          </text>
          <text x={cx} y={cy - r - 10} textAnchor="middle" fontSize={10} fontFamily="JetBrains Mono" fontWeight={600} fill="#0E7C7B" style={{ paintOrder: "stroke", stroke: "white", strokeWidth: 4 }}>
            Rε = {fmt(R, 1)} µε · 2θp = {fmtSigned(2 * thetaP, 1)}° · {type === "rect" ? "A–B–C at 90° on circle" : "A–B–C at 120° on circle"}
          </text>
        </>
      ) : (
        <Dot x={cx} y={cy} color="#0E7C7B" label="Isotropic strain" sub={`ε₁ = ε₂ = ${fmt(avg, 1)} µε, γmax = 0`} dy={-18} />
      )}
    </svg>
  );
}

// ── STRESS ELEMENT (clean CAD normal arrows + half-barbed shear harpoons) ────
function NormalArrow({ x1, y1, x2, y2, color }: { x1: number; y1: number; x2: number; y2: number; color: string }) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 6) return null;
  const ux = dx / len, uy = dy / len;
  const px = -uy, py = ux;
  const ah = Math.min(10, len * 0.48);
  const aw = 4.4;
  const notch = ah * 0.76;
  const sx2 = x2 - ux * notch, sy2 = y2 - uy * notch;
  const w1x = x2 - ux * ah + px * aw, w1y = y2 - uy * ah + py * aw;
  const w2x = x2 - ux * ah - px * aw, w2y = y2 - uy * ah - py * aw;

  return (
    <g>
      {/* Crisp white knockout halo so normal arrows overpass shear lines cleanly */}
      <line x1={x1} y1={y1} x2={sx2} y2={sy2} stroke="white" strokeWidth={5} strokeLinecap="round" />
      <line x1={x1} y1={y1} x2={sx2} y2={sy2} stroke={color} strokeWidth={2.4} strokeLinecap="round" />
      <polygon points={`${x2},${y2} ${w1x},${w1y} ${sx2},${sy2} ${w2x},${w2y}`} fill={color} />
    </g>
  );
}

/**
 * Classic structural-mechanics half-barbed (harpoon) shear arrow.
 * (ox, oy) is the unit outward normal of the element face, so the single barb
 * always flares cleanly away from the square.
 */
function ShearHarpoon({
  x1, y1, x2, y2, ox, oy, color = "#101E2E",
}: {
  x1: number; y1: number; x2: number; y2: number; ox: number; oy: number; color?: string;
}) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 8) return null;
  const ux = dx / len, uy = dy / len;
  const ah = 10.5;
  const barb = 5.4;
  const bx = x2 - ux * ah + ox * barb;
  const by = y2 - uy * ah + oy * barb;
  const ix = x2 - ux * (ah * 0.68);
  const iy = y2 - uy * (ah * 0.68);

  return (
    <g>
      <line x1={x1} y1={y1} x2={x2 - ux * 1.5} y2={y2 - uy * 1.5} stroke={color} strokeWidth={2} strokeLinecap="round" />
      <polygon points={`${x2},${y2} ${bx},${by} ${ix},${iy}`} fill={color} />
    </g>
  );
}

function Element({
  cx, cy, rot, sx, sy, tau, maxAbs, title, sub, axes, color, angleLabel,
}: {
  cx: number; cy: number; rot: number; sx: number; sy: number; tau: number; maxAbs: number;
  title: string; sub: string; axes: [string, string]; color: string; angleLabel?: string;
}) {
  const h = 34; // 68×68 element square — generous room for arrows & arcs
  const EPS = 0.05;
  const nLen = (v: number) => 18 + 22 * Math.min(1, Math.abs(v) / maxAbs);
  const sHalf = Math.min(h - 2, 13 + 14 * Math.min(1, Math.abs(tau) / maxAbs));
  const dShear = h + 6.5; // clean offset outside the square border
  const faceGap = 1.5;

  const hasSx = Math.abs(sx) >= EPS;
  const hasSy = Math.abs(sy) >= EPS;
  const hasTau = Math.abs(tau) >= EPS;

  const rotRad = -rot * D2R; // physical CCW -> SVG angle
  const arcR = 52;

  return (
    <g>
      {/* Horizontal +x reference axis (non-rotated) */}
      <line x1={cx - 64} y1={cy} x2={cx + 68} y2={cy} stroke="#D8D0BE" strokeWidth={1.1} strokeDasharray="3 3" />

      {/* Angle arc from +x reference to rotated local +x axis */}
      {angleLabel && Math.abs(rot) >= 0.5 && (
        <g>
          <line x1={cx} y1={cy} x2={cx + 64 * Math.cos(rotRad)} y2={cy + 64 * Math.sin(rotRad)} stroke={color} strokeWidth={1.1} strokeDasharray="3 3" opacity={0.65} />
          <AngleArc cx={cx} cy={cy} r={arcR} startA={0} deltaA={rotRad} color={color} strokeWidth={1.6} />
          <text
            x={cx + (arcR + 13) * Math.cos(rotRad / 2)}
            y={cy + (arcR + 13) * Math.sin(rotRad / 2) + 4}
            textAnchor="middle"
            fontSize={10.5}
            fontWeight={700}
            fontStyle="italic"
            fill={color}
            style={{ paintOrder: "stroke", stroke: "white", strokeWidth: 3.5 }}
          >
            {angleLabel}
          </text>
        </g>
      )}

      {/* Rotated stress block + arrows */}
      <g transform={`translate(${cx},${cy}) rotate(${-rot})`}>
        {/* Subtle shear arrows drawn FIRST so normal arrows overpass cleanly */}
        {hasTau && (
          <g>
            {/* +x (right) face: τ > 0 acts +y (UP = -SVG y), outward (+1, 0) */}
            {tau > 0 ? (
              <ShearHarpoon x1={dShear} y1={sHalf} x2={dShear} y2={-sHalf} ox={1} oy={0} />
            ) : (
              <ShearHarpoon x1={dShear} y1={-sHalf} x2={dShear} y2={sHalf} ox={1} oy={0} />
            )}
            {/* -x (left) face: τ > 0 acts -y (DOWN = +SVG y), outward (-1, 0) */}
            {tau > 0 ? (
              <ShearHarpoon x1={-dShear} y1={-sHalf} x2={-dShear} y2={sHalf} ox={-1} oy={0} />
            ) : (
              <ShearHarpoon x1={-dShear} y1={sHalf} x2={-dShear} y2={-sHalf} ox={-1} oy={0} />
            )}
            {/* +y (top) face: τ > 0 acts +x (RIGHT), outward (0, -1) */}
            {tau > 0 ? (
              <ShearHarpoon x1={-sHalf} y1={-dShear} x2={sHalf} y2={-dShear} ox={0} oy={-1} />
            ) : (
              <ShearHarpoon x1={sHalf} y1={-dShear} x2={-sHalf} y2={-dShear} ox={0} oy={-1} />
            )}
            {/* -y (bottom) face: τ > 0 acts -x (LEFT), outward (0, +1) */}
            {tau > 0 ? (
              <ShearHarpoon x1={sHalf} y1={dShear} x2={-sHalf} y2={dShear} ox={0} oy={1} />
            ) : (
              <ShearHarpoon x1={-sHalf} y1={dShear} x2={sHalf} y2={dShear} ox={0} oy={1} />
            )}
          </g>
        )}

        {/* Element body */}
        <rect x={-h} y={-h} width={h * 2} height={h * 2} rx={2} fill="#FFFCF5" stroke={color} strokeWidth={2.4} />

        {/* Subtle local coordinate axes inside the element */}
        <line x1={-6} y1={6} x2={16} y2={6} stroke="#94A3B8" strokeWidth={1.1} />
        <polygon points="18,6 13.5,4 13.5,8" fill="#94A3B8" />
        <line x1={-6} y1={6} x2={-6} y2={-16} stroke="#94A3B8" strokeWidth={1.1} />
        <polygon points="-6,-18 -8,-13.5 -4,-13.5" fill="#94A3B8" />
        {/* Keep axis letters upright by counter-rotating at their anchor */}
        <g transform={`translate(22, 6) rotate(${rot})`}>
          <text textAnchor="middle" dominantBaseline="central" fontSize={9.5} fontWeight={700} fontStyle="italic" fill="#64748B">{axes[0]}</text>
        </g>
        <g transform={`translate(-6, -23) rotate(${rot})`}>
          <text textAnchor="middle" dominantBaseline="central" fontSize={9.5} fontWeight={700} fontStyle="italic" fill="#64748B">{axes[1]}</text>
        </g>

        {/* Normal arrows on +x and -x faces (only when |sx| >= 0.05) */}
        {hasSx && (sx > 0 ? (
          <>
            <NormalArrow x1={h + faceGap} y1={0} x2={h + faceGap + nLen(sx)} y2={0} color={color} />
            <NormalArrow x1={-h - faceGap} y1={0} x2={-h - faceGap - nLen(sx)} y2={0} color={color} />
          </>
        ) : (
          <>
            <NormalArrow x1={h + faceGap + nLen(sx)} y1={0} x2={h + faceGap} y2={0} color={color} />
            <NormalArrow x1={-h - faceGap - nLen(sx)} y1={0} x2={-h - faceGap} y2={0} color={color} />
          </>
        ))}

        {/* Normal arrows on +y (top) and -y (bottom) faces (only when |sy| >= 0.05) */}
        {hasSy && (sy > 0 ? (
          <>
            <NormalArrow x1={0} y1={-h - faceGap} x2={0} y2={-h - faceGap - nLen(sy)} color={color} />
            <NormalArrow x1={0} y1={h + faceGap} x2={0} y2={h + faceGap + nLen(sy)} color={color} />
          </>
        ) : (
          <>
            <NormalArrow x1={0} y1={-h - faceGap - nLen(sy)} x2={0} y2={-h - faceGap} color={color} />
            <NormalArrow x1={0} y1={h + faceGap + nLen(sy)} x2={0} y2={h + faceGap} color={color} />
          </>
        ))}
      </g>

      {/* Horizontal, non-rotating labels below each element */}
      <text x={cx} y={224} textAnchor="middle" fontSize={11.5} fontWeight={700} fill="#101E2E">{title}</text>
      <text x={cx} y={240} textAnchor="middle" fontSize={10} fontFamily="JetBrains Mono" fill="#5B6B7F">{sub}</text>
    </g>
  );
}

export function StressElements({ sx, sy, tau, theta, sxP, syP, tauP, sigma1, sigma2, thetaP }: {
  sx: number; sy: number; tau: number; theta: number; sxP: number; syP: number; tauP: number; sigma1: number; sigma2: number; thetaP: number;
}) {
  const maxAbs = Math.max(
    Math.abs(sx), Math.abs(sy), Math.abs(tau),
    Math.abs(sxP), Math.abs(syP), Math.abs(tauP),
    Math.abs(sigma1), Math.abs(sigma2), 1
  );
  return (
    <svg viewBox="0 0 660 272" className="w-full h-auto select-none">
      <Element
        cx={110} cy={112} rot={0} sx={sx} sy={sy} tau={tau} maxAbs={maxAbs}
        title="Original (0°)"
        sub={`σx=${fmt(sx, 0)} · σy=${fmt(sy, 0)} · τ=${fmt(tau, 0)}`}
        axes={["x", "y"]}
        color="#E85D26"
      />
      <Element
        cx={330} cy={112} rot={theta} sx={sxP} sy={syP} tau={tauP} maxAbs={maxAbs}
        title={`Rotated (θ = ${fmtSigned(theta, 0)}°)`}
        sub={`σx′=${fmt(sxP, 1)} · σy′=${fmt(syP, 1)} · τ′=${fmt(tauP, 1)}`}
        axes={["x′", "y′"]}
        color="#0E7C7B"
        angleLabel="θ"
      />
      <Element
        cx={550} cy={112} rot={thetaP} sx={sigma1} sy={sigma2} tau={0} maxAbs={maxAbs}
        title={`Principal (θp = ${fmtSigned(thetaP, 1)}°)`}
        sub={`σ₁=${fmt(sigma1, 1)} · σ₂=${fmt(sigma2, 1)} · τ=0`}
        axes={["1", "2"]}
        color="#13294B"
        angleLabel="θp"
      />
      <text x={330} y={263} textAnchor="middle" fontSize={10} fill="#5B6B7F">
        Normal arrows: outward = tension (+), inward = compression (−) · Harpoon arrows: shear τ (absent when τ = 0)
      </text>
    </svg>
  );
}

// ── ROSETTE DIAGRAM (physically accurate foil gauges, axes, angle arcs & θp) ─
export function RosetteDiagram({
  type, ea, eb, ec, thetaP,
}: {
  type: RosetteType; ea: number; eb: number; ec: number; thetaP?: number;
}) {
  const angles = type === "rect" ? [0, 45, 90] : [0, 60, 120];
  const vals = [ea, eb, ec];
  const names = ["a", "b", "c"];
  const cx = 180, cy = 204;
  const padStart = 46, padLen = 54, tipR = 106;

  // Serpentine foil resistance grid (6 parallel active strands aligned along local +x)
  const gridPath = [
    `M ${padStart - 4} -6`,
    `L ${padStart + padLen - 6} -6`,
    `Q ${padStart + padLen - 3} -6 ${padStart + padLen - 3} -4.8`,
    `Q ${padStart + padLen - 3} -3.6 ${padStart + padLen - 6} -3.6`,
    `L ${padStart + 6} -3.6`,
    `Q ${padStart + 3} -3.6 ${padStart + 3} -2.4`,
    `Q ${padStart + 3} -1.2 ${padStart + 6} -1.2`,
    `L ${padStart + padLen - 6} -1.2`,
    `Q ${padStart + padLen - 3} -1.2 ${padStart + padLen - 3} 0`,
    `Q ${padStart + padLen - 3} 1.2 ${padStart + padLen - 6} 1.2`,
    `L ${padStart + 6} 1.2`,
    `Q ${padStart + 3} 1.2 ${padStart + 3} 2.4`,
    `Q ${padStart + 3} 3.6 ${padStart + 6} 3.6`,
    `L ${padStart + padLen - 6} 3.6`,
    `Q ${padStart + padLen - 3} 3.6 ${padStart + padLen - 3} 4.8`,
    `Q ${padStart + padLen - 3} 6 ${padStart + padLen - 6} 6`,
    `L ${padStart - 4} 6`,
  ].join(" ");

  // Explicit label anchors so nothing ever clips on any edge
  const labelPos = (a: number): { x: number; y: number; anchor: "start" | "middle" | "end" } => {
    if (a === 0) return { x: cx + tipR + 10, y: cy - 3, anchor: "start" };
    if (a === 45) return { x: cx + 82, y: cy - 88, anchor: "start" };
    if (a === 60) return { x: cx + 62, y: cy - 110, anchor: "start" };
    if (a === 90) return { x: cx, y: cy - tipR - 28, anchor: "middle" };
    return { x: cx - 62, y: cy - 110, anchor: "end" }; // 120°
  };

  // Keep the longer arm of the undirected principal axis in the upper half-plane (above the bottom legend)
  const rawPRad = thetaP !== undefined ? -thetaP * D2R : 0;
  const pRad = Math.sin(rawPRad) > 0 ? rawPRad + Math.PI : rawPRad;

  return (
    <svg viewBox="0 0 380 310" className="w-full h-auto select-none">
      {/* Subtle reference circle */}
      <circle cx={cx} cy={cy} r={tipR} fill="none" stroke="#E7E0D1" strokeWidth={1} strokeDasharray="3 4" />

      {/* x and y coordinate reference axes */}
      <line x1={38} y1={cy} x2={316} y2={cy} stroke="#CBD5E1" strokeWidth={1.2} strokeDasharray="4 3" />
      <polygon points={`320,${cy} 312,${cy - 3.5} 312,${cy + 3.5}`} fill="#94A3B8" />
      <text x={315} y={cy + 16} textAnchor="end" fontSize={10} fontWeight={700} fontStyle="italic" fill="#64748B">+x (0°)</text>

      <line x1={cx} y1={258} x2={cx} y2={38} stroke="#CBD5E1" strokeWidth={1.2} strokeDasharray="4 3" />
      <polygon points={`${cx},34 ${cx - 3.5},42 ${cx + 3.5},42`} fill="#94A3B8" />
      <text x={cx + 8} y={44} fontSize={10} fontWeight={700} fontStyle="italic" fill="#64748B">+y (90°)</text>

      {/* Principal strain ε₁ direction axis */}
      {thetaP !== undefined && (
        <g opacity={0.85}>
          <line
            x1={cx - 46 * Math.cos(pRad)}
            y1={cy - 46 * Math.sin(pRad)}
            x2={cx + 114 * Math.cos(pRad)}
            y2={cy + 114 * Math.sin(pRad)}
            stroke="#13294B"
            strokeWidth={1.4}
            strokeDasharray="6 3"
          />
          <circle cx={cx + 114 * Math.cos(pRad)} cy={cy + 114 * Math.sin(pRad)} r={3} fill="#13294B" />
        </g>
      )}

      {/* Angle dimension arcs (measured CCW from +x) */}
      <AngleArc cx={cx} cy={cy} r={23} startA={0} deltaA={-angles[1] * D2R} color="#0E7C7B" strokeWidth={1.4} arrow={false} />
      <text
        x={cx + 31 * Math.cos((-angles[1] / 2) * D2R)}
        y={cy + 31 * Math.sin((-angles[1] / 2) * D2R) + 3}
        textAnchor="middle"
        fontSize={9}
        fontWeight={700}
        fontFamily="JetBrains Mono"
        fill="#0E7C7B"
        style={{ paintOrder: "stroke", stroke: "white", strokeWidth: 3 }}
      >
        {angles[1]}°
      </text>

      <AngleArc cx={cx} cy={cy} r={35} startA={0} deltaA={-angles[2] * D2R} color="#5B6B7F" strokeWidth={1.2} dashed arrow={false} />
      <text
        x={cx + 42 * Math.cos((-(angles[1] + angles[2]) / 2) * D2R)}
        y={cy + 42 * Math.sin((-(angles[1] + angles[2]) / 2) * D2R) + 3}
        textAnchor="middle"
        fontSize={9}
        fontWeight={700}
        fontFamily="JetBrains Mono"
        fill="#5B6B7F"
        style={{ paintOrder: "stroke", stroke: "white", strokeWidth: 3 }}
      >
        {angles[2]}°
      </text>

      {/* Three foil strain gauges */}
      {angles.map((a, i) => {
        const val = vals[i];
        const isComp = val < 0;
        const accent = isComp ? "#E85D26" : "#0E7C7B";
        const padFill = isComp ? "rgba(232,93,38,0.10)" : "rgba(14,124,123,0.10)";
        const lp = labelPos(a);

        return (
          <g key={a}>
            {/* Rotated foil gauge assembly along angle a */}
            <g transform={`translate(${cx},${cy}) rotate(${-a})`}>
              {/* Lead wires from O to solder tabs */}
              <line x1={0} y1={0} x2={padStart - 4} y2={-6} stroke="#101E2E" strokeWidth={1.1} opacity={0.45} />
              <line x1={0} y1={0} x2={padStart - 4} y2={6} stroke="#101E2E" strokeWidth={1.1} opacity={0.45} />
              {/* Carrier backing */}
              <rect x={padStart} y={-9.5} width={padLen} height={19} rx={3.5} fill={padFill} stroke={accent} strokeWidth={1.3} />
              {/* Solder tabs */}
              <rect x={padStart - 5} y={-8} width={6} height={4} rx={1} fill="#101E2E" opacity={0.75} />
              <rect x={padStart - 5} y={4} width={6} height={4} rx={1} fill="#101E2E" opacity={0.75} />
              {/* Serpentine foil grid aligned along measurement axis */}
              <path d={gridPath} fill="none" stroke={accent} strokeWidth={1.35} strokeLinecap="round" strokeLinejoin="round" />
              {/* Gauge axis endpoint dot */}
              <circle cx={tipR} cy={0} r={3.5} fill={accent} stroke="white" strokeWidth={1.5} />
            </g>

            {/* Upright, unclipped gauge callout */}
            <text x={lp.x} y={lp.y} textAnchor={lp.anchor} fontSize={11.5} fontWeight={800} fill="#101E2E" style={{ paintOrder: "stroke", stroke: "white", strokeWidth: 4 }}>
              ε{names[i]} <tspan fontWeight={500} fontSize={9.5} fill="#5B6B7F">({a}°)</tspan>
            </text>
            <text x={lp.x} y={lp.y + 13} textAnchor={lp.anchor} fontSize={10} fontFamily="JetBrains Mono" fontWeight={700} fill={accent} style={{ paintOrder: "stroke", stroke: "white", strokeWidth: 4 }}>
              {fmtSigned(val, 0)} µε
            </text>
          </g>
        );
      })}

      {/* Point O */}
      <circle cx={cx} cy={cy} r={6} fill="#101E2E" stroke="white" strokeWidth={2} />
      <text x={cx - 12} y={cy + 18} textAnchor="end" fontSize={10} fontWeight={700} fill="#101E2E">O</text>

      {/* Principal direction badge & legend */}
      {thetaP !== undefined && (
        <g transform="translate(190, 274)">
          <rect x={-118} y={-11} width={236} height={20} rx={10} fill="#F6F3EC" stroke="#E7E0D1" />
          <line x1={-106} y1={-1} x2={-86} y2={-1} stroke="#13294B" strokeWidth={1.6} strokeDasharray="5 2.5" />
          <text x={-78} y={2.5} fontSize={10} fontFamily="JetBrains Mono" fontWeight={600} fill="#13294B">
            Principal ε₁ axis: θp = {fmtSigned(thetaP, 2)}°
          </text>
        </g>
      )}
      <text x={190} y={302} textAnchor="middle" fontSize={9.5} fill="#5B6B7F">
        Active foil strands parallel to gauge axis · teal = tension (+), orange = compression (−)
      </text>
    </svg>
  );
}
