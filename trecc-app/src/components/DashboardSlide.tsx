import { motion, AnimatePresence } from "framer-motion";
import Grainient from "./Grainient";

interface DashboardProps {
  /** Page step: 1–5 are this slide's five beats */
  step: number;
  active?: boolean;
}

const GREEN = "#0ECB81";
const RED = "#F6465D";

// One agent's day, as a story told in five beats
const BEATS = [
  { kicker: "01 · GET AN AGENT", title: "Every Agent Gets Its Own Wallet", sub: "Spin up an agent with its own account, identity and full history." },
  { kicker: "02 · GIVE IT CREDIT", title: "Add a Credit Line", sub: "Attach credit to the agent in one call, sized to what it holds." },
  { kicker: "03 · INVEST ANYWHERE", title: "Tell It Where to Work", sub: "Lend, swap, provide liquidity: the agent acts in any market you allow." },
  { kicker: "04 · GUARDRAILS", title: "Safe by Default", sub: "Loss limits, auto-exit and liquidation keep every agent in bounds." },
  { kicker: "05 · TRECC ROUTER", title: "Routed to the Best Market", sub: "One interface. TRECC finds the best rate and executes every action." },
];

const STATE = [
  { value: "$50,000.00", note: "Wallet created", noteColor: "#8A8D93", balance: "$50,000", credit: "—", status: "New" },
  { value: "$50,000.00", note: "+ $25,000 credit available", noteColor: GREEN, balance: "$50,000", credit: "$25,000", status: "Ready" },
  { value: "$75,000.00", note: "3 positions opening", noteColor: "#C4C7CC", balance: "$37,000", credit: "$25,000", status: "Investing" },
  { value: "$74,080.00", note: "−$920.00 · auto-exit at −5%", noteColor: RED, balance: "$46,080", credit: "$25,000", status: "Protected" },
  { value: "$76,284.20", note: "+$1,284.20 today", noteColor: GREEN, balance: "$38,284", credit: "$25,000", status: "Earning" },
];

// Account value through the day, as percentages of the chart area (x right, y down)
const POINTS: [number, number][] = [
  [2, 74], [10, 73.7], [17, 74.4], [24, 61], [30, 60.2], [36, 55.5], [43, 53.7], [49, 52.8],
  [55, 55.5], [59, 61], [64, 58.9], [69, 51.8], [75, 47.2], [82, 42.6], [89, 39.3], [98, 35],
];
const POINTS_SHOWN = [2, 4, 8, 10, 16];
const MARKERS: { at: number; label: string }[] = [
  { at: 0, label: "Wallet created" },
  { at: 3, label: "Credit added" },
  { at: 5, label: "Lend · Swap · Liquidity" },
  { at: 9, label: "Auto-exit" },
  { at: 13, label: "Re-routed" },
];
const LOSS_LIMIT_Y = 65;

const ROUTES = [
  { action: "Lend $20,000", market: "Market 2", result: "6.4%" },
  { action: "Swap $8,000", market: "Market 5", result: "best price" },
  { action: "Liquidity $10,000", market: "Market 1", result: "9.1%" },
];

const fade = { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -6 }, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] as const } };

