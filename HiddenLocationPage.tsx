import { useState, useEffect } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { useGame } from '@/contexts/GameContext'
import { supabase, isConfigured } from '@/lib/supabase'
import { verifyHiddenLocation } from '@/lib/supabase-game'
import { useRealtime } from '@/hooks/useRealtime'
import GameTimer from '@/components/common/GameTimer'
import CycleIndicator from '@/components/common/CycleIndicator'
import { Link } from 'react-router-dom'
import {
  ArrowLeft, MapPin, Lock, Eye, CheckCircle2, Loader2,
} from 'lucide-react'
import type { HiddenLocation } from '@/types'

export default function HiddenLocationPage() {
  const { group } = useAuth()
  const { gameState, settings } = useGame()

  const [hiddenLocation, setHiddenLocation] = useState<HiddenLocation | null>(null)
  const [liveGroup, setLiveGroup] = useState(group)
  const [loading, setLoading] = useState(true)
  const [verifying, setVerifying] = useState(false)
  const [verified, setVerified] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      if (!isConfigured) {
        setHiddenLocation({
          id: 'demo',
          clue_text: 'The final beacon awaits where echoes converge. Seek the place where all paths meet.',
          clue_image_url: null,
          location_name: 'Central Meeting Point',
          created_at: '',
        })
        setLoading(false)
        return
      }

      const { data: hl } = await supabase.from('hidden_location').select('*').single()
      if (hl) setHiddenLocation(hl)

      // Refresh group data
      if (group?.id) {
        const { data: g } = await supabase.from('groups').select('*').eq('id', group.id).single()
        if (g) setLiveGroup(g)
      }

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

  const isEligible = g.checkpoints_completed >= settings.checkpoints_required

  // In demo mode or when staff confirms via admin dashboard, we provide a self-verify button
  // In production, this should only be verified by staff/admin scanning or confirming
  const handleSelfVerify = async () => {
    setVerifying(true)
    setError('')

    if (!isConfigured) {
      // Demo: simulate verification
      await new Promise((r) => setTimeout(r, 1500))
      setVerified(true)
      setVerifying(false)
      return
    }

    const result = await verifyHiddenLocation({
      groupId: g.id,
      settings,
    })

    setVerifying(false)

    if (result.error) {
      setError(result.error)
    } else {
      setVerified(true)
    }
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
              <p className="font-display font-semibold text-gold-400 text-sm">Hidden Location</p>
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
              Complete {settings.checkpoints_required} checkpoints to unlock the hidden location clue.
            </p>
            <p className="text-xs text-navy-600 mt-2">
              You have {g.checkpoints_completed}/{settings.checkpoints_required} checkpoints.
            </p>
            <Link to="/play" className="btn-secondary mt-4 inline-flex items-center gap-2">
              <ArrowLeft size={16} /> Back to Dashboard
            </Link>
          </div>
        ) : g.hidden_location_verified || verified ? (
          <div className="card border-emerald-500/20 text-center py-8">
            <CheckCircle2 size={48} className="text-emerald-400 mx-auto mb-4" />
            <h2 className="font-display text-xl font-semibold text-emerald-300 mb-2">
              Location Found!
            </h2>
            <p className="text-sm text-emerald-400">
              +{settings.hidden_location_points} points awarded
            </p>
            <p className="text-sm text-navy-300 mt-4">
              Your radio frequency has been unlocked. Head to the Radio Puzzle to continue!
            </p>
            <Link to="/play/radio" className="btn-primary mt-4 inline-flex items-center gap-2">
              Continue to Radio Puzzle
            </Link>
          </div>
        ) : (
          <>
            {/* Clue Card */}
            {hiddenLocation && (
              <div className="card-gold relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500" />
                <div className="flex items-center gap-2 mb-4">
                  <Eye size={20} className="text-gold-400" />
                  <h2 className="font-display font-semibold text-gold-400">Hidden Location Clue</h2>
                </div>
                <p className="text-navy-200 leading-relaxed">
                  {hiddenLocation.clue_text}
                </p>
                {hiddenLocation.clue_image_url && (
                  <img
                    src={hiddenLocation.clue_image_url}
                    alt="Hidden location clue"
                    className="mt-4 rounded-lg w-full"
                  />
                )}
              </div>
            )}

            {/* Instructions */}
            <div className="card">
              <div className="flex items-center gap-2 mb-3">
                <MapPin size={18} className="text-gold-400" />
                <h3 className="text-sm font-medium text-navy-200">What to do</h3>
              </div>
              <ol className="space-y-2 text-sm text-navy-300">
                <li className="flex gap-2">
                  <span className="text-gold-400 font-mono shrink-0">1.</span>
                  Read the clue above carefully
                </li>
                <li className="flex gap-2">
                  <span className="text-gold-400 font-mono shrink-0">2.</span>
                  Find the hidden location on campus
                </li>
                <li className="flex gap-2">
                  <span className="text-gold-400 font-mono shrink-0">3.</span>
                  Show a staff member or admin that you found it
                </li>
                <li className="flex gap-2">
                  <span className="text-gold-400 font-mono shrink-0">4.</span>
                  They will verify and award you +{settings.hidden_location_points} points
                </li>
              </ol>
            </div>

            {/* Self-verify button (for demo / testing) */}
            <div className="card border-gold-500/20">
              <p className="text-xs text-navy-500 mb-3">
                Found the location? A staff member can verify you, or tap below:
              </p>
              {error && <p className="text-sm text-red-400 mb-2">{error}</p>}
              <button
                onClick={handleSelfVerify}
                disabled={verifying}
                className="btn-primary w-full flex items-center justify-center gap-2"
              >
                {verifying ? (
                  <><Loader2 size={18} className="animate-spin" /> Verifying...</>
                ) : (
                  <><CheckCircle2 size={18} /> I Found It!</>
                )}
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
