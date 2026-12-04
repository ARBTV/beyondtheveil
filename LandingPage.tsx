import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { Loader2, Shield } from 'lucide-react'

/* Pine tree silhouettes */
function TreeLine({ className = '', opacity = 1 }: { className?: string; opacity?: number }) {
  return (
    <svg className={className} viewBox="0 0 1200 160" preserveAspectRatio="none" style={{ opacity }} aria-hidden>
      <path fill="currentColor" d="M0,160 V95 L40,70 L55,85 L80,45 L100,80 L120,55 L140,95 L170,60 L190,95 L210,40 L235,90 L260,65 L285,100 L310,55 L335,95 L360,50 L385,92 L415,62 L440,100 L470,58 L495,95 L520,42 L545,90 L575,66 L600,100 L625,55 L650,95 L680,48 L705,92 L730,64 L760,100 L785,58 L810,95 L835,45 L860,90 L890,66 L915,100 L940,55 L965,95 L995,50 L1020,92 L1045,62 L1075,100 L1100,58 L1125,95 L1150,52 L1175,90 L1200,70 V160 Z" />
    </svg>
  )
}

/* Haunted mansion */
function Mansion({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 260 220" preserveAspectRatio="xMidYMax meet" aria-hidden>
      <g fill="#0b110c">
        <rect x="70" y="110" width="120" height="110" />
        <rect x="30" y="140" width="55" height="80" />
        <rect x="178" y="130" width="55" height="90" />
        <rect x="112" y="60" width="40" height="160" />
        <path d="M60 112 L130 70 L200 112 Z" />
        <path d="M20 142 L57 112 L95 142 Z" />
        <path d="M172 132 L205 104 L240 132 Z" />
        <path d="M108 62 L132 18 L156 62 Z" />
        <rect x="80" y="86" width="10" height="26" />
        <rect x="170" y="100" width="9" height="30" />
      </g>
      <g fill="#cbb876" opacity="0.6">
        <rect x="122" y="92" width="8" height="12" rx="1" />
        <rect x="134" y="92" width="8" height="12" rx="1" />
        <rect x="92" y="140" width="10" height="16" rx="1" opacity="0.4" />
        <rect x="158" y="150" width="10" height="16" rx="1" opacity="0.4" />
      </g>
    </svg>
  )
}

/* Dead tree with hanging bottles */
function DeadTree({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 260" preserveAspectRatio="xMidYMax meet" aria-hidden>
      <g stroke="#0a0f0a" strokeLinecap="round" fill="none">
        <path d="M150 260 C146 200 140 150 132 110 C128 90 120 70 108 54" strokeWidth="12" />
        <path d="M132 110 C110 102 92 96 72 86" strokeWidth="6" />
        <path d="M128 92 C150 80 168 72 186 58" strokeWidth="6" />
        <path d="M120 72 C104 60 92 52 80 36" strokeWidth="5" />
        <path d="M112 60 C130 50 146 44 160 30" strokeWidth="5" />
        <path d="M72 86 C64 80 58 74 54 66" strokeWidth="3" />
        <path d="M186 58 C192 52 195 46 196 40" strokeWidth="3" />
        <path d="M80 36 C74 30 70 24 68 18" strokeWidth="3" />
      </g>
      <g>
        <line x1="92" y1="94" x2="92" y2="118" stroke="#0a0f0a" strokeWidth="1.5" />
        <rect x="87" y="118" width="10" height="20" rx="3" fill="#121a12" stroke="#2b3a28" strokeWidth="1" />
        <line x1="150" y1="70" x2="150" y2="92" stroke="#0a0f0a" strokeWidth="1.5" />
        <rect x="145" y="92" width="10" height="22" rx="3" fill="#121a12" stroke="#2b3a28" strokeWidth="1" />
        <line x1="120" y1="78" x2="120" y2="96" stroke="#0a0f0a" strokeWidth="1.5" />
        <rect x="116" y="96" width="8" height="16" rx="3" fill="#141c12" stroke="#2b3a28" strokeWidth="1" />
      </g>
    </svg>
  )
}

