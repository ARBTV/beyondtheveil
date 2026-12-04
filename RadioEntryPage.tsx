import { useState, useRef, useCallback } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { crackRadioCode } from '@/lib/supabase-game'
import { Radio } from 'lucide-react'
import RuneAlphabetPanel from '@/components/game/RuneAlphabetPanel'

const CODE_LENGTH = 5
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

// Convert letter to index (A=0 … Z=25), '' = -1
const letterIndex = (ch: string) => ch ? ALPHABET.indexOf(ch) : -1

// ─── Web Audio helpers ───────────────────────────────────────────────────────
// ONE shared AudioContext, reused for every sound. Creating a new context per
// click is unreliable: browsers start it 'suspended' until a user gesture, and
// a brand-new per-click context often never resumes, so you hear nothing.
// We keep a single context and resume() it on each interaction.
let sharedCtx: AudioContext | null = null

function getAudioCtx(): AudioContext | null {
  try {
    if (!sharedCtx) {
      sharedCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    }
    // A user gesture (the knob drag) lets us resume a suspended context.
    if (sharedCtx.state === 'suspended') sharedCtx.resume().catch(() => {})
    return sharedCtx
  } catch { return null }
}

// Short mechanical click when rotating a knob
function playKnobClick() {
  const ctx = getAudioCtx()
  if (!ctx) return
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.008))
  }
  const src = ctx.createBufferSource()
  src.buffer = buf
  const gain = ctx.createGain()
  gain.gain.value = 0.25
  src.connect(gain); gain.connect(ctx.destination)
  src.start()
  // Do NOT close the shared context here — it must stay alive for later sounds.
}

// Radio static burst (plays during unlocking phase)
function playStaticBurst(durationSec: number, onEnd?: () => void) {
  const ctx = getAudioCtx()
  if (!ctx) { onEnd?.(); return }

  const bufSize = ctx.sampleRate * durationSec
  const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1

  const src = ctx.createBufferSource()
  src.buffer = buf

  // Band-pass to make it sound like radio static
  const bpf = ctx.createBiquadFilter()
  bpf.type = 'bandpass'
  bpf.frequency.value = 1200
  bpf.Q.value = 0.6

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, ctx.currentTime)
  gain.gain.linearRampToValueAtTime(0.35, ctx.currentTime + 0.1)
  gain.gain.linearRampToValueAtTime(0.35, ctx.currentTime + durationSec - 0.15)
  gain.gain.linearRampToValueAtTime(0, ctx.currentTime + durationSec)

  src.connect(bpf); bpf.connect(gain); gain.connect(ctx.destination)
  src.start()
  src.onended = () => { onEnd?.() }
}

// Signal-lock success: rising tones + a final triumphant chord
function playSignalLocked() {
  const ctx = getAudioCtx()
  if (!ctx) return

  const master = ctx.createGain()
  master.gain.value = 0.4
  master.connect(ctx.destination)

  const beeps = [440, 550, 660, 880]
  beeps.forEach((freq, i) => {
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    env.gain.setValueAtTime(0, ctx.currentTime + i * 0.12)
    env.gain.linearRampToValueAtTime(0.6, ctx.currentTime + i * 0.12 + 0.04)
    env.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.12 + 0.3)
    osc.connect(env); env.connect(master)
    osc.start(ctx.currentTime + i * 0.12)
    osc.stop(ctx.currentTime + i * 0.12 + 0.35)
  })

  // Final sustained chord at the end
  const chordFreqs = [523.25, 659.25, 783.99] // C5 E5 G5
  chordFreqs.forEach(freq => {
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.value = freq
    env.gain.setValueAtTime(0, ctx.currentTime + 0.55)
    env.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 0.65)
    env.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.8)
    osc.connect(env); env.connect(master)
    osc.start(ctx.currentTime + 0.55)
    osc.stop(ctx.currentTime + 1.9)
  })
}

// Wrong-code buzz
function playWrongBuzz() {
  const ctx = getAudioCtx()
  if (!ctx) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'sawtooth'
  osc.frequency.setValueAtTime(180, ctx.currentTime)
  osc.frequency.linearRampToValueAtTime(80, ctx.currentTime + 0.25)
  gain.gain.setValueAtTime(0.3, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3)
  osc.connect(gain); gain.connect(ctx.destination)
  osc.start(); osc.stop(ctx.currentTime + 0.35)
}

