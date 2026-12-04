import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { Radio } from 'lucide-react'
import { fetchMyFrequency, completeFrequency, type MyFrequency } from '@/lib/supabase-game'

// ────────────────────────────────────────────────────────────────────────────
// SCREEN 04 + 05 — INTERACTIVE RADIO (Among Us "Comms sabotage" style)
//
// Players decode the runes into a frequency number (off-screen / via the rune
// chart), then TUNE this radio dial to that number. Two waveform screens — a
// fixed TARGET wave and a LIVE wave — drift into alignment as the dial nears
// the assigned frequency. Landing on it locks the signal, completes the game,
// and awards +10 to the first 3 groups. Then → leaderboard.
// ────────────────────────────────────────────────────────────────────────────

const MIN_FREQ = 0
const MAX_FREQ = 120

// ─── Shared audio context (reused, resumed on gesture) ───────────────────────
let sharedCtx: AudioContext | null = null
function getAudioCtx(): AudioContext | null {
  try {
    if (!sharedCtx) {
      sharedCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    }
    if (sharedCtx.state === 'suspended') sharedCtx.resume().catch(() => {})
    return sharedCtx
  } catch { return null }
}

// Continuous static whose volume tracks how far off-signal you are.
function makeStaticLoop() {
  const ctx = getAudioCtx()
  if (!ctx) return null
  const bufferSize = Math.floor(ctx.sampleRate * 1.5)
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  src.buffer = buffer
  src.loop = true
  const bpf = ctx.createBiquadFilter()
  bpf.type = 'bandpass'; bpf.frequency.value = 1400; bpf.Q.value = 0.5
  const gain = ctx.createGain()
  gain.gain.value = 0
  src.connect(bpf); bpf.connect(gain); gain.connect(ctx.destination)
  src.start()
  return { ctx, src, gain }
}

function playLockSound() {
  const ctx = getAudioCtx()
  if (!ctx) return
  const now = ctx.currentTime
  const sweep = ctx.createOscillator()
  sweep.type = 'sine'
  sweep.frequency.setValueAtTime(320, now)
  sweep.frequency.linearRampToValueAtTime(880, now + 0.35)
  const sg = ctx.createGain()
  sg.gain.setValueAtTime(0.35, now)
  sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.4)
  sweep.connect(sg); sg.connect(ctx.destination)
  sweep.start(now); sweep.stop(now + 0.4)
  ;[659.25, 783.99, 1046.5].forEach((f, i) => {
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = 'triangle'; osc.frequency.value = f
    env.gain.setValueAtTime(0, now + 0.35 + i * 0.07)
    env.gain.linearRampToValueAtTime(0.4, now + 0.35 + i * 0.07 + 0.04)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.35 + i * 0.07 + 0.9)
    osc.connect(env); env.connect(ctx.destination)
    osc.start(now + 0.35 + i * 0.07); osc.stop(now + 0.35 + i * 0.07 + 1)
  })
}

// Rising white motes
const RISING = Array.from({ length: 28 }, (_, i) => ({
  left: `${(i * 97 + 13) % 100}%`,
  size: `${2 + ((i * 7) % 4)}px`,
  duration: `${5 + ((i * 13) % 7)}s`,
  delay: `${-((i * 31) % 10)}s`,
  drift: `${((i % 2 === 0 ? 1 : -1) * (6 + (i % 5) * 4))}px`,
  opacity: 0.2 + ((i * 11) % 50) / 100,
}))

function rankLabel(rank: number): string {
  if (rank === 1) return '🥇 1st place'
  if (rank === 2) return '🥈 2nd place'
  if (rank === 3) return '🥉 3rd place'
  const suffix = rank % 10 === 1 && rank !== 11 ? 'st'
    : rank % 10 === 2 && rank !== 12 ? 'nd'
    : rank % 10 === 3 && rank !== 13 ? 'rd' : 'th'
  return `${rank}${suffix} place`
}

