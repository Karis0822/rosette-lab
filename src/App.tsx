import { useMemo, useState, type CSSProperties } from "react";
import {
  Calculator, CircleDot, Compass, CheckCircle2, XCircle, FlaskConical, Ruler
} from "lucide-react";
import {
  stressAnalysis, rosetteAnalysis, VALIDATION_CASES, computedForCase, fmt, fmtSigned,
  type StressInput, type RosetteInput, type RosetteType
} from "./lib/mechanics";
import { MohrCircle, StrainMohr, StressElements, RosetteDiagram } from "./components/Visuals";

type Tab = "stress" | "rosette" | "validation";

const TABS: { id: Tab; label: string; icon: typeof Calculator }[] = [
  { id: "stress", label: "Stress analysis", icon: Calculator },
  { id: "rosette", label: "Strain rosette", icon: Ruler },
  { id: "validation", label: "Validation", icon: FlaskConical },
];

/* ── controls ──────────────────────────────────────────────────────────────── */
function SliderField({ label, symbol, value, min, max, step = 1, unit, onChange, color = "orange", hint }: {
  label: string; symbol: string; value: number; min: number; max: number; step?: number; unit: string;
  onChange: (v: number) => void; color?: "orange" | "teal" | "navy"; hint?: string;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  const cls = color === "teal" ? "teal" : color === "navy" ? "navy" : "";
  return (
    <div className="space-y-2">
      <div className="flex items-end justify-between gap-3">
        <label className="text-[13px] font-semibold text-[#101E2E]">{label} <span className="font-mono text-[11px] text-[#5B6B7F]">{symbol}</span></label>
        <div className="flex items-center gap-1 rounded-lg border border-[#E7E0D1] bg-white px-2 py-1">
          <input type="number" value={value} step={step} onChange={(e) => onChange(Number(e.target.value))} className="w-[72px] bg-transparent text-right font-mono text-[13px] font-bold outline-none" />
          <span className="text-[11px] text-[#5B6B7F]">{unit}</span>
        </div>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className={`w-full ${cls}`} style={{ "--fill": `${pct}%` } as CSSProperties} />
      <div className="flex justify-between font-mono text-[10px] text-[#8A9BAE]"><span>{min}</span>{hint && <span>{hint}</span>}<span>{max}</span></div>
    </div>
  );
}

function ResultCard({ label, value, unit, sub, accent = "orange" }: { label: string; value: string; unit: string; sub?: string; accent?: "orange" | "teal" | "navy" | "dark" }) {
  const bar = accent === "orange" ? "bg-[#E85D26]" : accent === "teal" ? "bg-[#0E7C7B]" : accent === "navy" ? "bg-[#13294B]" : "bg-[#101E2E]";
  return (
    <div className="rounded-2xl border border-[#E7E0D1] bg-white p-4 transition hover:border-[#8A9BAE]/60 hover:shadow-[0_10px_30px_-20px_rgba(16,30,46,0.5)]">
      <div className={`mb-3 h-1 w-8 rounded-full ${bar}`} />
      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#5B6B7F]">{label}</p>
      <p className="mt-1 font-mono text-[22px] font-bold leading-none tabular-nums text-[#101E2E]">{value} <span className="text-[12px] font-medium text-[#5B6B7F]">{unit}</span></p>
      {sub && <p className="mt-2 text-[12px] leading-snug text-[#5B6B7F]">{sub}</p>}
    </div>
  );
}

function Panel({ title, icon: Icon, tint = "#E85D26", children }: { title: string; icon: typeof Calculator; tint?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[22px] border border-[#E7E0D1] bg-white p-5">
      <h3 className="flex items-center gap-2 font-[Space_Grotesk] text-[17px] font-bold text-[#101E2E]"><Icon className="h-5 w-5" style={{ color: tint }} /> {title}</h3>
      {children}
    </div>
  );
}

/* ── app ───────────────────────────────────────────────────────────────────── */
export default function App() {
  const [tab, setTab] = useState<Tab>("stress");
  const [stress, setStress] = useState<StressInput>({ sx: 80, sy: 20, tau: 30, theta: 30 });
  const [rosette, setRosette] = useState<RosetteInput>({ type: "rect", ea: 400, eb: 200, ec: -100, E: 200, nu: 0.3 });
  const [valRun, setValRun] = useState(false);
  const [entries, setEntries] = useState<Record<string, string>>({});

  const S = useMemo(() => stressAnalysis(stress), [stress]);
  const Rr = useMemo(() => rosetteAnalysis(rosette), [rosette]);

  const validationRows = useMemo(() => VALIDATION_CASES.map((c) => {
    const comp = computedForCase(c);
    return { c, rows: c.expected.map((e, i) => ({ ...e, computed: comp[i]?.value ?? 0 })) };
  }), []);

  const loadStress = (s: StressInput) => { setStress(s); setTab("stress"); };
  const loadRosette = (r: RosetteInput) => { setRosette(r); setTab("rosette"); };

  // Hand-calculation check: compare each typed blank with the app's computed value.
  const checkedRows = validationRows.map(({ c, rows }) => {
    const checked = rows.map((r, i) => {
      const raw = entries[`${c.id}:${i}`] ?? "";
      const entered = raw.trim() === "" ? null : Number(raw);
      const tol = Math.max(0.05, Math.abs(r.computed) * 0.001);
      const diff = entered === null ? null : Math.abs(entered - r.computed);
      return { ...r, raw, entered, diff, pass: diff !== null && diff <= tol };
    });
    return { c, rows: checked };
  });
  const totalChecks = checkedRows.reduce((n, x) => n + x.rows.length, 0);
  const answeredChecks = checkedRows.reduce((n, x) => n + x.rows.filter((r) => r.entered !== null).length, 0);
  const correctChecks = checkedRows.reduce((n, x) => n + x.rows.filter((r) => r.pass).length, 0);
  const wrongChecks = answeredChecks - correctChecks;
  const allCorrect = totalChecks > 0 && correctChecks === totalChecks;

  const setEntry = (key: string, value: string) => setEntries((prev) => ({ ...prev, [key]: value }));
  const fillReference = (caseIndex: number) => {
    const { c, rows } = checkedRows[caseIndex];
    setEntries((prev) => {
      const next = { ...prev };
      rows.forEach((r, i) => { next[`${c.id}:${i}`] = String(r.value); });
      return next;
    });
  };
  const clearEntries = () => { setEntries({}); setValRun(false); };

  return (
    <div className="min-h-screen">
      {/* ── header ── */}
      <header className="sticky top-0 z-50 border-b border-[#101E2E]/10 bg-[#F6F3EC]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#101E2E] text-white"><Compass className="h-5 w-5" /></span>
            <span>
              <span className="block font-[Space_Grotesk] text-[19px] font-bold leading-none tracking-tight">Stress <span className="text-[#E85D26]">Calculator</span></span>
              <span className="mt-1 block font-mono text-[10px] uppercase tracking-[0.16em] text-[#5B6B7F]">Plane stress · Mohr's circle · rosettes</span>
            </span>
          </div>

        </div>

        <nav className="no-scrollbar mx-auto flex max-w-[1320px] gap-1 overflow-x-auto border-t border-[#101E2E]/5 px-4 py-2 sm:px-6">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${tab === t.id ? "bg-[#101E2E] text-white" : "text-[#5B6B7F] hover:bg-white hover:text-[#101E2E]"}`}>
              <t.icon className="h-4 w-4" /> {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-[1320px] px-4 py-7 sm:px-6">
        {/* ══════════ STRESS ══════════ */}
        {tab === "stress" && (
          <div className="fade-up">
            <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
              <div className="space-y-5">
                <Panel title="Inputs" icon={Calculator}>
                  <div className="mt-5 space-y-5">
                    <SliderField label="Normal stress (x)" symbol="σx" value={stress.sx} min={-200} max={200} unit="MPa" onChange={(v) => setStress({ ...stress, sx: v })} hint="tension +" />
                    <SliderField label="Normal stress (y)" symbol="σy" value={stress.sy} min={-200} max={200} unit="MPa" onChange={(v) => setStress({ ...stress, sy: v })} hint="tension +" />
                    <SliderField label="Shear stress" symbol="τxy" value={stress.tau} min={-200} max={200} unit="MPa" onChange={(v) => setStress({ ...stress, tau: v })} hint="+x face ↑" />
                    <SliderField label="Plane angle" symbol="θ" value={stress.theta} min={-90} max={90} unit="°" onChange={(v) => setStress({ ...stress, theta: v })} hint="CCW +" />
                  </div>
                  <div className="mt-5 flex flex-wrap gap-2">
                    {[
                      { l: "Uniaxial 100/0/0", s: { sx: 100, sy: 0, tau: 0, theta: 0 } },
                      { l: "Pure shear 0/0/50", s: { sx: 0, sy: 0, tau: 50, theta: 0 } },
                      { l: "Hydrostatic 60/60/0", s: { sx: 60, sy: 60, tau: 0, theta: 0 } },
                      { l: "Compressive −80/−20/0", s: { sx: -80, sy: -20, tau: 0, theta: 0 } },
                    ].map((p) => (
                      <button key={p.l} onClick={() => setStress(p.s)} className="rounded-full border border-[#E7E0D1] bg-[#FFFCF5] px-3 py-1.5 text-[11px] font-bold text-[#101E2E] transition hover:-translate-y-0.5 hover:border-[#E85D26] hover:text-[#E85D26]">{p.l}</button>
                    ))}
                  </div>
                </Panel>

                <div className="rounded-[22px] bg-[#13294B] p-5 text-white">
                  <h3 className="font-[Space_Grotesk] text-[16px] font-bold">Sign conventions</h3>
                  <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-white/75">
                    <li>• <strong className="text-white">σ &gt; 0</strong> tension · <strong className="text-white">σ &lt; 0</strong> compression</li>
                    <li>• <strong className="text-white">τxy &gt; 0</strong> on the +x face acting toward +y</li>
                    <li>• <strong className="text-white">θ &gt; 0</strong> counter-clockwise from the x-axis</li>
                    <li>• Mohr's circle ordinate: τ positive upward</li>
                    <li>• Units: stress MPa, angle degrees</li>
                  </ul>
                </div>

                <div className="space-y-3">
                  <div className="rounded-xl border border-[#E7E0D1] bg-[#FFFCF5] px-4 py-3">
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-[#8A9BAE]">Transformation</p>
                    <p className="font-mono text-[12.5px] leading-relaxed">σx′ = σavg + ((σx−σy)/2)·cos2θ + τxy·sin2θ<br />τx′y′ = −((σx−σy)/2)·sin2θ + τxy·cos2θ</p>
                  </div>
                  <div className="rounded-xl border border-[#E7E0D1] bg-[#FFFCF5] px-4 py-3">
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-[#8A9BAE]">Principal & max shear</p>
                    <p className="font-mono text-[12.5px] leading-relaxed">σ1,2 = σavg ± R,  R = √[((σx−σy)/2)² + τxy²]<br />tan2θp = 2τxy / (σx−σy),  τmax = R at θp + 45°</p>
                  </div>
                </div>
              </div>

              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <ResultCard label="σ₁ principal" value={fmt(S.sigma1, 2)} unit="MPa" accent="navy" sub={`at θp = ${fmtSigned(S.thetaP, 2)}°`} />
                  <ResultCard label="σ₂ principal" value={fmt(S.sigma2, 2)} unit="MPa" accent="dark" sub={`at ${fmtSigned(S.thetaP + 90, 2)}°`} />
                  <ResultCard label="τmax in-plane" value={fmt(S.tauMax, 2)} unit="MPa" accent="orange" sub={`at θs = ${fmtSigned(S.thetaS, 2)}°`} />
                  <ResultCard label="Absolute max shear" value={fmt(S.absMaxShear, 2)} unit="MPa" accent="teal" sub="plane stress, σz = 0" />
                  <ResultCard label="σx′ on θ-plane" value={fmt(S.sxP, 2)} unit="MPa" accent="teal" sub={`θ = ${fmtSigned(stress.theta, 0)}°`} />
                  <ResultCard label="σy′ on θ-plane" value={fmt(S.syP, 2)} unit="MPa" accent="teal" sub="σx′+σy′ = σx+σy" />
                  <ResultCard label="τx′y′ on θ-plane" value={fmt(S.tauP, 2)} unit="MPa" accent="orange" sub="zero when θ = θp" />
                  <ResultCard label="Centre C / Radius R" value={`${fmt(S.avg, 1)} / ${fmt(S.R, 1)}`} unit="MPa" accent="navy" sub="circle geometry" />
                </div>

                <Panel title="Mohr's circle" icon={CircleDot}>
                  <MohrCircle avg={S.avg} R={S.R} X={S.X} Y={S.Y} Xp={S.Xp} sigma1={S.sigma1} sigma2={S.sigma2} theta={stress.theta} thetaP={S.thetaP} />
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-[#5B6B7F]">
                    <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-[#E85D26]" />X (σx, τxy)</span>
                    <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-[#13294B]" />Y (σy, −τxy)</span>
                    <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-[#0E7C7B]" />X′ (σx′, τx′y′)</span>
                    <span className="font-mono">arc X→X′ = 2θ</span>
                  </div>
                </Panel>

                <Panel title="Stress elements" icon={Compass} tint="#0E7C7B">
                  <StressElements sx={stress.sx} sy={stress.sy} tau={stress.tau} theta={stress.theta} sxP={S.sxP} syP={S.syP} tauP={S.tauP} sigma1={S.sigma1} sigma2={S.sigma2} thetaP={S.thetaP} />
                </Panel>

                <div className="rounded-[22px] border border-[#E7E0D1] bg-[#FFFCF5] p-5">
                  <h3 className="font-[Space_Grotesk] text-[16px] font-bold text-[#101E2E]">Substituted values</h3>
                  <div className="mt-3 space-y-1.5 font-mono text-[12.5px] leading-relaxed text-[#101E2E]">
                    <p>1. σavg = ({fmt(stress.sx, 1)} + {fmt(stress.sy, 1)}) / 2 = <strong>{fmt(S.avg, 2)} MPa</strong></p>
                    <p>2. R = √[({fmt((stress.sx - stress.sy) / 2, 1)})² + ({fmt(stress.tau, 1)})²] = <strong>{fmt(S.R, 2)} MPa</strong></p>
                    <p>3. σ₁ = <strong>{fmt(S.sigma1, 2)} MPa</strong> &nbsp;·&nbsp; σ₂ = <strong>{fmt(S.sigma2, 2)} MPa</strong></p>
                    <p>4. θp = ½·atan2({fmt(2 * stress.tau, 1)}, {fmt(stress.sx - stress.sy, 1)}) = <strong>{fmtSigned(S.thetaP, 2)}°</strong></p>
                    <p>5. τmax = <strong>{fmt(S.tauMax, 2)} MPa</strong> at θs = <strong>{fmtSigned(S.thetaS, 2)}°</strong></p>
                    <p>6. σx′ = <strong>{fmt(S.sxP, 2)} MPa</strong> &nbsp;·&nbsp; τx′y′ = <strong>{fmt(S.tauP, 2)} MPa</strong> &nbsp;at θ = {fmtSigned(stress.theta, 0)}°</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════ ROSETTE ══════════ */}
        {tab === "rosette" && (
          <div className="fade-up">
            <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
              <div className="space-y-5">
                <Panel title="Rosette type" icon={Ruler} tint="#0E7C7B">
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    {(["rect", "delta"] as RosetteType[]).map((t) => (
                      <button key={t} onClick={() => setRosette({ ...rosette, type: t })} className={`rounded-2xl border-2 p-3 text-left transition ${rosette.type === t ? "border-[#0E7C7B] bg-[#0E7C7B]/5" : "border-[#E7E0D1] hover:border-[#0E7C7B]/50"}`}>
                        <p className="font-[Space_Grotesk] text-[15px] font-bold">{t === "rect" ? "Rectangular" : "Delta"}</p>
                        <p className="mt-0.5 font-mono text-[12px] text-[#5B6B7F]">{t === "rect" ? "0° · 45° · 90°" : "0° · 60° · 120°"}</p>
                      </button>
                    ))}
                  </div>

                  <div className="mt-5 space-y-5">
                    <SliderField label="Gauge a (0°)" symbol="εa" value={rosette.ea} min={-1000} max={1000} unit="µε" color="teal" onChange={(v) => setRosette({ ...rosette, ea: v })} />
                    <SliderField label={rosette.type === "rect" ? "Gauge b (45°)" : "Gauge b (60°)"} symbol="εb" value={rosette.eb} min={-1000} max={1000} unit="µε" color="teal" onChange={(v) => setRosette({ ...rosette, eb: v })} />
                    <SliderField label={rosette.type === "rect" ? "Gauge c (90°)" : "Gauge c (120°)"} symbol="εc" value={rosette.ec} min={-1000} max={1000} unit="µε" color="teal" onChange={(v) => setRosette({ ...rosette, ec: v })} />
                    <SliderField label="Young's modulus" symbol="E" value={rosette.E} min={10} max={400} unit="GPa" color="navy" onChange={(v) => setRosette({ ...rosette, E: v })} hint="steel 200 · alu 70" />
                    <SliderField label="Poisson's ratio" symbol="ν" value={rosette.nu} min={0} max={0.49} step={0.01} unit="" color="navy" onChange={(v) => setRosette({ ...rosette, nu: v })} hint="0.30 · 0.33" />
                  </div>
                </Panel>

                <Panel title="Gauge layout" icon={Compass} tint="#0E7C7B">
                  <RosetteDiagram type={rosette.type} ea={rosette.ea} eb={rosette.eb} ec={rosette.ec} thetaP={Rr.thetaP} />
                </Panel>

                <div className="rounded-xl border border-[#E7E0D1] bg-[#FFFCF5] px-4 py-3">
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-[#8A9BAE]">{rosette.type === "rect" ? "Rectangular rosette" : "Delta rosette"}</p>
                  <p className="font-mono text-[12.5px] leading-relaxed">
                    {rosette.type === "rect"
                      ? <>εx = εa &nbsp;·&nbsp; εy = εc<br />γxy = 2εb − εx − εy</>
                      : <>εx = εa<br />εy = (εb + εc − ½εx) / 1.5<br />γxy = (εb − εc) / sin60°</>}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E7E0D1] bg-[#FFFCF5] px-4 py-3">
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-[#8A9BAE]">Plane stress · Hooke's law</p>
                  <p className="font-mono text-[12.5px] leading-relaxed">σx = E/(1−ν²)·(εx + νεy) · σy = E/(1−ν²)·(εy + νεx)<br />τxy = G·γxy · G = E/[2(1+ν)]</p>
                </div>
              </div>

              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <ResultCard label="εx normal strain" value={fmt(Rr.ex, 1)} unit="µε" accent="teal" sub="x direction" />
                  <ResultCard label="εy normal strain" value={fmt(Rr.ey, 1)} unit="µε" accent="teal" sub="y direction" />
                  <ResultCard label="γxy shear strain" value={fmt(Rr.gamma, 1)} unit="µε" accent="orange" sub={`γxy/2 = ${fmt(Rr.gammaHalf, 1)} µε`} />
                  <ResultCard label="Shear modulus G" value={fmt(Rr.G, 2)} unit="GPa" accent="navy" sub="from E and ν" />
                  <ResultCard label="ε₁ principal strain" value={fmt(Rr.eps1, 1)} unit="µε" accent="navy" sub={`at θp = ${fmtSigned(Rr.thetaP, 2)}°`} />
                  <ResultCard label="ε₂ principal strain" value={fmt(Rr.eps2, 1)} unit="µε" accent="dark" sub="perpendicular to ε₁" />
                  <ResultCard label="σx / σy" value={`${fmt(Rr.sigmaX, 1)} / ${fmt(Rr.sigmaY, 1)}`} unit="MPa" accent="teal" sub={`τxy = ${fmt(Rr.tauXY, 2)} MPa`} />
                  <ResultCard label="σ₁ / σ₂" value={`${fmt(Rr.sigma1, 1)} / ${fmt(Rr.sigma2, 1)}`} unit="MPa" accent="orange" sub={`θp = ${fmtSigned(Rr.thetaPSigma, 2)}° · τmax = ${fmt(Rr.tauMax, 1)} MPa`} />
                </div>

                <Panel title="Mohr's circle for strain" icon={CircleDot} tint="#0E7C7B">
                  <StrainMohr avg={Rr.epsAvg} R={Rr.R} X={Rr.X} Y={Rr.Y} eps1={Rr.eps1} eps2={Rr.eps2} thetaP={Rr.thetaP} type={rosette.type} />
                  <p className="mt-1 font-mono text-[11px] text-[#5B6B7F]">abscissa ε (µε) · ordinate γ/2 (µε) · rosette gauges A, B, C plotted on circle</p>
                </Panel>

                <div className="rounded-[22px] border border-[#E7E0D1] bg-[#FFFCF5] p-5">
                  <h3 className="font-[Space_Grotesk] text-[16px] font-bold text-[#101E2E]">Substituted values</h3>
                  <div className="mt-3 space-y-1.5 font-mono text-[12.5px] leading-relaxed text-[#101E2E]">
                    <p>1. εx = <strong>{fmt(Rr.ex, 1)} µε</strong> &nbsp;·&nbsp; εy = <strong>{fmt(Rr.ey, 1)} µε</strong> &nbsp;·&nbsp; γxy = <strong>{fmt(Rr.gamma, 1)} µε</strong></p>
                    <p>2. Rε = √[({fmt((Rr.ex - Rr.ey) / 2, 1)})² + ({fmt(Rr.gammaHalf, 1)})²] = <strong>{fmt(Rr.R, 1)} µε</strong></p>
                    <p>3. ε₁ = <strong>{fmt(Rr.eps1, 1)} µε</strong> &nbsp;·&nbsp; ε₂ = <strong>{fmt(Rr.eps2, 1)} µε</strong> &nbsp;·&nbsp; θp = <strong>{fmtSigned(Rr.thetaP, 2)}°</strong></p>
                    <p>4. G = {fmt(rosette.E, 0)} / [2(1 + {fmt(rosette.nu, 2)})] = <strong>{fmt(Rr.G, 2)} GPa</strong></p>
                    <p>5. σx = <strong>{fmt(Rr.sigmaX, 2)} MPa</strong> &nbsp;·&nbsp; σy = <strong>{fmt(Rr.sigmaY, 2)} MPa</strong> &nbsp;·&nbsp; τxy = <strong>{fmt(Rr.tauXY, 2)} MPa</strong></p>
                    <p>6. σ₁ = <strong>{fmt(Rr.sigma1, 2)} MPa</strong> &nbsp;·&nbsp; σ₂ = <strong>{fmt(Rr.sigma2, 2)} MPa</strong></p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════ VALIDATION ══════════ */}
        {tab === "validation" && (
          <div className="fade-up">
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <h2 className="font-[Space_Grotesk] text-[24px] font-bold text-[#101E2E] sm:text-[28px]">Hand calculation check</h2>
              <button
                onClick={() => setValRun(true)}
                title="Compare your typed values with the app. Tolerance: ±0.05 or ±0.1% of the computed value."
                className="flex items-center gap-2 rounded-full bg-[#0E7C7B] px-4 py-2.5 text-[13px] font-bold text-white transition hover:bg-[#0a6362]"
              >
                <FlaskConical className="h-4 w-4" /> Compare answers
              </button>
              {valRun && (
                <span className={`flex items-center gap-2 rounded-full px-3.5 py-2 text-[12.5px] font-bold ${allCorrect ? "bg-[#0E7C7B]/10 text-[#0E7C7B]" : wrongChecks > 0 ? "bg-red-50 text-red-600" : "bg-[#F6F3EC] text-[#5B6B7F]"}`}>
                  {allCorrect ? <CheckCircle2 className="h-4 w-4" /> : wrongChecks > 0 ? <XCircle className="h-4 w-4" /> : null}
                  {answeredChecks === 0
                    ? "Enter your hand values in the blanks"
                    : allCorrect
                      ? `All ${totalChecks} answers match`
                      : `${correctChecks} / ${totalChecks} correct${answeredChecks < totalChecks ? ` · ${totalChecks - answeredChecks} blank` : ""}`}
                </span>
              )}
              {(answeredChecks > 0 || valRun) && (
                <button onClick={clearEntries} className="rounded-full border border-[#E7E0D1] bg-white px-3.5 py-2 text-[12px] font-bold text-[#5B6B7F] transition hover:border-[#101E2E] hover:text-[#101E2E]">
                  Clear
                </button>
              )}
            </div>

            <div className="space-y-5">
              {checkedRows.map(({ c, rows }, ci) => {
                const caseTotal = rows.length;
                const caseCorrect = rows.filter((r) => r.pass).length;
                const caseAnswered = rows.filter((r) => r.entered !== null).length;
                return (
                  <article key={c.id} className="overflow-hidden rounded-[22px] border border-[#E7E0D1] bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E0D1] bg-[#FFFCF5] px-5 py-4">
                      <div>
                        <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-[#E85D26]">
                          {c.id} · {c.kind === "stress" ? "plane stress" : c.kind === "rect" ? "rectangular rosette" : "delta rosette"}
                        </p>
                        <h3 className="mt-0.5 font-[Space_Grotesk] text-[17px] font-bold text-[#101E2E]">{c.title.split(" — ").pop() ?? c.title}</h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {c.stress ? (
                          <button onClick={() => loadStress(c.stress!)} className="rounded-full border-2 border-[#101E2E] px-4 py-2 text-[12px] font-bold transition hover:bg-[#101E2E] hover:text-white">Open in stress tab</button>
                        ) : (
                          <button onClick={() => loadRosette(c.rosette!)} className="rounded-full border-2 border-[#101E2E] px-4 py-2 text-[12px] font-bold transition hover:bg-[#101E2E] hover:text-white">Open in rosette tab</button>
                        )}
                        <button
                          onClick={() => fillReference(ci)}
                          title="Fill the blanks with the documented hand-calculation results"
                          className="rounded-full px-2.5 py-2 text-[12px] font-bold text-[#5B6B7F] underline decoration-[#8A9BAE] underline-offset-2 transition hover:text-[#0E7C7B]"
                        >
                          Reference answers
                        </button>
                      </div>
                    </div>

                    <div className="p-5">
                      <p className="text-[11px] font-bold uppercase tracking-widest text-[#5B6B7F]">Given</p>
                      <p className="mt-1 font-mono text-[12px] leading-relaxed text-[#101E2E]">{c.inputs}</p>

                      <div className="mt-4 overflow-x-auto">
                        <table className="w-full min-w-[760px] text-left text-[12.5px]">
                          <thead>
                            <tr className="border-b border-[#E7E0D1] text-[10px] uppercase tracking-wide text-[#5B6B7F]">
                              <th className="py-2 pr-3">Hand calculation</th>
                              <th className="py-2 pr-3">Your answer</th>
                              <th className="py-2 pr-3">App result</th>
                              <th className="py-2 pr-3">|Difference|</th>
                              <th className="py-2">Result</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map((r, i) => {
                              const key = `${c.id}:${i}`;
                              return (
                                <tr key={key} className="border-b border-[#F0EAD9] align-middle">
                                  <td className="py-3 pr-3">
                                    <p className="font-sans font-semibold text-[#101E2E]">{r.label}</p>
                                    {r.prompt && <p className="mt-0.5 max-w-[460px] font-mono text-[11.5px] leading-snug text-[#5B6B7F]">{r.prompt}</p>}
                                  </td>
                                  <td className="py-3 pr-3">
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="number"
                                        step="any"
                                        inputMode="decimal"
                                        aria-label={`${c.id} ${r.label}`}
                                        value={r.raw}
                                        onChange={(e) => setEntry(key, e.target.value)}
                                        placeholder="blank"
                                        className="w-[108px] rounded-lg border border-[#E7E0D1] bg-white px-2 py-1.5 text-right font-mono text-[12.5px] font-bold text-[#101E2E] outline-none transition placeholder:font-normal placeholder:text-[#B6BDC7] focus:border-[#0E7C7B]"
                                      />
                                      <span className="font-mono text-[11px] text-[#5B6B7F]">{r.unit}</span>
                                    </div>
                                  </td>
                                  <td className="py-3 pr-3 font-mono tabular-nums">
                                    {valRun ? `${fmt(r.computed, 2)} ${r.unit}` : "—"}
                                  </td>
                                  <td className="py-3 pr-3 font-mono tabular-nums">
                                    {valRun && r.diff !== null ? fmt(r.diff, 3) : "—"}
                                  </td>
                                  <td className="py-3">
                                    {!valRun ? (
                                      <span className="text-[#8A9BAE]">·</span>
                                    ) : r.entered === null ? (
                                      <span className="text-[#8A9BAE]">—</span>
                                    ) : r.pass ? (
                                      <span className="flex items-center gap-1 font-sans text-[12px] font-bold text-[#0E7C7B]"><CheckCircle2 className="h-4 w-4" /> PASS</span>
                                    ) : (
                                      <span className="flex items-center gap-1 font-sans text-[12px] font-bold text-red-500"><XCircle className="h-4 w-4" /> FAIL</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {valRun && (
                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E7E0D1] bg-[#FFFCF5] px-5 py-3">
                        <span className={`rounded-full px-3 py-1 font-mono text-[11px] font-bold ${caseCorrect === caseTotal ? "bg-[#0E7C7B] text-white" : "bg-white text-[#5B6B7F] ring-1 ring-[#E7E0D1]"}`}>
                          {caseCorrect} / {caseTotal} correct{caseAnswered < caseTotal ? ` · ${caseTotal - caseAnswered} blank` : ""}
                        </span>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