export default function RadioEntryPage() {
  const [letters, setLetters] = useState<string[]>(Array(CODE_LENGTH).fill(''))
  const [selectedBox, setSelectedBox] = useState(0)   // which box the right knob edits
  const [error, setError] = useState('')
  const [phase, setPhase] = useState<'idle' | 'wrong' | 'unlocking' | 'locked'>('idle')
  const { group, logout, refreshGroup } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    window.location.href = '/'
  }

  const filled = letters.filter(l => l).length

  // Left knob: select which box (0-4)
  const handleLeftKnob = useCallback((delta: number) => {
    if (phase === 'unlocking' || phase === 'locked') return
    playKnobClick()
    setSelectedBox(prev => Math.min(CODE_LENGTH - 1, Math.max(0, prev + delta)))
  }, [phase])

  // Right knob: cycle letter in selected box
  const handleRightKnob = useCallback((delta: number) => {
    if (phase === 'unlocking' || phase === 'locked') return
    playKnobClick()
    setLetters(prev => {
      const next = [...prev]
      const cur = letterIndex(next[selectedBox] ?? '')  // -1 if empty
      let newIdx: number
      if (cur === -1) {
        newIdx = delta > 0 ? 0 : 25
      } else {
        newIdx = (cur + delta + 26) % 26
      }
      next[selectedBox] = ALPHABET[newIdx] ?? 'A'
      return next
    })
    setError('')
  }, [selectedBox, phase])

  const handleSubmit = async () => {
    const code = letters.join('')
    if (code.length < CODE_LENGTH) { setError('Turn the knobs to fill all 5 letters.'); return }

    const groupCode = (group?.radio_code ?? '').toUpperCase()
    if (code !== groupCode) {
      playWrongBuzz()
      setPhase('wrong')
      setError('')
      setTimeout(() => {
        setPhase('idle')
        setLetters(Array(CODE_LENGTH).fill(''))
        setSelectedBox(0)
        setError('Wrong code. Try again.')
      }, 700)
      return
    }

    // Correct — persist the cracked state server-side, play a short unlock
    // animation, then show a minimal "SIGNAL LOCKED" splash (just the words,
    // popped in the middle) for a few seconds before moving to the tuner.
    setPhase('unlocking')
    playStaticBurst(0.8)
    await crackRadioCode(code, group?.id ?? '')
    // Pull the fresh group row (now radio_cracked = true) so the frequency
    // page's guard doesn't bounce us back here on stale data.
    await refreshGroup()
    setTimeout(() => {
      setPhase('locked')
      playSignalLocked()
      setTimeout(() => navigate('/play/frequency'), 2800)
    }, 800)
  }

  const isWrong = phase === 'wrong'
  const isUnlocking = phase === 'unlocking'
  const isLocked = phase === 'locked'
  const isActive = isUnlocking || isLocked

  // Returning groups (logged out and back in) skip the radio code they already
  // cracked, but go to wherever they left off:
  //  • finished everything (frequency tuned) → leaderboard
  //  • cracked code but NOT yet tuned the frequency → the frequency tuner
  // While the unlock/locked animation is playing we stay put (handleSubmit
  // drives the navigation). Only redirect when arriving fresh (idle).
  if (group?.radio_cracked && phase === 'idle') {
    return <Navigate to={group.puzzle_solved ? '/play/cracked' : '/play/frequency'} replace />
  }

  // Left-knob rotation: maps selectedBox 0-4 to -60°..+60°
  const leftKnobAngle = -60 + (selectedBox / (CODE_LENGTH - 1)) * 120

  // Right-knob rotation: maps letter index 0-25 to -150°..+150°
  const curLetterIdx = letterIndex(letters[selectedBox] ?? '')
  // Letters are spread evenly around the FULL circle (360/26 apart) so there's
  // no gap between A and Z — the dial wraps continuously (…Z→A→B…).
  const rightKnobAngle = (Math.max(0, curLetterIdx) / 26) * 360

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center px-4 overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0a0f0b] via-navy-950 to-[#070a08]" />
      <div className={`absolute top-1/3 left-1/2 -translate-x-1/2 w-[32rem] h-[32rem] rounded-full blur-[120px] transition-all duration-1000 ${
        isLocked ? 'bg-green-500/25 scale-125' : isUnlocking ? 'bg-green-500/15' : 'bg-gold-500/8'
      }`} />

      {/* Log out — top right, so the next group can log in */}
      {!isActive && (
        <button
          onClick={handleLogout}
          className="absolute top-4 right-4 z-40 flex items-center gap-1.5 px-3 py-2 rounded-full border border-navy-700/60 bg-navy-900/60 text-navy-400 hover:text-red-300 hover:border-red-400/50 transition-all text-xs font-serifAlt tracking-wider uppercase"
          title="Log out"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          Log out
        </button>
      )}

      {/* Rune alphabet — minimisable overlay (shows first, reopen via button) */}
      {!isLocked && <RuneAlphabetPanel teamName={group?.team_name} />}

      {/* Minimal SIGNAL LOCKED splash — just the words, popped in the middle.
          Holds a few seconds, then handleSubmit navigates to the tuner. */}
      {isLocked && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center pointer-events-none">
          <div style={{ animation: 'signalPop 0.45s cubic-bezier(0.2,1.3,0.4,1) both' }}>
            <h1
              className="font-creepy text-green-300 leading-none select-none text-center"
              style={{
                fontSize: 'clamp(3.5rem,15vw,7rem)',
                textShadow: '0 0 20px rgba(74,222,128,0.8), 0 0 60px rgba(74,222,128,0.4), 0 0 120px rgba(74,222,128,0.2)',
              }}
            >
              CODE
            </h1>
            <h1
              className="font-creepy text-green-200 leading-none select-none text-center"
              style={{
                fontSize: 'clamp(3rem,12vw,5.5rem)',
                textShadow: '0 0 20px rgba(74,222,128,0.6), 0 0 60px rgba(74,222,128,0.3)',
              }}
            >
              DECIPHERED
            </h1>
          </div>
        </div>
      )}

      <div className={`relative z-10 w-full max-w-sm flex flex-col items-center transition-all duration-700 ${isLocked ? 'opacity-30 scale-95' : 'opacity-100 scale-100'}`}>
        {/* Title */}
        <h1 className="font-creepy text-gold-300 text-glow-strong text-3xl mb-1 select-none">
          Beyond the Veil
        </h1>
        <p className="text-navy-400 text-xs tracking-[0.3em] uppercase font-serifAlt mb-2">
          {group?.team_name || 'Group'}
        </p>
        <p className="text-navy-300 text-sm mb-6">Tune your receiver to enter</p>

        {/* THE RADIO */}
        <div
          className={`w-full rounded-3xl p-5 border shadow-2xl transition-all duration-300 ${isWrong ? 'animate-[shake_0.5s_ease-in-out]' : ''}`}
          style={{
            borderColor: isLocked ? 'rgba(74,222,128,0.4)' : isWrong ? 'rgba(239,68,68,0.4)' : '#3a2e1c',
            background: 'linear-gradient(180deg, #2a2114, #17120b)',
            boxShadow: isLocked
              ? '0 0 60px rgba(74,222,128,0.3), 0 20px 60px rgba(0,0,0,0.6)'
              : isWrong
                ? '0 0 30px rgba(239,68,68,0.2), 0 20px 60px rgba(0,0,0,0.6)'
                : '0 20px 60px rgba(0,0,0,0.6), inset 0 1px 0 rgba(232,216,154,0.15)',
          }}
        >
          {/* Brand */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Radio size={16} className={`transition-colors ${isActive ? 'text-green-400' : 'text-moon'}`} />
              <span className="text-[10px] tracking-[0.3em] uppercase text-moon/70 font-serifAlt">Veil Receiver</span>
            </div>
            <div className={`w-2.5 h-2.5 rounded-full transition-all ${
              isLocked ? 'bg-green-400 shadow-[0_0_14px_rgba(74,222,128,1)] animate-pulse'
              : isUnlocking ? 'bg-green-400 shadow-[0_0_10px_rgba(74,222,128,0.8)] animate-pulse'
              : isWrong ? 'bg-red-400 shadow-[0_0_8px_rgba(239,68,68,0.8)]'
              : filled > 0 ? 'bg-gold-400 shadow-[0_0_8px_rgba(122,156,109,0.7)]'
              : 'bg-navy-700'
            }`} />
          </div>

          {/* Dial */}
          <div
            className="rounded-xl px-4 py-5 mb-5 relative overflow-hidden"
            style={{
              background: 'linear-gradient(180deg, #0c130d, #060a07)',
              boxShadow: isActive
                ? 'inset 0 2px 12px rgba(0,0,0,0.8), inset 0 0 0 1px rgba(74,222,128,0.3)'
                : 'inset 0 2px 12px rgba(0,0,0,0.8), inset 0 0 0 1px rgba(122,156,109,0.15)',
            }}
          >
            {/* Static flicker lines when unlocking */}
            {isUnlocking && (
              <div className="absolute inset-0 opacity-20 pointer-events-none" style={{
                backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(74,222,128,0.4) 2px, rgba(74,222,128,0.4) 3px)',
                animation: 'flicker 0.15s linear infinite',
              }} />
            )}

            {/* Tick marks */}
            <div className="h-4 mb-4 opacity-50" style={{
              backgroundImage: 'repeating-linear-gradient(90deg, rgba(203,184,118,0.5) 0 1px, transparent 1px 14px)',
              maskImage: 'linear-gradient(90deg, transparent, #000 15%, #000 85%, transparent)',
            }} />

            {/* 5 letter boxes — read-only display */}
            <div className="flex justify-center gap-3 mb-4">
              {letters.map((ch, i) => (
                <div
                  key={i}
                  onClick={() => { if (!isActive) setSelectedBox(i) }}
                  className={`w-11 h-14 flex items-center justify-center font-mono text-2xl font-bold rounded-lg border-2 transition-all cursor-pointer select-none ${
                    isLocked ? 'border-green-500/60 text-green-300'
                    : isWrong ? 'border-red-500/50 text-red-300'
                    : i === selectedBox && !isActive ? 'border-gold-400/90 text-gold-300 shadow-[0_0_12px_rgba(203,184,118,0.4)]'
                    : ch ? 'border-gold-500/40 text-gold-300'
                    : 'border-navy-700/60 text-navy-600'
                  }`}
                  style={{
                    textShadow: isLocked
                      ? '0 0 12px rgba(74,222,128,0.7)'
                      : isWrong
                        ? '0 0 8px rgba(239,68,68,0.5)'
                        : ch ? '0 0 10px rgba(122,156,109,0.5)' : 'none'
                  }}
                >
                  {ch || '-'}
                </div>
              ))}
            </div>

            {/* Needle */}
            <div className="relative h-5">
              <div
                className={`absolute top-0 w-0.5 h-5 rounded-full transition-all duration-500 ${
                  isLocked
                    ? 'bg-green-400 shadow-[0_0_12px_rgba(74,222,128,1)]'
                    : 'bg-red-500/80 shadow-[0_0_8px_rgba(239,68,68,0.8)]'
                } ${
                  isLocked ? '' : isUnlocking ? 'animate-[sweepFast_0.3s_ease-in-out_infinite]' : 'animate-[sweep_2.5s_ease-in-out_infinite]'
                }`}
                style={{ left: isLocked ? '50%' : isWrong ? '50%' : undefined }}
              />
              <div className="h-px absolute bottom-2 left-0 right-0" style={{
                backgroundImage: `repeating-linear-gradient(90deg, ${isLocked ? 'rgba(74,222,128,0.4)' : 'rgba(122,156,109,0.3)'} 0 1px, transparent 1px 10px)`,
              }} />
            </div>

            {/* Status */}
            <p className={`text-[10px] text-center mt-1 tracking-widest uppercase transition-all font-semibold ${
              isLocked ? 'text-green-400' : isUnlocking ? 'text-green-400 animate-pulse' : isWrong ? 'text-red-400' : 'text-navy-600'
            }`}>
              {isLocked ? '✦ CODE DECIPHERED ✦' : isUnlocking ? 'LOCKING IN...' : isWrong ? 'SIGNAL LOST' : 'Searching…'}
            </p>
          </div>

          {/* Knobs + speaker */}
          <div className="flex items-center justify-between">
            {/* Left knob: select box */}
            <div className="flex flex-col items-center gap-1">
              <Knob
                active={isActive}
                angle={leftKnobAngle}
                onDelta={handleLeftKnob}
                disabled={isActive}
              />
              <span className="text-[9px] text-moon/40 tracking-widest uppercase">Select</span>
            </div>

            {/* Speaker grille */}
            <div className="flex-1 mx-4 h-12 rounded-lg" style={{
              backgroundImage: 'repeating-linear-gradient(0deg, #0e0b06 0 2px, #241c10 2px 6px)',
              boxShadow: 'inset 0 0 8px rgba(0,0,0,0.6)',
            }} />

            {/* Right knob: change letter */}
            <div className="flex flex-col items-center gap-1">
              <Knob
                active={isActive}
                angle={rightKnobAngle}
                onDelta={handleRightKnob}
                disabled={isActive}
              />
              <span className="text-[9px] text-moon/40 tracking-widest uppercase">Letter</span>
            </div>
          </div>
        </div>

        {error && <p className="mt-4 text-sm text-red-300 text-center animate-pulse">{error}</p>}

        {/* Knob instructions */}
        {!isActive && (
          <p className="mt-3 text-[11px] text-navy-600 text-center">
            Drag <span className="text-moon/50">Select</span> knob to choose a box · Drag <span className="text-moon/50">Letter</span> knob to change the letter
          </p>
        )}

        <button
          onClick={handleSubmit}
          disabled={isActive}
          className="btn-primary w-full mt-5 text-lg disabled:opacity-50"
        >
          Tune In
        </button>
      </div>

      {/* Inject animations */}
      <style>{`
        @keyframes shake {
          0%,100%{transform:translateX(0)}
          15%{transform:translateX(-8px)}
          30%{transform:translateX(8px)}
          45%{transform:translateX(-6px)}
          60%{transform:translateX(6px)}
          75%{transform:translateX(-3px)}
          90%{transform:translateX(3px)}
        }
        @keyframes fadeInScale {
          0%{opacity:0;transform:scale(0.6)}
          60%{opacity:1;transform:scale(1.08)}
          100%{opacity:1;transform:scale(1)}
        }
        @keyframes sweepFast {
          0%{left:5%}
          25%{left:85%}
          50%{left:20%}
          75%{left:70%}
          100%{left:5%}
        }
        @keyframes signalPop {
          0%   { transform: scale(0.4); opacity: 0; filter: blur(8px); }
          60%  { transform: scale(1.08); opacity: 1; filter: blur(0); }
          100% { transform: scale(1); opacity: 1; filter: blur(0); }
        }
      `}</style>
    </div>
  )
}

