import { useAuth } from '@/contexts/AuthContext'
import { useGame } from '@/contexts/GameContext'
import { useGroupProgress } from '@/hooks/useGroupProgress'
import { humanize } from '@/utils/formatting'
import { Link } from 'react-router-dom'

export default function ParticipantDashboard() {
  const { group, logout } = useAuth()
  const { gameState, settings, remainingSeconds } = useGame()
  const { group: liveGroup } = useGroupProgress(group?.id)

  const g = liveGroup || group
  if (!g) return null

  const checkpointsRequired = settings.checkpoints_required
  const checkpointPct = Math.min(100, Math.round((g.checkpoints_completed / checkpointsRequired) * 100))
  const isNight = gameState.cycle_status === 'night'

  const minutes = Math.floor(remainingSeconds / 60)
  const seconds = remainingSeconds % 60
  const timeStr = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`

  const stages = [
    { label: 'Find 7 checkpoints', done: g.checkpoints_completed >= checkpointsRequired },
    { label: 'Hidden location', done: g.hidden_location_verified },
    { label: 'Radio frequency', done: g.frequency_unlocked },
    { label: 'Final puzzle', done: g.puzzle_solved },
  ]

  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* Background — same dark forest as landing */}
      <div className="fixed inset-0 bg-gradient-to-b from-[#0a0f0b] via-navy-950 to-[#070a08] -z-10" />
      <div className="fixed top-1/4 left-1/2 -translate-x-1/2 w-[32rem] h-[32rem] bg-gold-500/6 rounded-full blur-[140px] -z-10" />

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-navy-800/60 bg-navy-950/80 backdrop-blur-xl">
        <div className="max-w-lg mx-auto px-5 py-3.5 flex items-center justify-between">
          <div>
            <h1 className="font-display text-lg font-bold text-gold-200">{g.team_name || 'Group ' + g.group_number}</h1>
            <p className="text-navy-400 text-xs">Group {g.group_number}</p>
          </div>
          <button onClick={logout} className="text-navy-500 text-sm hover:text-red-300 transition-colors">
            Exit
          </button>
        </div>
      </header>

      <main className="px-5 py-6 max-w-lg mx-auto space-y-5">
        {/* Night warning */}
        {isNight && (
          <div className="bg-indigo-900/30 border border-indigo-500/30 rounded-2xl px-4 py-3 flex items-center gap-3">
            <span className="text-lg">🌙</span>
            <div>
              <p className="text-indigo-200 text-sm font-medium">Night Cycle Active</p>
              <p className="text-indigo-400 text-xs">Comms are on the move. Stay alert!</p>
            </div>
          </div>
        )}

        {/* Timer + Cycle */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-navy-400 text-xs uppercase tracking-wider">Time Left</p>
            <p className="text-3xl font-mono font-bold tabular-nums text-mist-100 text-glow">{timeStr}</p>
          </div>
          <div className={`px-3 py-1.5 rounded-full text-xs font-medium ${
            isNight
              ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
              : 'bg-gold-500/15 text-gold-200 border border-gold-500/30'
          }`}>
            {isNight ? '🌙 Night' : '☀️ Day'}
          </div>
        </div>

        {/* Score */}
        <div className="card-gold">
          <div className="flex items-baseline justify-between mb-4">
            <div>
              <p className="text-navy-400 text-xs uppercase tracking-wider">Points</p>
              <p className="text-4xl font-black tabular-nums text-gold-300 text-glow">{g.points}</p>
            </div>
            <div className="text-right">
              <p className="text-navy-400 text-xs uppercase tracking-wider">Stage</p>
              <p className="text-sm font-medium text-mist-100">{humanize(g.current_stage)}</p>
            </div>
          </div>

          {/* Checkpoints progress */}
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-navy-300">Checkpoints</span>
              <span className="text-gold-300 font-mono">{g.checkpoints_completed}/{checkpointsRequired}</span>
            </div>
            <div className="w-full h-2.5 bg-navy-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-gold-600 to-gold-400 rounded-full transition-all duration-700 shadow-[0_0_10px_rgba(122,156,109,0.4)]"
                style={{ width: `${checkpointPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Stage progression */}
        <div className="card">
          <p className="text-navy-400 text-xs uppercase tracking-wider mb-4">Progress</p>
          <div className="space-y-3">
            {stages.map((stage, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                  stage.done
                    ? 'bg-gold-500 text-navy-950'
                    : 'bg-navy-800 text-navy-500 border border-navy-700'
                }`}>
                  {stage.done ? '✓' : i + 1}
                </div>
                <span className={`text-sm ${stage.done ? 'text-gold-200' : 'text-navy-400'}`}>
                  {stage.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Radio puzzle link */}
        {(g.frequency_unlocked || g.hidden_location_verified) && !g.puzzle_solved && (
          <Link to="/play/radio" className="btn-primary w-full text-lg text-center block">
            Open Radio Puzzle →
          </Link>
        )}

        {/* Hidden location link */}
        {g.checkpoints_completed >= checkpointsRequired && !g.hidden_location_verified && (
          <Link to="/play/hidden" className="btn-primary w-full text-lg text-center block">
            Find Hidden Location →
          </Link>
        )}

        {/* Completed */}
        {g.puzzle_solved && (
          <div className="card-gold text-center py-6">
            <p className="text-2xl font-bold text-gold-300 mb-1">🎉 Done!</p>
            <p className="text-navy-300 text-sm">Puzzle solved — Rank #{g.puzzle_rank || '—'}</p>
          </div>
        )}

        {/* Game state */}
        {gameState.phase === 'setup' && (
          <div className="text-center py-4">
            <p className="text-navy-400 text-sm">Game hasn't started yet. Wait for Comms to begin.</p>
          </div>
        )}
        {gameState.phase === 'ended' && (
          <div className="text-center py-4">
            <p className="text-gold-300 text-sm font-medium">Game Over</p>
            <p className="text-navy-400 text-xs mt-1">Final score: {g.points} points</p>
          </div>
        )}
      </main>
    </div>
  )
}
