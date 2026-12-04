import { useState, useEffect, useRef } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { RadioBroadcast } from '@/lib/radio-broadcast'
import { Navigate } from 'react-router-dom'
import { fetchMissionLeaderboard, fetchMyFrequency, type MissionEntry } from '@/lib/supabase-game'

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatTime(seconds: number | null): string {
  if (seconds === null || seconds < 0) return '—'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`
}

function rankLabel(rank: number): string {
  if (rank === 1) return '🥇'
  if (rank === 2) return '🥈'
  if (rank === 3) return '🥉'
  return `#${rank}`
}

function Spark({ style }: { style: React.CSSProperties }) {
  return (
    <div
      className="w-1 h-1 rounded-full bg-green-400"
      style={{ ...style, boxShadow: '0 0 6px rgba(74,222,128,0.9)' }}
    />
  )
}

// ─── Page — leaderboard focused ──────────────────────────────────────────────

export default function CrackedPage() {
  const { group, logout } = useAuth()
  const [entries, setEntries] = useState<MissionEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [muted, setMuted] = useState(false)
  const [myFreq, setMyFreq] = useState<string | null>(null)
  const broadcastRef = useRef<RadioBroadcast | null>(null)

  const groupNumber = group?.group_number ?? 0

  // Fetch our own assigned frequency to show on our own row.
  useEffect(() => {
    if (!group?.id) return
    fetchMyFrequency(group.id).then(({ data }) => {
      if (data) setMyFreq(data.frequency_display)
    })
  }, [group?.id])

  useEffect(() => {
    // Live radio hum continues from the signal-locked moment
    const broadcast = new RadioBroadcast()
    broadcastRef.current = broadcast
    broadcast.start()

    // Load leaderboard + refresh every 10s so latecomers appear
    const load = () => fetchMissionLeaderboard().then(({ data }) => {
      setEntries(data)
      setLoading(false)
    })
    load()
    const id = setInterval(load, 10000)

    return () => {
      clearInterval(id)
      broadcast.stop()
      broadcastRef.current = null
    }
  }, [])

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    broadcastRef.current?.setMuted(next)
  }

  const handleLogout = async () => {
    broadcastRef.current?.stop()
    await logout()
    // Back to the landing page so the next group can log in
    window.location.href = '/'
  }

  // Each spark gets its own free-roaming path across the whole screen.
  // Pseudo-random but deterministic so it never jumps on re-render.
  const rand = (seed: number) => {
    const x = Math.sin(seed * 127.1 + 43.7) * 43758.5453
    return x - Math.floor(x) // 0..1
  }
  const sparks = Array.from({ length: 22 }, (_, i) => {
    // Four waypoints spread across a wide area (in vw/vh units)
    const wp = (n: number) => ({
      x: `${(rand(i * 4 + n) * 44 - 22).toFixed(1)}vw`,
      y: `${(rand(i * 4 + n + 100) * 44 - 22).toFixed(1)}vh`,
    })
    const p1 = wp(1), p2 = wp(2), p3 = wp(3)
    return {
      left: `${5 + rand(i) * 90}%`,
      top: `${5 + rand(i + 50) * 90}%`,
      twinkleDelay: `${(rand(i + 7) * 2).toFixed(2)}s`,
      twinkleDuration: `${(1.4 + rand(i + 11) * 2).toFixed(2)}s`,
      opacity: 0.3 + rand(i + 3) * 0.5,
      scale: 0.5 + rand(i + 5) * 1.3,
      roamDuration: `${(16 + rand(i + 13) * 16).toFixed(1)}s`,
      roamDelay: `-${(rand(i + 17) * 20).toFixed(1)}s`,
      vars: {
        '--x1': p1.x, '--y1': p1.y,
        '--x2': p2.x, '--y2': p2.y,
        '--x3': p3.x, '--y3': p3.y,
      } as React.CSSProperties,
    }
  })

  const myEntry = entries.find(e => e.group_number === groupNumber)
  const myRadioCode = group?.radio_code ?? ''

  // The leaderboard is only for groups that FINISHED (tuned the frequency).
  // Anyone not done is sent back to where they left off, so they can't skip
  // the frequency step by landing here.
  if (group && !group.puzzle_solved) {
    return <Navigate to={group.radio_cracked ? '/play/frequency' : '/play'} replace />
  }

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden px-6 py-10">
      {/* Background */}
      <div className="absolute inset-0 bg-[#040806]" />
      {/* Two large glows that slowly pan & breathe across the backdrop */}
      <div
        className="absolute inset-0 animate-aurora"
        style={{ background: 'radial-gradient(ellipse 60% 50% at 50% 45%, rgba(74,222,128,0.16) 0%, transparent 70%)' }}
      />
      <div
        className="absolute inset-0 animate-aurora"
        style={{
          background: 'radial-gradient(ellipse 50% 45% at 30% 70%, rgba(34,197,94,0.10) 0%, transparent 70%)',
          animationDelay: '-12s',
          animationDirection: 'reverse',
        }}
      />

      {/* Sparks — each roams freely across the screen while twinkling */}
      {sparks.map((s, i) => (
        <div
          key={i}
          className="absolute animate-roam"
          style={{
            ...s.vars,
            left: s.left, top: s.top,
            animationDuration: s.roamDuration,
            animationDelay: s.roamDelay,
          }}
        >
          <Spark style={{
            position: 'relative',
            opacity: s.opacity,
            transform: `scale(${s.scale})`,
            animation: `signal ${s.twinkleDuration} ease-in-out infinite`,
            animationDelay: s.twinkleDelay,
          }} />
        </div>
      ))}

      {/* Scan lines */}
      <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{
        backgroundImage: 'repeating-linear-gradient(0deg, #fff 0px, #fff 1px, transparent 1px, transparent 4px)',
      }} />

      {/* Log out — top right, so the next group can log in */}
      <button
        onClick={handleLogout}
        className="absolute top-4 right-16 z-20 flex items-center gap-1.5 px-3 py-2 rounded-full border border-green-500/30 bg-green-900/20 text-green-400/70 hover:text-red-300 hover:border-red-400/50 transition-all text-xs font-mono tracking-wider uppercase"
        title="Log out"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
        Log out
      </button>

      {/* Mute button */}
      <button
        onClick={toggleMute}
        className="absolute top-4 right-4 z-20 p-2 rounded-full border border-green-500/30 bg-green-900/20 text-green-400/70 hover:text-green-300 hover:border-green-400/50 transition-all"
        title={muted ? 'Unmute radio' : 'Mute radio'}
      >
        {muted ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <line x1="23" y1="9" x2="17" y2="15" /><line x1="17" y1="9" x2="23" y2="15" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
          </svg>
        )}
      </button>

      {/* Content — leaderboard */}
      <div className="relative z-10 w-full max-w-sm">
        {/* Modest header */}
        <div className="text-center mb-6">
          <p className="text-green-400/50 text-[10px] tracking-[0.4em] uppercase font-mono mb-2">
            {group?.team_name || 'Group'}
          </p>
          <h1
            className="font-creepy text-green-300 text-4xl sm:text-5xl select-none"
            style={{ textShadow: '0 0 20px rgba(74,222,128,0.6), 0 0 60px rgba(74,222,128,0.3)' }}
          >
            Leaderboard
          </h1>
          {myEntry && (
            <p className="text-green-400/70 text-sm mt-2 font-mono tracking-wide">
              You finished {rankLabel(myEntry.rank)} in {formatTime(myEntry.seconds_taken)}
            </p>
          )}
        </div>

        {/* Leaderboard list */}
        <p className="text-green-400/50 text-[10px] tracking-[0.4em] uppercase font-mono text-center mb-3">
          Mission Complete Order
        </p>

        {loading ? (
          <div className="flex justify-center gap-1">
            {[0, 1, 2].map(i => (
              <div key={i} className="w-1.5 h-1.5 rounded-full bg-green-500/40 animate-bounce"
                style={{ animationDelay: `${i * 0.15}s` }} />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <p className="text-center text-green-400/30 text-xs">No groups have finished yet</p>
        ) : (
          <div className="space-y-2">
            {entries.map((e) => {
              const isMe = e.group_number === groupNumber
              return (
                <div
                  key={e.rank}
                  className={`rounded-lg border transition-all ${
                    isMe
                      ? 'border-green-400/60 bg-green-900/30'
                      : 'border-green-900/40 bg-green-950/20'
                  }`}
                  style={isMe ? { boxShadow: '0 0 14px rgba(74,222,128,0.15)' } : {}}
                >
                  <div className="flex items-center gap-3 px-3.5 py-2.5">
                    <span className="text-lg w-7 text-center shrink-0 select-none">
                      {rankLabel(e.rank)}
                    </span>
                    <span className={`flex-1 font-mono text-sm font-semibold truncate ${
                      isMe ? 'text-green-300' : 'text-green-400/70'
                    }`}>
                      {e.team_name}
                      {isMe && <span className="ml-1 text-green-500/60 text-[10px] font-normal">(you)</span>}
                    </span>
                    <span className="font-mono text-xs text-green-500/60 shrink-0">
                      {formatTime(e.seconds_taken)}
                    </span>
                  </div>

                  {/* Your own code + frequency — shown ONLY on your row, visible only to you */}
                  {isMe && (myRadioCode || myFreq) && (
                    <div className="px-3.5 pb-2.5 -mt-0.5 space-y-2">
                      {myRadioCode && (
                        <div className="flex items-center gap-2 border-t border-green-500/20 pt-2">
                          <span className="text-[9px] text-green-400/40 tracking-[0.3em] uppercase shrink-0">
                            Your code
                          </span>
                          <div className="flex gap-1">
                            {myRadioCode.split('').map((ch, i) => (
                              <span
                                key={i}
                                className="w-5 h-6 flex items-center justify-center rounded border border-green-500/40 bg-green-900/30 font-mono text-xs font-bold text-green-300"
                                style={{ textShadow: '0 0 6px rgba(74,222,128,0.5)' }}
                              >
                                {ch}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {myFreq && (
                        <div className="flex items-center gap-2">
                          <span className="text-[9px] text-green-400/40 tracking-[0.3em] uppercase shrink-0">
                            Your freq
                          </span>
                          <span className="font-mono text-xs font-bold text-green-300 tracking-widest"
                            style={{ textShadow: '0 0 6px rgba(74,222,128,0.5)' }}>
                            {myFreq}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
