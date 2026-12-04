import { useState, useEffect } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase, isConfigured } from '@/lib/supabase'
import { useRealtime } from '@/hooks/useRealtime'
import { Moon, LogOut, Loader2, CheckCircle2, Clock, RefreshCw, RotateCcw } from 'lucide-react'
import type { Group } from '@/types'

// Format "x min ago" style timestamp
function timeAgo(iso: string | null): string {
  if (!iso) return ''
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  return `${hrs}h ${mins % 60}m ago`
}

export default function CommsDashboard() {
  const { logout } = useAuth()
  const [groups, setGroups] = useState<Group[]>([])
  const [loading, setLoading] = useState(true)
  const [resetting, setResetting] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [resetError, setResetError] = useState('')

  const fetchAll = async () => {
    if (!isConfigured) { setLoading(false); return }
    const { data } = await supabase.from('groups').select('*').order('group_number')
    if (data) setGroups(data)
    setLoading(false)
  }

  useEffect(() => { fetchAll() }, [])
  useRealtime({ table: 'groups', onPayload: () => fetchAll() })

  // Restart the whole game: un-crack every radio code and wipe all progress.
  // Keeps team names, access codes, radio codes and assigned frequencies.
  const handleReset = async () => {
    if (!isConfigured) { setConfirmReset(false); return }
    setResetting(true)
    setResetError('')
    // The Comms user isn't a Supabase Auth user, so direct table writes are
    // blocked by RLS. reset_game() is a SECURITY DEFINER function that does the
    // reset server-side (see migration 008_reset_game.sql).
    const { error } = await supabase.rpc('reset_game')
    if (error) {
      setResetError(error.message)
      setResetting(false)
      return
    }
    await fetchAll()
    setResetting(false)
    setConfirmReset(false)
  }

  const crackedCount = groups.filter(g => g.radio_cracked).length
  const finishedCount = groups.filter(g => g.puzzle_solved).length

  return (
    <div className="min-h-screen" style={{ background: 'linear-gradient(180deg, #0a0f0b, #070a08)' }}>
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-navy-800/70 bg-navy-950/85 backdrop-blur-xl">
        <div className="flex items-center justify-between px-5 py-4 max-w-3xl mx-auto">
          <div className="flex items-center gap-3">
            <div className="relative grid place-items-center w-11 h-11 rounded-xl border border-gold-500/40"
              style={{ background: 'linear-gradient(180deg, #2b3a28, #141c12)' }}>
              <Moon size={22} className="text-moon" />
            </div>
            <div>
              <h1 className="font-display text-base font-bold text-gold-200 leading-tight">Comms Panel</h1>
              <p className="text-[11px] text-navy-400 tracking-wide">Radio Code Progress</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={fetchAll} className="p-2 rounded-lg border border-navy-700/60 text-navy-400 hover:text-gold-300 hover:border-gold-500/40 transition-all" title="Refresh">
              <RefreshCw size={16} />
            </button>
            <button onClick={() => setConfirmReset(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-500/40 text-red-300 hover:text-red-200 hover:border-red-400/70 hover:bg-red-900/20 transition-all text-sm" title="Restart the whole game">
              <RotateCcw size={16} />
              Restart Game
            </button>
            <button onClick={logout} className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-navy-700/60 text-navy-400 hover:text-red-300 hover:border-red-400/50 transition-all text-sm">
              <LogOut size={16} />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="px-5 py-6 max-w-3xl mx-auto">
        {/* Summary */}
        <div className="grid grid-cols-2 gap-4 mb-5">
          <div className="card-gold">
            <p className="text-navy-400 text-xs uppercase tracking-wider">Code Cracked</p>
            <p className="text-3xl font-black tabular-nums text-gold-300">
              {crackedCount}<span className="text-navy-500 text-xl"> / {groups.length}</span>
            </p>
            <p className="text-navy-500 text-[11px] mt-1">Entered the 5-letter radio code</p>
          </div>
          <div className="card-gold">
            <p className="text-navy-400 text-xs uppercase tracking-wider">Mission Complete</p>
            <p className="text-3xl font-black tabular-nums text-emerald-300">
              {finishedCount}<span className="text-navy-500 text-xl"> / {groups.length}</span>
            </p>
            <p className="text-navy-500 text-[11px] mt-1">Tuned the frequency &amp; finished</p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 size={24} className="animate-spin text-gold-400" />
          </div>
        ) : groups.length === 0 ? (
          <p className="text-center text-navy-500 py-16">No groups found.</p>
        ) : (
          <div className="space-y-2.5">
            {groups.map((g) => (
              <div
                key={g.id}
                className={`rounded-xl border px-4 py-3.5 flex items-center gap-4 transition-all ${
                  g.puzzle_solved
                    ? 'border-emerald-400/70 bg-emerald-900/25'
                    : g.radio_cracked
                      ? 'border-emerald-500/40 bg-emerald-900/15'
                      : 'border-navy-700/50 bg-navy-900/40'
                }`}
              >
                {/* Number */}
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-mono font-bold shrink-0 ${
                  g.radio_cracked
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-navy-800 text-navy-400 border border-navy-700'
                }`}>
                  {g.group_number}
                </div>

                {/* Name + radio code */}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-white truncate">{g.team_name}</p>
                  <p className="text-xs text-navy-500 mt-0.5">
                    Radio code: <span className="font-mono text-gold-400/80 tracking-widest">{g.radio_code}</span>
                    {g.radio_cracked && g.radio_cracked_at && (
                      <span className="text-emerald-400/60"> · cracked {timeAgo(g.radio_cracked_at)}</span>
                    )}
                    {g.puzzle_solved && g.puzzle_solved_at && (
                      <span className="text-emerald-300/70"> · finished {timeAgo(g.puzzle_solved_at)}</span>
                    )}
                  </p>
                </div>

                {/* Two-step status: radio code, then frequency/mission */}
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  {g.radio_cracked ? (
                    <div className="flex items-center gap-1.5 text-emerald-300">
                      <CheckCircle2 size={16} />
                      <span className="text-xs font-semibold">Code</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-navy-500">
                      <Clock size={16} />
                      <span className="text-xs">Code</span>
                    </div>
                  )}
                  {g.puzzle_solved ? (
                    <div className="flex items-center gap-1.5 text-emerald-300">
                      <CheckCircle2 size={16} />
                      <span className="text-xs font-semibold">Frequency</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-navy-600">
                      <Clock size={16} />
                      <span className="text-xs">Frequency</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Restart confirmation */}
      {confirmReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
          <div className="w-full max-w-sm rounded-2xl border border-red-500/40 p-6 text-center"
            style={{ background: 'linear-gradient(180deg, #1a120f, #0d0a08)' }}>
            <div className="mx-auto mb-4 grid place-items-center w-12 h-12 rounded-full border border-red-500/40 bg-red-900/20">
              <RotateCcw size={22} className="text-red-300" />
            </div>
            <h2 className="text-lg font-bold text-red-200 mb-2">Restart the whole game?</h2>
            <p className="text-sm text-navy-400 mb-5">
              This un-cracks every radio code and clears all progress and scores.
              Team names, codes and frequencies stay the same. This cannot be undone.
            </p>
            {resetError && (
              <p className="text-xs text-red-400 mb-3 break-words">{resetError}</p>
            )}
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmReset(false)}
                disabled={resetting}
                className="flex-1 py-2.5 rounded-lg border border-navy-700 text-navy-300 hover:bg-navy-800/50 transition-all text-sm disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleReset}
                disabled={resetting}
                className="flex-1 py-2.5 rounded-lg border border-red-500/50 bg-red-900/30 text-red-200 hover:bg-red-900/50 transition-all text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {resetting ? <><Loader2 size={16} className="animate-spin" /> Resetting…</> : 'Yes, restart'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