// ─── Rotary Knob ────────────────────────────────────────────────────────────
interface KnobProps {
  active: boolean
  angle: number          // visual rotation in degrees
  onDelta: (delta: number) => void
  disabled: boolean
}

function Knob({ active, angle, onDelta, disabled }: KnobProps) {
  const dragging = useRef(false)
  const lastY = useRef(0)
  const accumulated = useRef(0)   // leftover drag pixels since the last emitted step

  // Each 24px of drag = 1 step (one letter). Bigger = fewer accidental jumps.
  const PX_PER_STEP = 24

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return
    e.preventDefault()
    dragging.current = true
    lastY.current = e.clientY
    accumulated.current = 0
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current || disabled) return
    // Drag down = forward (A→B→C), drag up = backward (…C→B→A). Accumulate
    // movement and emit exactly ONE step each time we cross the threshold —
    // no multi-letter jumps.
    accumulated.current += (e.clientY - lastY.current)
    lastY.current = e.clientY
    while (accumulated.current >= PX_PER_STEP) { onDelta(1); accumulated.current -= PX_PER_STEP }
    while (accumulated.current <= -PX_PER_STEP) { onDelta(-1); accumulated.current += PX_PER_STEP }
  }

  const handlePointerUp = () => {
    dragging.current = false
    accumulated.current = 0
  }

  return (
    <div
      className={`relative w-14 h-14 rounded-full shrink-0 transition-colors duration-500 touch-none ${disabled ? 'cursor-default' : 'cursor-ns-resize'}`}
      style={{
        background: active
          ? 'radial-gradient(circle at 35% 30%, #b8f0c8, #4a8a5a 60%, #2a4a30)'
          : 'radial-gradient(circle at 35% 30%, #e8d89a, #8a6f32 60%, #4a3a16)',
        boxShadow: active
          ? '0 4px 10px rgba(0,0,0,0.6), 0 0 20px rgba(74,222,128,0.3), inset 0 1px 2px rgba(255,255,255,0.3)'
          : '0 4px 10px rgba(0,0,0,0.6), inset 0 1px 2px rgba(255,255,255,0.3)',
        transform: `rotate(${angle}deg)`,
        userSelect: 'none',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {/* Indicator line */}
      <div className="absolute top-1.5 left-1/2 -translate-x-1/2 w-1 h-4 rounded-full bg-[#3a2e1c]" />
    </div>
  )
}
