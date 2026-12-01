import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, animate } from "framer-motion";
import Grainient from "./Grainient";

interface DashboardProps {
  /** Page step: 1–5 are this slide's five beats */
  step: number;
  active?: boolean;
}

const GREEN = "#0ECB81";
const RED = "#F6465D";
const EASE = [0.65, 0, 0.35, 1] as const; // slow in, slow out
const SOFT = [0.16, 1, 0.3, 1] as const;

// The story, one beat per scroll
const BEATS = [
  { title: "Every Agent Gets an Account", sub: "Each agent gets its own account, with credit attached." },
  { title: "Your Agent Lends", sub: "It puts $20,000 into a lending market you allow." },
  { title: "Your Agent Swaps", sub: "It swaps $8,000, and TRECC finds the best price for it." },
  { title: "Guardrails Hold", sub: "A market drops. The stop-loss closes the position automatically and caps the loss." },
  { title: "Executed at the Best Price", sub: "Your agent decides what to do. TRECC routes every action to the best market." },
];

// What the console shows at each beat
const STATE = [
  { value: 50000, pnl: 0, badge: "Ready" },
  { value: 50620, pnl: 620, badge: "Profit" },
  { value: 51240, pnl: 1240, badge: "Profit" },
  { value: 49690, pnl: -310, badge: "Protected" },
  { value: 54862.5, pnl: 4862.5, badge: "Profit" },
];

// Account value through the day. Chart units: x 0–100, y 0–100 (y = 10 is $56k, y = 90 is $48k)
const RAW_POINTS: [number, number][] = [
  [0, 71], [6, 70.2], [12, 69.4], [18, 68.4], [24, 65.4], [30, 62.6], [36, 59.4], [42, 57.6],
  [47, 60], [51, 66], [55, 71.5], [58, 73.1], [62, 71], [66, 66], [72, 58], [78, 48],
  [84, 38], [90, 30], [96, 24], [100, 21.4],
];
const REVEAL = [18, 30, 42, 58, 100];
/** Where a dollar value sits on the chart: $49,000 at y = 86, $55,500 near the top */
const yOf = (v: number) => 86 - ((v - 49000) / 6500) * 76;
// The story's points were written on a $48k–$56k scale; spread them over more of the chart so the candles stand tall
const POINTS: [number, number][] = RAW_POINTS.map(([x, y]) => [x, yOf(56000 - (y - 10) * 100)]);
const TICKS = [55000, 53000, 51000, 49000];
const PINS = [
  { beat: 1, at: 1, label: "Account opened" },
  { beat: 2, at: 4, label: "Lend $20,000" },
  { beat: 3, at: 7, label: "Swap $8,000" },
  { beat: 4, at: 11, label: "Stop-loss hit · position closed" },
  { beat: 5, at: 15, label: "Best route found" },
];

/** The account value at x, read off the story's points */
function valueAt(x: number) {
  for (let i = 0; i < POINTS.length - 1; i++) {
    const [x0, y0] = POINTS[i], [x1, y1] = POINTS[i + 1];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return POINTS[POINTS.length - 1][1];
}
/** Steady pseudo-random numbers, so the candles look the same on every visit */
const noise = (i: number, k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

// 48 candles: a random walk pulled toward the story's path, so it moves like a real market but still tells the story
const N = 48;
const W = 100 / N;
type Candle = { x: number; o: number; c: number; high: number; low: number; vol: number };
const CANDLES: Candle[] = (() => {
  const out: Candle[] = [];
  let prev = valueAt(0) + 0.5;
  for (let i = 0; i < N; i++) {
    const x = (i + 0.5) * W;
    const target = valueAt(x);
    const swing = x > 44 && x < 62 ? 2.8 : x > 62 ? 2.6 : 1.6; // the drop is the most volatile part
    const spike = noise(i, 7) > 0.88 ? 1.8 : 1; // now and then a much bigger candle
    const o = prev + (noise(i, 5) - 0.5) * 0.5;
    const c = o + (target - o) * 0.42 + (noise(i, 1) - 0.5) * 2 * swing * spike;
    out.push({
      x, o, c,
      high: Math.min(o, c) - (0.2 + noise(i, 2) ** 2 * 2.4) * swing,
      low: Math.max(o, c) + (0.2 + noise(i, 3) ** 2 * 2.4) * swing,
      vol: Math.min(8, 0.8 + Math.abs(c - o) * 0.7 + noise(i, 4) ** 1.5 * 4 * (swing / 1.4)),
    });
    prev = c;
  }
  return out;
})();
/** The stop-loss: set where the drop's lowest wick reaches, so the drop is what triggers it */
const STOP_Y = Math.max(...CANDLES.filter((k) => k.x > 50 && k.x < 62).map((k) => k.low)) - 1.2;
const STOP_VALUE = Math.round((49000 + ((86 - STOP_Y) / 76) * 6500) / 100) * 100;
const STOP_LABEL = "$" + STOP_VALUE.toLocaleString("en-US");
const STOP_SHORT = "$" + (STOP_VALUE / 1000).toFixed(1) + "k";
/** The close of the candle nearest x, so labels sit on the candles */
const closeNear = (x: number) => CANDLES.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)).c;

