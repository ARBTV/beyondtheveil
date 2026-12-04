import { useState, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { ArrowLeft, Loader2, Radio, Power } from 'lucide-react'

const CODE_LENGTH = 5

export default function JoinPage() {
  const [letters, setLetters] = useState<string[]>(Array(CODE_LENGTH).fill(''))
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [acquired, setAcquired] = useState(false)
  const { joinGroup } = useAuth()
  const navigate = useNavigate()
  const refs = useRef<(HTMLInputElement | null)[]>([])

  const filled = letters.filter((l) => l).length

  const handleChange = (i: number, raw: string) => {
    const ch = raw.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(-1)
    const next = [...letters]
    next[i] = ch
    setLetters(next)
    setError('')
    setAcquired(false)
    if (ch && i < CODE_LENGTH - 1) refs.current[i + 1]?.focus()
  }

  const handleKeyDown = (i: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !letters[i] && i > 0) {
      e.preventDefault()
      const next = [...letters]
      next[i - 1] = ''
      setLetters(next)
      refs.current[i - 1]?.focus()
    }
    if (e.key === 'Enter') { e.preventDefault(); handleSubmit() }
  }

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault()
    const text = e.clipboardData.getData('text').replace(/[^a-zA-Z]/g, '').toUpperCase()
    const next = Array(CODE_LENGTH).fill('')
    for (let i = 0; i < CODE_LENGTH && i < text.length; i++) next[i] = text[i] ?? ''
    setLetters(next)
    setError('')
    setAcquired(false)
    const focusIdx = Math.min(text.length, CODE_LENGTH - 1)
    setTimeout(() => refs.current[focusIdx]?.focus(), 30)
  }

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const code = letters.join('')
    if (code.length < CODE_LENGTH) return
    setLoading(true)
    setError('')
    setAcquired(false)
    const result = await joinGroup(code)
    if (result.error) { setError(result.error); setLoading(false) }
    else { setAcquired(true); setTimeout(() => navigate('/play'), 800) }
  }

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center px-4 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-[#0a0f0b] via-navy-950 to-[#070a08]" />
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[28rem] h-[28rem] bg-gold-500/10 rounded-full blur-[120px]" />

      <div className="relative z-10 w-full max-w-sm">
        <Link to="/" className="inline-flex items-center gap-1 text-navy-400 hover:text-navy-200 transition-colors mb-6 text-sm">
          <ArrowLeft size={16} /> Back
        </Link>

        <div className="text-center mb-5">
          <h1 className="font-display text-xl font-bold text-gold-200">Tune In</h1>
          <p className="text-navy-400 text-sm mt-1">Enter your group's 5-letter code</p>
        </div>

        <form onSubmit={handleSubmit}>
          {/* ---------- THE RADIO ---------- */}
          <div
            className="rounded-3xl p-5 border shadow-2xl"
            style={{
              borderColor: '#3a2e1c',
              background: 'linear-gradient(180deg, #2a2114, #17120b)',
              boxShadow: '0 20px 60px rgba(0,0,0,0.6), inset 0 1px 0 rgba(232,216,154,0.15)',
            }}
          >
            {/* Brand plate */}
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Radio size={16} className="text-moon" />
                <span className="text-[10px] tracking-[0.3em] uppercase text-moon/70 font-serifAlt">
                  Veil Receiver
                </span>
              </div>
              <div className={`w-2.5 h-2.5 rounded-full transition-all ${
                acquired ? 'bg-green-400 shadow-[0_0_10px_rgba(74,222,128,0.9)] animate-pulse'
                : filled > 0 ? 'bg-gold-400 shadow-[0_0_8px_rgba(122,156,109,0.7)]'
                : 'bg-navy-700'
              }`} />
            </div>

            {/* Dial window */}
            <div
              className="rounded-xl px-4 py-5 mb-5"
              style={{
                background: 'linear-gradient(180deg, #0c130d, #060a07)',
                boxShadow: 'inset 0 2px 12px rgba(0,0,0,0.8), inset 0 0 0 1px rgba(122,156,109,0.15)',
              }}
            >
              {/* Tick marks */}
              <div
                className="h-4 mb-4 opacity-50"
                style={{
                  backgroundImage: 'repeating-linear-gradient(90deg, rgba(203,184,118,0.5) 0 1px, transparent 1px 14px)',
                  maskImage: 'linear-gradient(90deg, transparent, #000 15%, #000 85%, transparent)',
                }}
              />

              {/* 5 single-letter boxes */}
              <div className="flex justify-center gap-3 mb-4" onPaste={handlePaste}>
                {letters.map((ch, i) => (
                  <input
                    key={i}
                    ref={el => { refs.current[i] = el }}
                    type="text"
                    value={ch}
                    onChange={e => handleChange(i, e.target.value)}
                    onKeyDown={e => handleKeyDown(i, e)}
                    maxLength={1}
                    autoComplete="off"
                    autoFocus={i === 0}
                    className={`w-11 h-14 text-center font-mono text-2xl font-bold rounded-lg border-2 transition-all bg-transparent focus:outline-none ${
                      ch
                        ? 'border-gold-500/50 text-gold-300'
                        : 'border-navy-700/60 text-gold-300'
                    } focus:border-gold-400/80`}
                    style={{ textShadow: ch ? '0 0 10px rgba(122,156,109,0.5)' : 'none' }}
                  />
                ))}
              </div>

              {/* Red needle + frequency line */}
              <div className="relative h-5">
                <div
                  className={`absolute top-0 w-0.5 h-5 bg-red-500/80 rounded-full shadow-[0_0_8px_rgba(239,68,68,0.8)] ${acquired ? '' : 'animate-[sweep_2.5s_ease-in-out_infinite]'}`}
                  style={acquired ? { left: '50%', transition: 'left 0.5s' } : undefined}
                />
                <div
                  className="h-px absolute bottom-2 left-0 right-0"
                  style={{ backgroundImage: 'repeating-linear-gradient(90deg, rgba(122,156,109,0.3) 0 1px, transparent 1px 10px)' }}
                />
              </div>

              {/* Status */}
              <p className={`text-[10px] text-center mt-1 tracking-widest uppercase transition-all ${
                acquired ? 'text-green-400' : 'text-navy-600'
              }`}>
                {acquired ? 'Signal acquired' : 'Searching…'}
              </p>
            </div>

            {/* Knob — speaker — knob */}
            <div className="flex items-center justify-between">
              <Knob />
              <div
                className="flex-1 mx-4 h-12 rounded-lg"
                style={{
                  backgroundImage: 'repeating-linear-gradient(0deg, #0e0b06 0 2px, #241c10 2px 6px)',
                  boxShadow: 'inset 0 0 8px rgba(0,0,0,0.6)',
                }}
              />
              <Knob />
            </div>
          </div>

          {error && (
            <p className="mt-4 text-sm text-red-300 text-center">{error}</p>
          )}

          <button type="submit" className="btn-primary w-full mt-5 text-lg">
            {loading ? (
              <><Loader2 size={18} className="animate-spin" /> Tuning in…</>
            ) : (
              <><Power size={18} /> Tune In</>
            )}
          </button>
        </form>

        <p className="text-xs text-navy-500 text-center mt-5">
          Letters only. Any teammate can tune in on their own phone.
        </p>
      </div>
    </div>
  )
}

function Knob() {
  return (
    <div
      className="relative w-14 h-14 rounded-full shrink-0"
      style={{
        background: 'radial-gradient(circle at 35% 30%, #e8d89a, #8a6f32 60%, #4a3a16)',
        boxShadow: '0 4px 10px rgba(0,0,0,0.6), inset 0 1px 2px rgba(255,255,255,0.3)',
      }}
    >
      <div className="absolute top-1.5 left-1/2 -translate-x-1/2 w-1 h-4 rounded-full bg-[#3a2e1c]" />
    </div>
  )
}
