import { Link } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useGame } from '@/contexts/GameContext'
import { useGroupProgress } from '@/hooks/useGroupProgress'
import { humanize, formatTimestamp } from '@/utils/formatting'
import GameTimer from '@/components/common/GameTimer'
import CycleIndicator from '@/components/common/CycleIndicator'
import ProgressBar from '@/components/common/ProgressBar'
import {
  ArrowLeft, MapPin, CheckCircle2, XCircle, AlertTriangle,
  Star, Clock, ChevronRight,
} from 'lucide-react'

export default function ProgressPage() {
  const { group } = useAuth()
  const { settings, gameState } = useGame()
  const { visits, loading } = useGroupProgress(group?.id)

  if (!group) return null

  const isNight = gameState.cycle_status === 'night'
  const checkpointsRequired = settings.checkpoints_required

  // Build completed list from this group's real verified visits
  const completed = visits.map((v) => ({
    id: v.id,
    title: humanize(v.outcome),
    location: v.checkpoint_id,
    outcome: v.outcome,
    points: v.points_changed,
    time: formatTimestamp(v.created_at),
  }))

  return (
    <div className={`min-h-screen pb-8 transition-all duration-1000 ${isNight ? 'theme-night' : 'theme-day'}`}>
      {/* Header */}
      <header className="sticky top-0 z-40 bg-navy-950/90 backdrop-blur-md border-b border-navy-800/50">
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/play" className="p-1 rounded-lg hover:bg-navy-800 transition-colors">
              <ArrowLeft size={20} className="text-navy-400" />
            </Link>
            <div>
              <p className="font-display font-semibold text-gold-400 text-sm">Progress</p>
              <p className="text-xs text-navy-500">Group {group.group_number} — {group.team_name}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <CycleIndicator size="sm" />
            <GameTimer compact />
          </div>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 pt-4 space-y-4">
        {/* Summary */}
        <div className="card-gold">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Star size={20} className="text-gold-500" />
              <span className="text-2xl font-bold text-gold-400 font-mono">{group.points}</span>
              <span className="text-sm text-navy-400">points</span>
            </div>
            <span className="text-sm text-navy-300 capitalize">{humanize(group.current_stage)}</span>
          </div>
          <ProgressBar
            current={group.checkpoints_completed}
            total={checkpointsRequired}
            label="Checkpoints completed"
            color="gold"
          />
        </div>

        {/* Timeline */}
        <div className="card">
          <h3 className="text-sm font-medium text-navy-300 mb-4 flex items-center gap-2">
            <Clock size={16} />
            Checkpoint Timeline
          </h3>

          {loading ? (
            <div className="text-center py-8 text-navy-500 text-sm">Loading progress...</div>
          ) : completed.length === 0 ? (
            <div className="text-center py-8">
              <MapPin size={32} className="text-navy-600 mx-auto mb-2" />
              <p className="text-sm text-navy-500">No checkpoints completed yet.</p>
              <p className="text-xs text-navy-600 mt-1">Find your first Oracle or Comm to get started!</p>
            </div>
          ) : (
            <div className="relative">
              {/* Vertical timeline line */}
              <div className="absolute left-4 top-3 bottom-3 w-0.5 bg-navy-700" />

              <div className="space-y-4">
                {completed.map((step, idx) => {
                  const isCorrect = step.outcome === 'correct' || step.outcome === 'crossroads_correct'
                  const isTrapped = step.outcome === 'trapped'
                  const isWrong = step.outcome === 'crossroads_wrong'

                  return (
                    <div key={step.id} className="flex gap-3 relative">
                      {/* Timeline dot */}
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 z-10 ${
                        isCorrect ? 'bg-emerald-500/20 border border-emerald-500/40' :
                        isTrapped ? 'bg-amber-500/20 border border-amber-500/40' :
                        isWrong ? 'bg-red-500/20 border border-red-500/40' :
                        'bg-navy-700 border border-navy-600'
                      }`}>
                        {isCorrect ? (
                          <CheckCircle2 size={14} className="text-emerald-400" />
                        ) : isTrapped ? (
                          <AlertTriangle size={14} className="text-amber-400" />
                        ) : isWrong ? (
                          <XCircle size={14} className="text-red-400" />
                        ) : (
                          <span className="text-xs font-mono text-navy-400">{idx + 1}</span>
                        )}
                      </div>

                      {/* Content */}
                      <div className="flex-1 pb-1">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-medium text-navy-200">{step.title}</p>
                          {step.points !== 0 && (
                            <span className={`text-xs font-mono ${
                              step.points > 0 ? 'text-emerald-400' : 'text-red-400'
                            }`}>
                              {step.points > 0 ? '+' : ''}{step.points}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-navy-500">{step.location}</p>
                        <p className="text-xs text-navy-600 mt-0.5 flex items-center gap-1">
                          <Clock size={10} />
                          {step.time}
                        </p>
                      </div>
                    </div>
                  )
                })}

                {/* Next checkpoint indicator */}
                {group.checkpoints_completed < checkpointsRequired && (
                  <div className="flex gap-3 relative">
                    <div className="w-8 h-8 rounded-full border-2 border-dashed border-navy-600 flex items-center justify-center shrink-0 z-10 bg-navy-950">
                      <ChevronRight size={14} className="text-navy-500" />
                    </div>
                    <div className="flex-1 pt-1.5">
                      <p className="text-sm text-navy-500">Next checkpoint...</p>
                      <p className="text-xs text-navy-600">
                        {checkpointsRequired - group.checkpoints_completed} more to unlock the hidden location
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
