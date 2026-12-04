import { Link } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useGame } from '@/contexts/GameContext'
import { useGroupProgress } from '@/hooks/useGroupProgress'
import GameTimer from '@/components/common/GameTimer'
import CycleIndicator from '@/components/common/CycleIndicator'
import { ArrowLeft, MapPin, Compass, Lock } from 'lucide-react'

export default function CluePage() {
  const { group } = useAuth()
  const { gameState } = useGame()
  const { currentClue, loading } = useGroupProgress(group?.id)

  if (!group) return null

  const isNight = gameState.cycle_status === 'night'
  const clue = currentClue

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
              <p className="font-display font-semibold text-gold-400 text-sm">Current Clue</p>
              <p className="text-xs text-navy-500">Group {group.group_number}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <CycleIndicator size="sm" />
            <GameTimer compact />
          </div>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 pt-6 space-y-4">
        {loading ? (
          <div className="text-center py-12">
            <Compass size={32} className="text-navy-500 mx-auto animate-spin" />
            <p className="text-sm text-navy-500 mt-3">Loading clue...</p>
          </div>
        ) : !clue ? (
          <div className="card text-center py-12">
            <Lock size={40} className="text-navy-600 mx-auto mb-4" />
            <h2 className="font-display text-lg text-navy-400 mb-2">No Active Clue</h2>
            <p className="text-sm text-navy-500">
              {group.current_stage !== 'navigating'
                ? 'You\'ve moved past the clue phase!'
                : 'Wait for the game to start.'}
            </p>
          </div>
        ) : (
          <>
            {/* Clue Card */}
            <div className="card-gold relative overflow-hidden">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500" />
              <div className="flex items-center gap-2 mb-4">
                <MapPin size={22} className="text-gold-400" />
                <h1 className="font-display text-xl font-bold text-gold-400">{clue.title}</h1>
              </div>

              <p className="text-navy-100 leading-relaxed text-base mb-4">
                {clue.riddle_text}
              </p>

              {clue.riddle_image_url && (
                <img
                  src={clue.riddle_image_url}
                  alt="Clue image"
                  className="w-full rounded-lg border border-navy-700 mb-4"
                />
              )}

              {clue.hint && (
                <div className="bg-navy-800/50 rounded-lg p-3 border border-navy-700/50">
                  <p className="text-xs text-navy-400 mb-1">Hint</p>
                  <p className="text-sm text-navy-300">{clue.hint}</p>
                </div>
              )}
            </div>

            {/* Instructions */}
            <div className="card">
              <div className="flex items-center gap-2 mb-2">
                <Compass size={18} className="text-navy-400" />
                <h3 className="text-sm font-medium text-navy-300">What to Do</h3>
              </div>
              <ul className="text-sm text-navy-400 space-y-1.5">
                <li>1. Read the riddle carefully</li>
                <li>2. Figure out the location on campus</li>
                <li>3. Find the Oracle or Comm stationed there</li>
                <li>4. They will verify your arrival and release the next clue</li>
              </ul>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