export default function DashboardSlide({ step, active = true }: DashboardProps) {
  const beat = Math.min(Math.max(step, 1), 5); // 1–5
  const s = STATE[beat - 1];
  const isBase = step >= 1;
  const guarded = beat === 4;
  const routed = beat === 5;
  const lineColor = guarded ? RED : GREEN;

  const shown = POINTS.slice(0, POINTS_SHOWN[beat - 1]);
  const line = shown.map(([x, y], i) => `${i ? "L" : "M"} ${x} ${y}`).join(" ");
  const area = `${line} L ${shown[shown.length - 1][0]} 100 L ${shown[0][0]} 100 Z`;
  const markers = MARKERS.filter((m) => m.at < shown.length);

  const card = (state: "off" | "on" | "hot" | "warn") =>
    `p-2.5 rounded-xl border bg-[#0D0E12] relative overflow-hidden flex flex-col min-h-0 transition-all duration-500 shadow-[0_12px_28px_rgba(0,0,0,0.36),inset_1px_1px_0_rgba(255,255,255,0.08),inset_-1px_-1px_0_rgba(0,0,0,0.8)] ${
      state === "off" ? "opacity-35 border-white/[0.07]" : state === "hot" ? "border-[#0ECB81]/45 shadow-[0_0_24px_rgba(14,203,129,0.12)]" : state === "warn" ? "border-[#F6465D]/50 shadow-[0_0_24px_rgba(246,70,93,0.14)]" : "border-white/[0.07]"
    }`;
  const row = "flex justify-between items-center text-[11px] gap-2 rounded-md border border-white/[0.045] bg-[#08090C] px-2 py-1 min-h-[27px] shadow-[inset_1px_1px_0_rgba(255,255,255,0.04),inset_-1px_-1px_0_rgba(0,0,0,0.65)]";
  const label = "text-white/50";
  const num = "font-mono tabular-nums font-medium";
  const cardTitle = (title: string, tag: string, tagColor?: string) => (
    <div className="flex items-center justify-between mb-2 shrink-0">
      <span className="text-[10px] text-white/60 font-bold uppercase tracking-widest">{title}</span>
      <span className="text-[9px] font-mono text-white/60 border border-white/[0.12] px-1.5 py-0.5 rounded-md bg-[#111319]" style={tagColor ? { color: tagColor } : undefined}>{tag}</span>
    </div>
  );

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

      {/* Beat heading */}
      <div className="min-h-[5.5rem] md:min-h-[8rem] w-full flex items-start justify-center relative shrink-0 mb-2 md:mb-6 z-30 px-5 md:px-4">
        <AnimatePresence mode="wait">
          <motion.div key={beat} {...fade} className="absolute inset-x-0 mx-auto max-w-4xl text-center px-2">
            <div className="font-mono text-[10px] md:text-xs tracking-[0.3em] text-[#8A8D93]">{BEATS[beat - 1].kicker}</div>
            <h2 className="text-chrome font-medium text-[1.45rem] sm:text-3xl md:text-5xl tracking-tight leading-tight mt-2">{BEATS[beat - 1].title}</h2>
            <p className="text-[#8A8D93] font-light text-xs sm:text-base md:text-lg mt-1 md:mt-2">{BEATS[beat - 1].sub}</p>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Agent console */}
      <motion.div
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: isBase ? 0 : 60, opacity: isBase ? 1 : 0 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        className="w-full max-w-[940px] md:max-w-[1080px] h-[58vh] sm:h-auto md:flex-1 min-h-[360px] sm:min-h-[420px] md:min-h-[480px] max-h-[60vh] sm:max-h-[calc(100vh-12rem)] md:max-h-[640px] flex flex-col shadow-[0_32px_90px_rgba(0,0,0,0.82),0_18px_36px_rgba(0,0,0,0.34),0_0_0_1px_rgba(255,255,255,0.035)] rounded-[1.25rem] relative z-10 border border-white/[0.09] bg-[#07080B]/96 backdrop-blur-sm overflow-hidden"
      >
        <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(circle_at_18%_0%,rgba(255,255,255,0.075),transparent_30%),linear-gradient(135deg,rgba(255,255,255,0.035),transparent_38%,rgba(0,0,0,0.16))]" />
        <div className="w-full h-full overflow-hidden flex flex-col relative z-10 rounded-[1.18rem]">

          {/* Header */}
          <div className="h-10 md:h-14 border-b border-white/[0.07] flex items-center justify-between gap-2 px-3 md:px-7 bg-[#0B0C10] shrink-0">
            <div className="flex items-center gap-3 md:gap-4 min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                <span className="h-2.5 w-2.5 rounded-full bg-[#F6465D]/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#F8C553]/75" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#0ECB81]/75" />
              </div>
              <span className="text-white font-medium text-[11px] sm:text-base md:text-lg tracking-tight truncate">TRECC Agent Console</span>
            </div>
            <div className="flex items-center gap-2 shrink-0 font-mono text-[9px] sm:text-xs">
              <span className="hidden sm:inline px-2.5 py-1 rounded-lg border border-white/[0.09] bg-[#101217]">Agent #A-1042</span>
              <span className="px-2.5 py-1 rounded-lg border border-white/[0.09] bg-[#101217]" style={{ color: guarded ? RED : GREEN }}>● {s.status}</span>
            </div>
          </div>

          <div className="flex flex-1 min-h-0 overflow-hidden relative">
            {/* Sidebar */}
            <div className="w-[17.5rem] border-r border-white/[0.07] p-3 hidden md:flex flex-col gap-3 bg-[#08090D] shrink-0 justify-center">
              <div className={card(beat <= 2 ? "hot" : "on")}>
                {cardTitle("Agent Wallet", "OWN ACCOUNT")}
                <div className="space-y-1.5">
                  <div className={row}><span className={label}>Balance</span><span className={num}>{s.balance}</span></div>
                  <div className={row}><span className={label}>Credit line</span><span className={num}>{s.credit}</span></div>
                  <div className={row}><span className={label}>Status</span><span className={num}>{s.status}</span></div>
                </div>
              </div>
              <div className={card(beat < 4 ? "off" : guarded ? "warn" : "on")}>
                {cardTitle("Guardrails", guarded ? "TRIGGERED" : "SET", guarded ? RED : undefined)}
                <div className="space-y-1.5">
                  <div className={row}><span className={label}>Loss limit</span><span className={num}>5%</span></div>
                  <div className={row}><span className={label}>Max per market</span><span className={num}>$10,000</span></div>
                  <div className={row}><span className={label}>Auto-exit</span><span className={num} style={{ color: guarded ? RED : undefined }}>{guarded ? "Triggered" : "On"}</span></div>
                </div>
              </div>
              <div className={card(routed ? "hot" : "off")}>
                {cardTitle("Router", "BEST RATE")}
                <div className="space-y-1.5">
                  <div className={row}><span className={label}>Best market</span><span className={num}>{routed ? "Market 1" : "—"}</span></div>
                  <div className={row}><span className={label}>Rate</span><span className={num} style={{ color: routed ? GREEN : undefined }}>{routed ? "9.1%" : "—"}</span></div>
                  <div className={row}><span className={label}>Actions today</span><span className={num}>{routed ? "38" : "—"}</span></div>
                </div>
              </div>
            </div>

            {/* Main area */}
            <div className="flex-1 relative overflow-hidden bg-[radial-gradient(circle_at_54%_0%,rgba(255,255,255,0.07),transparent_34%)]">
              {/* Chart */}
              <div className="absolute inset-x-0 top-0 bottom-7 sm:bottom-9">
                <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="agent-fill" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor={lineColor} stopOpacity="0.28" />
                      <stop offset="100%" stopColor={lineColor} stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[22, 40, 58, 76].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="#fff" strokeOpacity="0.03" vectorEffect="non-scaling-stroke" />)}
                  {beat >= 4 && <line x1="0" x2="100" y1={LOSS_LIMIT_Y} y2={LOSS_LIMIT_Y} stroke={RED} strokeOpacity="0.7" strokeDasharray="6 8" vectorEffect="non-scaling-stroke" />}
                  <motion.path d={area} fill="url(#agent-fill)" animate={{ d: area }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
                  <motion.path d={line} fill="none" stroke={lineColor} strokeWidth="2.4" vectorEffect="non-scaling-stroke" animate={{ d: line, stroke: lineColor }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
                </svg>
                {beat >= 4 && (
                  <span className="absolute right-3 font-mono text-[9px] sm:text-[11px]" style={{ top: `calc(${LOSS_LIMIT_Y}% - 1.1rem)`, color: RED }}>LOSS LIMIT −5%</span>
                )}
                {markers.map(({ at, label: text }) => {
                    const [x, y] = POINTS[at];
                    return (
                      <div key={text} className="absolute hidden sm:block" style={{ left: `${x}%`, top: `${y}%` }}>
                        <span className="absolute -left-[5px] -top-[5px] h-2.5 w-2.5 rounded-full border-2 border-white bg-[#07080B]" />
                        <span className="absolute left-0 -top-8 whitespace-nowrap rounded-md border border-white/[0.14] bg-[#111319] px-2 py-0.5 font-mono text-[9px] sm:text-[11px] text-[#e6e8eb]">{text}</span>
                      </div>
                    );
                  })}
              </div>

              <div className="absolute left-0 right-0 bottom-0 h-7 sm:h-9 border-t border-white/[0.04] flex justify-between items-center px-3 md:px-6 text-[8px] sm:text-[10px] md:text-[11px] text-white/30 font-mono tabular-nums">
                <span>09:00</span><span>12:00</span><span>15:00</span><span>18:00</span><span>21:00</span>
              </div>

              {/* Account value */}
              <div className="absolute left-3 top-3 sm:left-5 sm:top-5 z-20 min-w-[12rem] sm:min-w-[15rem] rounded-xl border border-white/[0.07] bg-[#08090C]/95 px-3.5 py-3 sm:px-4 sm:py-3.5 shadow-[0_14px_32px_rgba(0,0,0,0.36),inset_1px_1px_0_rgba(255,255,255,0.06)]">
                <div className="text-white/45 text-[9px] sm:text-[11px] font-bold uppercase tracking-[0.18em]">Account value</div>
                <AnimatePresence mode="popLayout">
                  <motion.div key={s.value} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
                    className="text-[1.4rem] sm:text-3xl md:text-[2.3rem] font-medium leading-none tracking-tight tabular-nums mt-1.5" style={{ color: guarded ? "#ffd7dc" : "#fff" }}>
                    {s.value}
                  </motion.div>
                </AnimatePresence>
                <div className="font-mono text-[10px] sm:text-xs mt-1.5" style={{ color: s.noteColor }}>{s.note}</div>
              </div>

              {/* Right-hand panel: the instruction, the guardrail alert, then the routes */}
              <div className="absolute right-3 top-3 sm:right-5 sm:top-5 z-20 w-[min(26rem,calc(100%-15rem))] hidden sm:flex flex-col gap-3">
                <AnimatePresence mode="popLayout">
                  {(beat === 3 || beat === 4) && (
                    <motion.div key="ask" {...fade} className="rounded-xl border border-white/10 bg-[#0D0E12] px-3.5 py-3">
                      <div className="font-mono text-xs text-[#e6e8eb]"><span style={{ color: GREEN }}>› </span>Put idle funds where they earn the most. Keep risk low.</div>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {["Lend", "Swap", "Provide liquidity", "Stake", "Any market"].map((p, i) => (
                          <span key={p} className="rounded-full border bg-[#111319] px-2.5 py-1 text-[11px]" style={{ borderColor: i < 3 ? `${GREEN}8c` : "rgba(255,255,255,.14)", color: i < 3 ? GREEN : "#cfd2d6" }}>{p}</span>
                        ))}
                      </div>
                    </motion.div>
                  )}
                  {guarded && (
                    <motion.div key="alert" {...fade} className="rounded-xl border border-[#F6465D]/45 bg-[#140B0D] px-3.5 py-3 text-xs leading-relaxed">
                      <b style={{ color: RED }}>Guardrail hit:</b> Market 3 fell 4.8%, close to the 5% loss limit.
                      <div className="text-[#8A8D93]">Auto-exit moved $10,000 back to the wallet. Credit repaid first.</div>
                    </motion.div>
                  )}
                  {routed && (
                    <motion.div key="routes" {...fade} className="rounded-xl border border-[#0ECB81]/35 bg-[#0D0E12] px-3.5 py-3">
                      <div className="text-[10px] text-white/60 font-bold uppercase tracking-widest mb-1">Routed by TRECC</div>
                      {ROUTES.map((r) => (
                        <div key={r.action} className="grid grid-cols-[1fr_auto_auto] gap-3 py-1.5 border-t border-white/5 first-of-type:border-t-0 font-mono text-[11px]">
                          <span>{r.action}</span><span className="text-white/70">→ {r.market}</span><span style={{ color: GREEN }}>● {r.result}</span>
                        </div>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Progress through the five beats */}
      <div className="relative z-20 mt-4 flex gap-2">
        {BEATS.map((b, i) => <span key={b.kicker} className={`h-[3px] w-7 rounded-full transition-colors duration-500 ${i < beat ? "bg-[#e6e8eb]" : "bg-white/20"}`} />)}
      </div>
    </div>
  );
}