export default function LandingPage() {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { joinGroup } = useAuth()
  const navigate = useNavigate()

  const handleChange = (val: string) => {
    setName(val.replace(/[^a-zA-Z]/g, '').toUpperCase())
    setError('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setLoading(true)
    setError('')
    const result = await joinGroup(name.trim())
    if (result.error) { setError(result.error); setLoading(false) }
    else navigate('/play')
  }

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center px-5 overflow-hidden">
      {/* Hidden Comms entry — top-right, subtle but findable */}
      <a href="/login" className="absolute top-4 right-4 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-navy-700/60 bg-navy-900/50 text-navy-400 hover:text-gold-300 hover:border-gold-500/30 transition-all text-xs font-serifAlt tracking-widest uppercase" aria-label="Staff">
        <Shield size={13} />
        Staff
      </a>

      {/* ---- SCENE ---- */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0a0f0b] via-[#1a2118]/80 to-[#aeb6ac]" />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#c3c9bd]/40" />

      {/* Moon */}
      <div className="absolute top-8 right-6 sm:right-20">
        <div className="relative">
          <div className="absolute -inset-12 rounded-full bg-moon/20 blur-3xl" />
          <div className="absolute -inset-5 rounded-full bg-moon/25 blur-xl" />
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-moon-light to-moon-glow shadow-[0_0_60px_rgba(232,216,154,0.5)]" />
        </div>
      </div>

      {/* Far trees */}
      <TreeLine className="absolute bottom-28 left-0 w-[200%] h-40 text-[#36433a] animate-fog-slow" opacity={0.5} />

      {/* Mansion left + Dead tree right */}
      <Mansion className="absolute bottom-10 left-0 sm:left-4 w-48 sm:w-64 h-auto drop-shadow-[0_0_30px_rgba(0,0,0,0.5)]" />
      <DeadTree className="absolute bottom-6 right-0 sm:right-2 w-36 sm:w-48 h-auto animate-sway origin-bottom" />

      {/* Fog */}
      <div className="absolute bottom-24 left-0 right-0 h-48 bg-gradient-to-t from-[#c3c9bd]/60 via-[#aeb6ac]/30 to-transparent blur-2xl" />
      <div className="absolute bottom-0 left-0 right-0 h-36 bg-gradient-to-t from-[#d2d6cb]/80 via-[#b9c0b4]/40 to-transparent blur-xl" />
      <div className="absolute bottom-0 left-0 right-0 h-20 bg-[#d2d6cb]/50 blur-md" />

      {/* Vignette */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(5,8,6,0.6)_100%)]" />

      {/* ---- CONTENT ---- */}
      <div className="relative z-10 flex flex-col items-center text-center w-full max-w-sm -mt-10">
        {/* Kicker */}
        <p className="text-moon-light/80 tracking-[0.4em] text-[10px] sm:text-xs font-serifAlt mb-1 uppercase">
          NYPSU Presents
        </p>
        <p className="text-mist-300/70 tracking-[0.5em] text-[10px] sm:text-xs font-serifAlt mb-4 uppercase">
          Amazing Race 2026
        </p>

        {/* Title */}
        <h1 className="font-creepy text-gold-300 text-glow-strong leading-[0.82] select-none mb-2">
          <span className="block text-5xl sm:text-6xl">Beyond</span>
          <span className="block text-3xl sm:text-4xl text-gold-400 my-1">The</span>
          <span className="block text-5xl sm:text-6xl">Veil</span>
        </h1>

        <div className="signal-line w-48 my-6" />

        {/* Login — just a simple input + button */}
        <form onSubmit={handleSubmit} className="w-full">
          <p className="text-navy-300 text-sm mb-3">Enter your group name</p>
          <input
            type="text"
            value={name}
            onChange={(e) => handleChange(e.target.value)}
            placeholder="e.g. WARDEN"
            autoComplete="off"
            autoFocus
            className="input-field text-center text-xl font-bold tracking-[0.2em] font-mono !bg-navy-950/70 !border-navy-600/60"
          />

          {error && <p className="mt-3 text-sm text-red-300">{error}</p>}

          <button type="submit" className="btn-primary w-full mt-4 text-lg">
            {loading ? <><Loader2 size={18} className="animate-spin" /> Entering…</> : 'Enter'}
          </button>
        </form>

      </div>
    </div>
  )
}