// Build an SVG polyline path for a waveform.
// phase shifts the wave; jitter adds noise when off-signal (0 = clean sine).
// Deterministic pseudo-random in [0,1) from a number (so a given seed draws the
// same jagged shape every render — no flicker — while different seeds differ).
function rand(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

// A RANDOM, jagged waveform — no repeating pattern. Spikes have random heights
// AND random widths (tall/short, thin/fat). `seed` picks the shape, `scroll`
// slides it sideways (for animation), `energy` 0..1 scales how big the spikes
// get (low energy = flat-ish noise, high energy = big wild spikes).
function wavePath(width: number, height: number, seed: number, scroll: number, energy: number): string {
  const pts: string[] = []
  const mid = height / 2
  const maxAmp = height * 0.46
  let x = 0
  let i = 0
  pts.push(`${x.toFixed(1)},${mid.toFixed(1)}`)
  while (x < width) {
    // random segment width — mostly skinny (2-7px) with the odd wider gap,
    // so spikes read like a dense real audio waveform.
    const r0 = rand(seed + i * 1.37 + scroll)
    const seg = 2 + r0 * r0 * 9
    x = Math.min(width, x + seg)
    const dir = rand(seed + i * 2.11 + scroll) > 0.5 ? 1 : -1
    // height curve^2 => lots of small spikes, a few very tall ones (high/low mix)
    const r1 = rand(seed + i * 3.73 + scroll)
    const h = r1 * r1 * maxAmp * (0.3 + energy * 0.9)
    const y = mid - dir * h
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`)
    i++
  }
  // land back near the middle at the end
  pts.push(`${width.toFixed(1)},${mid.toFixed(1)}`)
  return `M ${pts.join(' L ')}`
}

export default function FrequencyPage() {
  const { group, refreshGroup, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    window.location.href = '/'
  }

  const [freq, setFreq] = useState<MyFrequency | null>(null)
  const [loadingFreq, setLoadingFreq] = useState(true)
  const [current, setCurrent] = useState(50)        // current dial position
  const [dragging, setDragging] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'locking' | 'done'>('idle')
  const [rank, setRank] = useState<number | null>(null)
  const [err, setErr] = useState('')
  const [animPhase, setAnimPhase] = useState(0)

  const sliderRef = useRef<HTMLDivElement>(null)
  const staticRef = useRef<ReturnType<typeof makeStaticLoop> | null>(null)
  const mounted = useRef(true)
  const groupId = group?.id ?? ''

  // The assigned frequency (used ONLY to drive how the wave BEHAVES — speed —
  // never shown, never used for colour or shape. The target number stays secret.)
  const target = freq ? Number(freq.frequency_value) : 50
  const distance = Math.abs(current - target)
  // "refine zone": within ±15 the wave calms; closeness = 1 on target, 0 at ±15+.
  const ZONE = 15
  const closeness = Math.max(0, 1 - distance / ZONE)
  const speedRef = useRef(1)
  // Two tiers (zone is ±15, centred on THIS group's own frequency, e.g.
  // ARCHIVIST = 74 → slows across 59–89). Slower overall now:
  //  • OUTSIDE ±15 → moderate baseline (0.25).
  //  • INSIDE ±15  → clear drop at the edge (~0.07) easing to 0.008 on target.
  speedRef.current = distance > ZONE
    ? 0.25
    : 0.008 + (1 - closeness) * 0.062

  // Load assigned frequency
  useEffect(() => {
    mounted.current = true
    if (!groupId) { setLoadingFreq(false); return }
    fetchMyFrequency(groupId).then(({ data }) => {
      if (!mounted.current) return
      setFreq(data)
      setLoadingFreq(false)
    })
    return () => {
      mounted.current = false
      // tear down static loop
      if (staticRef.current) {
        try { staticRef.current.src.stop() } catch { /* noop */ }
        staticRef.current = null
      }
    }
  }, [groupId])

  // Animate the live waveform. It advances by speedRef each frame: SLOW when the
  // dial is near the target (the wave "refines"/calms), FAST when far off (wild).
  // This is the only cue — behaviour, not colour or a visible match.
  useEffect(() => {
    let raf = 0
    const tick = () => {
      setAnimPhase(p => p + speedRef.current)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  // Static hiss: quieter/steadier as you home in, louder when far off.
  useEffect(() => {
    const s = staticRef.current
    if (!s) return
    const vol = phase === 'done' ? 0 : 0.08 + (1 - closeness) * 0.22
    s.gain.gain.setTargetAtTime(vol, s.ctx.currentTime, 0.08)
  }, [phase, closeness])

  const moveTo = useCallback((clientX: number) => {
    if (!sliderRef.current) return
    const rect = sliderRef.current.getBoundingClientRect()
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    const f = MIN_FREQ + pct * (MAX_FREQ - MIN_FREQ)
    setCurrent(Math.round(f))
  }, [])

  const onPointerDown = (e: React.PointerEvent) => {
    if (phase !== 'idle') return
    // Kick off the static loop on first gesture (browser autoplay policy)
    if (!staticRef.current) staticRef.current = makeStaticLoop()
    getAudioCtx()
    setDragging(true)
    moveTo(e.clientX)
    // Capture on the TRACK itself (sliderRef), not the tiny thumb, so the drag
    // keeps following the pointer across the whole width.
    sliderRef.current?.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: React.PointerEvent) => { if (dragging && phase === 'idle') moveTo(e.clientX) }
  const onPointerUp = (e: React.PointerEvent) => {
    setDragging(false)
    try { sliderRef.current?.releasePointerCapture(e.pointerId) } catch { /* noop */ }
  }
  // Keyboard fallback: arrow keys nudge the dial 1 FM at a time.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (phase !== 'idle') return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { setCurrent(c => Math.max(MIN_FREQ, c - 1)); e.preventDefault() }
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { setCurrent(c => Math.min(MAX_FREQ, c + 1)); e.preventDefault() }
  }

  const handleLock = async () => {
    if (phase !== 'idle' || !freq) return
    setErr('')
    setPhase('locking')
    playLockSound()
    // silence static
    if (staticRef.current) staticRef.current.gain.gain.setTargetAtTime(0, staticRef.current.ctx.currentTime, 0.05)

    const { correct, rank: r, error } = await completeFrequency({ groupId, tunedValue: current })

    if (error) {
      setPhase('idle')
      setErr('Could not reach the server. Try again.')
      return
    }
    if (!correct) {
      setPhase('idle')
      setErr('Not quite tuned in. Adjust the dial and try again.')
      return
    }
    setRank(r ?? null)
    setPhase('done')
    // Pull the fresh group row (now puzzle_solved = true) BEFORE navigating, so
    // the leaderboard's "are you finished?" guard doesn't bounce us back here.
    await refreshGroup()
    setTimeout(() => { if (mounted.current) navigate('/play/cracked') }, 4200)
  }

  // Gate the tuner: you must have cracked the radio code first, and if you've
  // already finished (tuned the frequency) you belong on the leaderboard.
  if (!group) return <Navigate to="/play" replace />
  if (!group.radio_cracked) return <Navigate to="/play" replace />
  if (group.puzzle_solved && phase !== 'done') return <Navigate to="/play/cracked" replace />

  const isDone = phase === 'done'
  const pct = ((current - MIN_FREQ) / (MAX_FREQ - MIN_FREQ)) * 100
  const freqDisplay = String(current).padStart(3, '0')

  // waveform geometry — dense random spikes (high/low, skinny/fat), like a real
  // audio waveform. The CARRIER is a fixed busy shape. The SIGNAL scrolls; its
  // spikes get calmer as you approach the target (energy 1 far → ~0.35 on it).
  const W = 150, H = 72
  const liveEnergy = isDone ? 0.3 : 0.35 + (1 - closeness) * 0.65
  // The random shape morphs in proportion to how fast the wave is scrolling, so
  // near the target (slow scroll) the spikes change slowly/calmly instead of
  // flickering. Rounding keeps the morph in gentle steps.
  const morph = Math.round(animPhase * 4) / 4
  const targetWave = wavePath(W, H, 17.4, 0, 0.9)
  const liveWave = wavePath(W, H, 51.2, morph, liveEnergy)

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center px-4 py-10 overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0a0f0b] via-[#070b08] to-[#040705]" />
      <div className={`absolute top-1/3 left-1/2 -translate-x-1/2 w-[32rem] h-[32rem] rounded-full blur-[120px] transition-all duration-1000 ${
        isDone ? 'bg-green-500/25 scale-125' : 'bg-green-500/8'
      }`} />

      {/* Rising white motes */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {RISING.map((p, i) => (
          <span key={i} className="absolute bottom-0 rounded-full bg-white" style={{
            left: p.left, width: p.size, height: p.size, opacity: p.opacity,
            boxShadow: '0 0 6px rgba(255,255,255,0.8), 0 0 12px rgba(74,222,128,0.4)',
            ['--drift' as string]: p.drift,
            animation: `riseUp ${p.duration} linear infinite`, animationDelay: p.delay,
          }} />
        ))}
      </div>

      {/* Scan lines */}
      <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{
        backgroundImage: 'repeating-linear-gradient(0deg,#fff 0px,#fff 1px,transparent 1px,transparent 4px)',
      }} />

      {/* Log out — top right */}
      {!isDone && (
        <button
          onClick={handleLogout}
          className="absolute top-4 right-4 z-30 flex items-center gap-1.5 px-3 py-2 rounded-full border border-green-500/30 bg-green-900/20 text-green-400/70 hover:text-red-300 hover:border-red-400/50 transition-all text-xs font-mono tracking-wider uppercase"
          title="Log out"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          Log out
        </button>
      )}

      {/* Done — big celebratory placement reveal. */}
      {isDone && (
        <div className="relative z-10 flex flex-col items-center justify-center text-center px-6">
          {/* SIGNAL FOUND */}
          <div style={{ animation: 'signalPop 0.45s cubic-bezier(0.2,1.3,0.4,1) both' }}>
            <h1 className="font-creepy text-green-300 leading-none select-none"
              style={{ fontSize: 'clamp(2.5rem,11vw,5rem)', textShadow: '0 0 20px rgba(74,222,128,0.8), 0 0 60px rgba(74,222,128,0.4)' }}>
              SIGNAL FOUND
            </h1>
          </div>

          {rank !== null && (
            <>
              {/* Big medal + place */}
              <div className="mt-6" style={{ animation: 'rankPop 0.6s cubic-bezier(0.2,1.4,0.4,1) 0.35s both' }}>
                <div className="text-7xl sm:text-8xl leading-none select-none" style={{ filter: 'drop-shadow(0 0 22px rgba(74,222,128,0.6))' }}>
                  {rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '📻'}
                </div>
                <p className="mt-3 font-creepy text-green-200 select-none"
                  style={{ fontSize: 'clamp(2rem,9vw,3.5rem)', textShadow: '0 0 20px rgba(74,222,128,0.7)' }}>
                  {rankLabel(rank).replace(/^[^ ]+ /, '')}
                </p>
                <p className="text-green-400/60 text-xs tracking-[0.4em] uppercase font-mono mt-1">
                  to complete the mission
                </p>
              </div>

              {/* +10 points call-out for the top 3 */}
              {rank <= 3 && (
                <div className="mt-6" style={{ animation: 'rankPop 0.5s cubic-bezier(0.2,1.5,0.4,1) 0.8s both' }}>
                  <span className="inline-block px-5 py-2 rounded-full border border-green-400/50 bg-green-900/30 font-mono text-lg font-bold text-green-200 tracking-widest"
                    style={{ boxShadow: '0 0 24px rgba(74,222,128,0.35)', textShadow: '0 0 12px rgba(74,222,128,0.7)' }}>
                    +10 POINTS
                  </span>
                </div>
              )}
            </>
          )}

          <p className="text-green-400/40 text-[11px] tracking-widest uppercase font-mono mt-8 animate-pulse">
            Opening leaderboard…
          </p>
        </div>
      )}

      <div className={`relative z-10 w-full max-w-md flex-col items-center transition-all duration-700 ${isDone ? 'hidden' : 'flex'}`}>
        <p className="text-green-400/50 text-[10px] tracking-[0.4em] uppercase font-mono mb-2">
          {group.team_name} · Receiver
        </p>
        <h1 className="font-creepy text-green-300 text-3xl sm:text-4xl mb-5 select-none text-center"
          style={{ textShadow: '0 0 18px rgba(74,222,128,0.6), 0 0 48px rgba(74,222,128,0.3)' }}>
          Radio Receiver
        </h1>

        {/* The receiver unit */}
        <div className="w-full max-w-sm rounded-3xl p-5 border shadow-2xl"
          style={{
            borderColor: isDone ? 'rgba(74,222,128,0.5)' : '#26352a',
            background: 'linear-gradient(180deg,#1a241d,#0a110c)',
            boxShadow: isDone ? '0 0 50px rgba(74,222,128,0.3), 0 16px 50px rgba(0,0,0,0.6)' : '0 16px 50px rgba(0,0,0,0.6), inset 0 1px 0 rgba(120,200,140,0.1)',
          }}>
          {/* header row */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Radio size={15} className={isDone ? 'text-green-400' : 'text-green-500/70'} />
              <span className="text-[10px] tracking-[0.3em] uppercase text-green-400/60 font-mono">Veil Receiver</span>
            </div>
            <div className={`w-2.5 h-2.5 rounded-full transition-all ${
              isDone ? 'bg-green-400 shadow-[0_0_14px_rgba(74,222,128,1)] animate-pulse'
              : 'bg-green-600/70 animate-pulse'
            }`} />
          </div>

          {/* Two waveform screens (Among Us comms style). They jitter the same
              way everywhere and give NO hint about the correct frequency. */}
          <div className="grid grid-cols-2 gap-3 mb-4">
            <WaveScreen label="Carrier" color="#eab308" path={targetWave} w={W} h={H} />
            <WaveScreen label="Signal" color="#4ade80" path={liveWave} w={W} h={H} />
          </div>

          {/* Frequency readout */}
          <div className="rounded-xl py-4 mb-3 text-center relative overflow-hidden"
            style={{ background: 'linear-gradient(180deg,#0c130d,#060a07)', boxShadow: 'inset 0 2px 12px rgba(0,0,0,0.8)' }}>
            {/* decorative bars — fixed, NOT a signal-strength meter */}
            <div className="flex items-end justify-center gap-1 mb-2 h-6">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="w-1.5 rounded-full bg-green-700/60"
                  style={{ height: `${6 + ((i * 7) % 14)}px` }} />
              ))}
            </div>
            <span className="font-mono text-4xl font-bold tracking-widest text-green-200"
              style={{ textShadow: '0 0 16px rgba(74,222,128,0.5)' }}>
              {loadingFreq ? '···' : freqDisplay}
            </span>
            <span className="text-sm text-green-600 ml-2">FM</span>
            <p className="text-[10px] mt-1 tracking-widest uppercase font-mono text-green-700">
              {isDone ? 'Locked' : 'Tune to your frequency'}
            </p>
          </div>

          {/* Tuning slider */}
          <div className="px-1">
            <div className="flex justify-between text-[10px] text-green-700 mb-1 font-mono">
              <span>{String(MIN_FREQ).padStart(3, '0')}</span>
              <span>{MAX_FREQ}</span>
            </div>
            <div ref={sliderRef}
              role="slider"
              tabIndex={phase === 'idle' ? 0 : -1}
              aria-valuemin={MIN_FREQ} aria-valuemax={MAX_FREQ} aria-valuenow={current}
              className={`relative h-10 touch-none select-none outline-none ${phase === 'idle' ? 'cursor-pointer' : 'cursor-default'}`}
              onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
              onKeyDown={onKeyDown}>
              {/* track */}
              <div className="absolute top-1/2 left-0 right-0 h-1 bg-green-950 rounded-full -translate-y-1/2" />
              {/* thumb — one neutral colour, no hint about correctness */}
              <div className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-6 rounded-full border-2 bg-green-600 border-green-300 shadow-[0_0_10px_rgba(74,222,128,0.5)] transition-transform ${dragging ? 'scale-125' : ''}`}
                style={{ left: `${pct}%` }} />
            </div>
          </div>
        </div>

        {err && <p className="mt-4 text-sm text-red-300 text-center animate-pulse">{err}</p>}

        {/* Lock action */}
        <button onClick={handleLock} disabled={phase !== 'idle' || loadingFreq || !freq}
          className="btn-primary w-full max-w-sm mt-5 text-lg disabled:opacity-50">
          {phase === 'locking' ? 'Locking…' : 'Lock Signal'}
        </button>

        {!freq && !loadingFreq && (
          <p className="mt-4 text-sm text-red-300/80 text-center">No frequency assigned to your group yet. Tell Comms.</p>
        )}
      </div>

      <style>{`
        @keyframes riseUp {
          0%   { transform: translateY(0) translateX(0); opacity: 0; }
          10%  { opacity: 1; }
          90%  { opacity: 1; }
          100% { transform: translateY(-100vh) translateX(var(--drift,0)); opacity: 0; }
        }
        @keyframes signalPop {
          0%   { transform: scale(0.4); opacity: 0; filter: blur(8px); }
          60%  { transform: scale(1.08); opacity: 1; filter: blur(0); }
          100% { transform: scale(1); opacity: 1; filter: blur(0); }
        }
        @keyframes rankPop {
          0%   { transform: scale(0.3) translateY(14px); opacity: 0; }
          70%  { transform: scale(1.12) translateY(0); opacity: 1; }
          100% { transform: scale(1) translateY(0); opacity: 1; }
        }
      `}</style>
    </div>
  )
}

// ─── A single CRT-style waveform screen ──────────────────────────────────────
function WaveScreen({ label, color, path, w, h, glow }: {
  label: string; color: string; path: string; w: number; h: number; glow?: boolean
}) {
  return (
    <div className="rounded-lg p-1.5 relative overflow-hidden"
      style={{ background: 'linear-gradient(180deg,#2a2410,#161206)', boxShadow: 'inset 0 2px 10px rgba(0,0,0,0.7)' }}>
      {/* amber CRT tint */}
      <div className="absolute inset-0 pointer-events-none" style={{
        background: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.25) 0 1px, transparent 1px 3px)',
      }} />
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-16 relative z-10" preserveAspectRatio="none">
        <path d={path} fill="none" stroke={color} strokeWidth={2}
          style={{ filter: glow ? `drop-shadow(0 0 4px ${color})` : 'none' }} />
      </svg>
      <span className="absolute bottom-0.5 right-1 z-10 text-[8px] tracking-widest uppercase font-mono" style={{ color }}>{label}</span>
    </div>
  )
}