/** A dollar figure that glides to its new value instead of jumping */
function Money({ value, signed = false }: { value: number; signed?: boolean }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const controls = animate(from.current, value, { duration: 1.4, ease: EASE, onUpdate: (v) => { from.current = v; setShown(v); } });
    return () => controls.stop();
  }, [value]);
  const abs = Math.abs(shown).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return <>{signed ? (shown < -0.005 ? "−" : "+") : ""}${abs}</>;
}

export default function DashboardSlide({ step, active = true }: DashboardProps) {
  const beat = Math.min(Math.max(step, 1), 5); // 1–5
  const s = STATE[beat - 1];
  const isBase = step >= 1;
  const guarded = beat === 4;
  const reveal = REVEAL[beat - 1];
  const lastReveal = useRef(reveal);
  const prevReveal = Math.min(lastReveal.current, reveal);
  useEffect(() => { lastReveal.current = reveal; }, [reveal]);
  const pnlColor = s.pnl < 0 ? RED : s.pnl > 0 ? GREEN : "#C4C7CC";

  const sidePanelClass = "p-2.5 rounded-xl border bg-[#0D0E12] shadow-[0_12px_28px_rgba(0,0,0,0.36),inset_1px_1px_0_rgba(255,255,255,0.08),inset_-1px_-1px_0_rgba(0,0,0,0.8)] relative z-10 overflow-hidden flex flex-col min-h-0 transition-all duration-1000 ease-[cubic-bezier(0.65,0,0.35,1)]";
  const metricRowClass = "flex justify-between items-center text-[11px] gap-2 rounded-md border border-white/[0.045] bg-[#08090C] px-2 py-1 shadow-[inset_1px_1px_0_rgba(255,255,255,0.04),inset_-1px_-1px_0_rgba(0,0,0,0.65)] min-h-[27px]";
  const metricLabelClass = "text-white/50";
  const metricValue = "font-mono tabular-nums font-medium transition-colors duration-700";
  /** The card this beat is about glows; the others stay readable but quiet */
  const focus = (on: boolean, tint: string) => ({
    opacity: on ? 1 : 0.5,
    borderColor: on ? `${tint}66` : "rgba(255,255,255,0.07)",
    boxShadow: on ? `0 0 28px ${tint}1f, 0 12px 28px rgba(0,0,0,0.36)` : undefined,
  });

  return (
    <div className="h-screen w-full flex flex-col items-center justify-start pt-[6.75rem] sm:pt-[6rem] md:pt-[110px] pb-6 md:pb-10 px-4 md:px-6 relative overflow-hidden box-border">

      <div className="absolute inset-0 z-0 pointer-events-none opacity-60">
        <Grainient
          active={active}
          color1="#858585" color2="#000000" color3="#7d7d7d"
          timeSpeed={0.25} colorBalance={0.54} warpStrength={0.3} warpFrequency={0.5} warpSpeed={2} warpAmplitude={50}
          blendAngle={8} blendSoftness={0.05} rotationAmount={500} noiseScale={2} grainAmount={0.1} grainScale={2}
          grainAnimated={false} contrast={1.5} gamma={1} saturation={1} centerX={0} centerY={0} zoom={0.9}
        />
      </div>

      {/* Heading and a one-line explanation: the old one fades and blurs out while the new one settles in */}
      <div className="min-h-[3.75rem] md:min-h-[5rem] w-full flex items-start justify-center relative shrink-0 mb-3 md:mb-6 z-30 px-5 md:px-4">
        <AnimatePresence initial={false}>
          <motion.div key={beat}
            initial={{ opacity: 0, y: 18, filter: "blur(10px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -14, filter: "blur(10px)" }}
            transition={{ duration: 1, ease: SOFT }}
            className="absolute inset-x-0 mx-auto max-w-4xl text-center px-2">
            <h2 className="text-chrome font-medium text-[1.25rem] sm:text-2xl md:text-[2.15rem] tracking-tight leading-[1.25] pb-[0.12em]">{BEATS[beat - 1].title}</h2>
            <p className="text-[#8A8D93] font-light text-[11px] sm:text-sm md:text-base mt-1 md:mt-2">{BEATS[beat - 1].sub}</p>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* THE PLATFORM UI */}
      <motion.div
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: isBase ? 0 : 60, opacity: isBase ? 1 : 0 }}
        transition={{ duration: 1, ease: SOFT }}
        className="w-full max-w-[940px] md:max-w-[1080px] h-[62vh] sm:h-auto md:flex-1 min-h-[390px] sm:min-h-[430px] md:min-h-[500px] max-h-[62vh] sm:max-h-[calc(100vh-11rem)] md:max-h-[680px] flex flex-col shadow-[0_32px_90px_rgba(0,0,0,0.82),0_18px_36px_rgba(0,0,0,0.34),0_0_0_1px_rgba(255,255,255,0.035)] rounded-[1.25rem] relative z-10 border border-white/[0.09] bg-[#07080B]/96 backdrop-blur-sm overflow-hidden"
      >
        <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(circle_at_18%_0%,rgba(255,255,255,0.075),transparent_30%),linear-gradient(135deg,rgba(255,255,255,0.035),transparent_38%,rgba(0,0,0,0.16))]" />
        <div className="pointer-events-none absolute inset-[1px] z-0 rounded-[1.18rem] border border-white/[0.035] shadow-[inset_1px_1px_0_rgba(255,255,255,0.1),inset_-1px_-1px_0_rgba(0,0,0,0.85)]" />
        <div className="w-full h-full overflow-hidden flex flex-col relative z-10 rounded-[1.18rem]">

          {/* Header */}
          <div className="h-10 md:h-16 border-b border-white/[0.07] flex items-center justify-between gap-2 px-3 md:px-8 bg-[#0B0C10] shrink-0 z-20 shadow-[0_12px_28px_rgba(0,0,0,0.32),inset_0_1px_0_rgba(255,255,255,0.07)]">
            <div className="flex items-center gap-3 md:gap-5 min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                <span className="h-2.5 w-2.5 rounded-full bg-[#F6465D]/80 shadow-[0_0_12px_rgba(246,70,93,0.35)]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#F8C553]/75 shadow-[0_0_12px_rgba(248,197,83,0.28)]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#0ECB81]/75 shadow-[0_0_12px_rgba(14,203,129,0.32)]" />
              </div>
              <span className="text-white font-medium text-[11px] sm:text-base md:text-lg tracking-tight truncate">TRECC Agent Console</span>
            </div>
            <div className="flex items-center gap-3 md:gap-4 shrink-0">
              <span className="text-white/40 text-[11px] font-semibold uppercase tracking-widest hidden sm:inline">Account value</span>
              <span className="text-white bg-[#101217] px-2.5 py-1 rounded-lg border border-white/[0.09] text-[9px] sm:text-sm md:text-base font-mono tabular-nums shadow-[5px_7px_14px_rgba(0,0,0,0.3),inset_1px_1px_0_rgba(255,255,255,0.08),inset_-1px_-1px_0_rgba(0,0,0,0.72)]">
                <Money value={s.value} />
              </span>
            </div>
          </div>

          <div className="flex flex-1 min-h-0 overflow-hidden relative">

            {/* Sidebar: three cards, the one this step is about glows */}
            <div className="w-[18.5rem] border-r border-white/[0.07] p-3 hidden md:flex flex-col gap-4 bg-[#08090D] shrink-0 z-20 overflow-hidden justify-center relative">
              <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(255,255,255,0.025),rgba(0,0,0,0.28))] pointer-events-none" />

              <div className={sidePanelClass} style={focus(beat === 1, GREEN)}>
                <div className="flex items-center justify-between mb-2 shrink-0">
                  <span className="text-[10px] text-white/60 font-bold uppercase tracking-widest">Agent Account</span>
                  <span className="text-[9px] font-mono text-white/50 border border-white/[0.1] px-1.5 py-0.5 rounded-md bg-[#111319]">Own wallet</span>
                </div>
                <div className="space-y-1.5">
                  <div className={metricRowClass}><span className={metricLabelClass}>Balance</span><span className={metricValue}><Money value={s.value} /></span></div>
                  <div className={metricRowClass}><span className={metricLabelClass}>Credit</span><span className={metricValue} style={{ color: GREEN }}>Active</span></div>
                  <div className={metricRowClass}><span className={metricLabelClass}>Open positions</span><span className={metricValue}>{["0", "1", "2", "1", "3"][beat - 1]}</span></div>
                </div>
              </div>

              <div className={sidePanelClass} style={focus(beat === 4, RED)}>
                <div className="flex items-center justify-between mb-2 shrink-0">
                  <span className="text-[10px] text-white/60 font-bold uppercase tracking-widest">Guardrails</span>
                  <span className="text-[9px] font-mono border border-white/[0.1] px-1.5 py-0.5 rounded-md bg-[#111319] transition-colors duration-700" style={{ color: guarded ? RED : "rgba(255,255,255,.5)" }}>{guarded ? "Triggered" : "Always on"}</span>
                </div>
                <div className="space-y-1.5">
                  <div className={metricRowClass}><span className={metricLabelClass}>Stop-loss</span><span className={metricValue} style={{ color: guarded ? RED : undefined }}>{guarded ? "Hit" : STOP_LABEL}</span></div>
                  <div className={metricRowClass}><span className={metricLabelClass}>Allowed markets</span><span className={metricValue}>Lend · Swap · LP</span></div>
                  <div className={metricRowClass}><span className={metricLabelClass}>Liquidation</span><span className={metricValue} style={{ color: guarded ? RED : undefined }}>{guarded ? "Closed 1 position" : "Ready"}</span></div>
                </div>
              </div>

              <div className={sidePanelClass} style={focus(beat === 2 || beat === 3 || beat === 5, GREEN)}>
                <div className="flex items-center justify-between mb-2 shrink-0">
                  <span className="text-[10px] text-white/60 font-bold uppercase tracking-widest">Execution</span>
                  <span className="text-[9px] font-mono text-white/50 border border-white/[0.1] px-1.5 py-0.5 rounded-md bg-[#111319]">Best route</span>
                </div>
                <div className="space-y-1.5">
                  <div className={metricRowClass}><span className={metricLabelClass}>Last action</span><span className={metricValue}>{["—", "Lend $20,000", "Swap $8,000", "Close position", "Lend $20,000"][beat - 1]}</span></div>
                  <div className={metricRowClass}><span className={metricLabelClass}>Sent to</span><span className={metricValue}>{["—", "Market 2", "Market 5", "Market 3", "Market 2"][beat - 1]}</span></div>
                  <div className={metricRowClass}><span className={metricLabelClass}>Earning</span><span className={metricValue} style={{ color: beat === 5 ? GREEN : undefined }}>{["—", "6.4% a year", "Best price", "—", "6.4% a year"][beat - 1]}</span></div>
                </div>
              </div>
            </div>

            {/* Main chart area */}
            <div className="flex-1 flex flex-col bg-[radial-gradient(circle_at_54%_0%,rgba(255,255,255,0.07),transparent_34%)] relative overflow-hidden">

              <div className="absolute left-0 right-0 bottom-0 h-7 sm:h-10 border-t border-white/[0.04] flex justify-between items-center px-2.5 md:px-8 text-[7px] sm:text-[10px] md:text-[11px] text-white/30 z-10 font-mono tabular-nums pr-9 sm:pr-[4.5rem] font-medium bg-black/10">
                <span>09:00</span><span>12:00</span><span>15:00</span><span>18:00</span><span>21:00</span>
              </div>

              {/* Agent net P&L */}
              <div className="absolute left-3 top-[5%] z-30 sm:left-6 md:left-7">
                <div className="min-w-[13rem] sm:min-w-[17rem] rounded-xl border border-white/[0.07] bg-[#08090C]/95 px-3.5 py-3 sm:px-4 sm:py-3.5 shadow-[0_14px_32px_rgba(0,0,0,0.36),inset_1px_1px_0_rgba(255,255,255,0.06),inset_-1px_-1px_0_rgba(0,0,0,0.75)]">
                  <div className="flex items-center justify-between gap-4 mb-1.5">
                    <div className="text-white/42 text-[9px] sm:text-[10px] md:text-[11px] font-bold uppercase tracking-[0.18em]">Agent net P&L</div>
                    <div className="flex items-center gap-1.5 text-[9px] font-mono uppercase tracking-widest transition-colors duration-700" style={{ color: pnlColor }}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />{s.badge}
                    </div>
                  </div>
                  <div className="text-[1.45rem] sm:text-3xl md:text-[2.55rem] font-medium leading-none tracking-tight tabular-nums transition-colors duration-1000" style={{ color: pnlColor, textShadow: `0 3px 22px ${pnlColor}38` }}>
                    <Money value={s.pnl} signed />
                  </div>
                </div>
              </div>

              {/* The chart: drawn once for the whole day and revealed left to right, so every step glides */}
              <div className="flex-1 relative mr-9 sm:mr-[4.5rem] mb-7 sm:mb-10 min-h-0 ml-2 md:ml-8 mt-3 md:mt-6">
                <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                  {TICKS.slice(0, 3).map((v) => <line key={v} x1="0" x2="100" y1={yOf(v)} y2={yOf(v)} stroke="#fff" strokeOpacity="0.05" vectorEffect="non-scaling-stroke" />)}
                  <motion.line x1="0" x2="100" y1={STOP_Y} y2={STOP_Y} stroke={RED} strokeDasharray="4 6" vectorEffect="non-scaling-stroke"
                    initial={false} animate={{ strokeOpacity: guarded ? 0.75 : 0.3 }} transition={{ duration: 1, ease: EASE }} />
                  {CANDLES.map((k, i) => {
                    const shown = k.x <= reveal;
                    const up = k.c < k.o; // y runs down, so a lower y is a higher value
                    const color = up ? GREEN : RED;
                    const delay = shown ? (Math.max(0, k.x - prevReveal) / Math.max(1, reveal - prevReveal)) * 1.3 : 0;
                    return (
                      <g key={i} style={{ opacity: shown ? 1 : 0, transition: `opacity 0.55s ease ${delay}s` }}>
                        <line x1={k.x} x2={k.x} y1={k.high} y2={k.low} stroke={color} strokeOpacity="0.85" strokeWidth="1.6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                        <rect x={k.x - W * 0.34} width={W * 0.68} y={Math.min(k.o, k.c)} height={Math.max(0.8, Math.abs(k.o - k.c))} fill={color} style={{ filter: `drop-shadow(0 0 3px ${color}55)` }} />
                        <rect x={k.x - W * 0.34} width={W * 0.68} y={100 - k.vol} height={k.vol} fill={color} opacity="0.2" />
                      </g>
                    );
                  })}
                </svg>

                {/* Stop-loss tag on the price scale, like a trading terminal */}
                <span className="absolute -right-9 sm:-right-[4.4rem] -translate-y-1/2 z-10 rounded-[4px] px-1 sm:px-1.5 py-[1px] font-mono tabular-nums text-[7px] sm:text-[10px] text-white transition-opacity duration-1000"
                  style={{ top: `${STOP_Y}%`, background: RED, opacity: guarded ? 1 : 0.55 }}>
                  SL {STOP_SHORT}
                </span>

                {/* Price scale at round numbers */}
                {TICKS.map((v) => (
                  <span key={v} className="absolute -right-9 sm:-right-[4.25rem] -translate-y-1/2 font-mono tabular-nums text-[7px] sm:text-[10px] md:text-[11px] text-white/30" style={{ top: `${yOf(v)}%` }}>
                    ${v / 1000}k
                  </span>
                ))}


                {/* Labelled moments stay on the chart once reached; this step's are brightest */}
                {PINS.map((p) => {
                  const x = POINTS[p.at][0];
                  const y = closeNear(x);
                  const reached = p.beat <= beat;
                  const current = p.beat === beat;
                  const tint = p.beat === 4 ? RED : GREEN;
                  return (
                    <div key={p.label} className="absolute hidden sm:block transition-all duration-700 ease-out"
                      style={{ left: `${x}%`, top: `${y}%`, opacity: reached ? (current ? 1 : 0.7) : 0, transform: reached ? "translateY(0)" : "translateY(6px)", transitionDelay: current ? "1.1s" : "0s" }}>
                      <span className="absolute -left-[5px] -top-[5px] h-2.5 w-2.5 rounded-full border-2 bg-[#07080B]" style={{ borderColor: current ? tint : "rgba(255,255,255,.6)" }} />
                      <span className={`absolute ${p.beat === 4 ? "top-3" : "-top-8"} whitespace-nowrap rounded-md border bg-[#111319] px-2 py-0.5 font-mono text-[10px] md:text-[11px] text-[#e6e8eb] transition-colors duration-500 ${x > 75 ? "right-0" : "left-0"}`}
                        style={{ borderColor: current ? `${tint}88` : "rgba(255,255,255,.14)" }}>{p.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
