import { useState, useEffect } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { useGame } from '@/contexts/GameContext'
import { supabase, isConfigured } from '@/lib/supabase'
import { submitPuzzleAnswer, fetchMyFrequency } from '@/lib/supabase-game'
import { useRealtime } from '@/hooks/useRealtime'
import RadioTuner from '@/components/game/RadioTuner'
import CipherDecoder from '@/components/game/CipherDecoder'
import GameTimer from '@/components/common/GameTimer'
import CycleIndicator from '@/components/common/CycleIndicator'
import { Link } from 'react-router-dom'
import { ArrowLeft, Lock } from 'lucide-react'
import type { Group } from '@/types'

// Safe frequency shape returned by get_my_frequency() — never includes the answer.
interface SafeFrequency {
  frequency_display: string
  frequency_value: number
  numerical_sequence: number[]
}

export default function RadioPuzzlePage() {
  const { group } = useAuth()
  const { gameState, settings } = useGame()
  const [sequenceRevealed, setSequenceRevealed] = useState(false)
  const [revealedSequence, setRevealedSequence] = useState<number[]>([])

  const [frequency, setFrequency] = useState<SafeFrequency | null>(null)
  const [liveGroup, setLiveGroup] = useState<Group | null>(group)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const load = async () => {
      if (!isConfigured || !group?.id) {
        setLoading(false)
        return
      }

      // Fetch this group's frequency via the SECURE server function.
      // (The frequency_assignments table is not directly readable by
      //  participants because it holds the secret answer.)
      const { data: freq } = await fetchMyFrequency(group.id)
      if (freq) {
        setFrequency({
          frequency_display: freq.frequency_display,
          frequency_value: Number(freq.frequency_value),
          numerical_sequence: freq.numerical_sequence || [],
        })
      }

      // Refresh group
      const { data: g } = await supabase.from('groups').select('*').eq('id', group.id).single()
      if (g) setLiveGroup(g)

      setLoading(false)
    }
    load()
  }, [group?.id])

  // Real-time group updates
  useRealtime({
    table: 'groups',
    event: 'UPDATE',
    filter: group?.id ? `id=eq.${group.id}` : undefined,
    onPayload: async () => {
      if (group?.id) {
        const { data: g } = await supabase.from('groups').select('*').eq('id', group.id).single()
        if (g) setLiveGroup(g)
      }
    },
    enabled: !!group?.id,
  })

  const g = liveGroup || group
  if (!g) return null

  const freq = frequency
  const isEligible = g.frequency_unlocked || g.hidden_location_verified

  const handleSequenceRevealed = (sequence: number[]) => {
    // Showing the decoder is local UI state. The puzzle is actually unlocked
    // and scored on the SERVER when the answer is submitted, so participants
    // never write to their own group row directly.
    setSequenceRevealed(true)
    setRevealedSequence(sequence)
  }

  const handlePuzzleSubmit = async (answer: string): Promise<{ correct: boolean; rank?: number }> => {
    // Answer is verified entirely on the server (never exposed to the client).
    const result = await submitPuzzleAnswer({
      groupId: g.id,
      answer,
    })
    if (result.error) return { correct: false }
    return { correct: result.correct, rank: result.rank }
  }

  return (
    <div className={`min-h-screen pb-8 transition-all duration-1000 ${
      gameState.cycle_status === 'night' ? 'theme-night' : 'theme-day'
    }`}>
      {/* Header */}
      <header className="sticky top-0 z-40 bg-navy-950/90 backdrop-blur-md border-b border-navy-800/50">
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/play" className="p-1 rounded-lg hover:bg-navy-800 transition-colors">
              <ArrowLeft size={20} className="text-navy-400" />
            </Link>
            <div>
              <p className="font-display font-semibold text-gold-400 text-sm">
                Radio & Puzzle
              </p>
              <p className="text-xs text-navy-500">Group {g.group_number}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <CycleIndicator size="sm" />
            <GameTimer compact />
          </div>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 pt-4 space-y-4">
        {!isEligible ? (
          <div className="card text-center py-12">
            <Lock size={48} className="text-navy-600 mx-auto mb-4" />
            <h2 className="font-display text-lg font-semibold text-navy-400 mb-2">
              Not Yet Available
            </h2>
            <p className="text-sm text-navy-500">
              Complete the hidden location challenge to unlock the radio frequency puzzle.
            </p>
            <Link to="/play" className="btn-secondary mt-4 inline-flex items-center gap-2">
              <ArrowLeft size={16} />
              Back to Dashboard
            </Link>
          </div>
        ) : !freq ? (
          <div className="card text-center py-12">
            <Lock size={40} className="text-navy-600 mx-auto mb-3 animate-pulse" />
            <p className="text-sm text-navy-500">
              {loading ? 'Tuning in your frequency…' : 'No frequency has been assigned to your group yet. Ask your Comms.'}
            </p>
          </div>
        ) : (
          <>
            {/* Radio Tuner */}
            <RadioTuner
              targetFrequency={freq.frequency_value}
              numericalSequence={freq.numerical_sequence}
              onSequenceRevealed={handleSequenceRevealed}
            />

            {/* Cipher Decoder — only shows after radio is tuned */}
            {sequenceRevealed && (
              <CipherDecoder
                numericalSequence={revealedSequence}
                onSubmit={handlePuzzleSubmit}
                disabled={gameState.phase === 'ended'}
                alreadySolved={g.puzzle_solved}
                rank={g.puzzle_rank}
              />
            )}
          </>
        )}
      </main>
    </div>
  )
}
