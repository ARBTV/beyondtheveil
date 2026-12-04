import { Routes, Route, Navigate } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import LoadingScreen from '@/components/common/LoadingScreen'
import AmbientAudio from '@/components/common/AmbientAudio'
import LandingPage from '@/pages/LandingPage'
import LoginPage from '@/pages/auth/LoginPage'

// Eagerly load participant pages
import RadioEntryPage from '@/pages/participant/RadioEntryPage'
import FrequencyPage from '@/pages/participant/FrequencyPage'
import CrackedPage from '@/pages/participant/CrackedPage'

// Heavy pages
const CommsDashboard = lazy(() => import('@/pages/comms/CommsDashboard'))

// ------------------------------------------------------------
// Participant guard: must have a group session.
// ------------------------------------------------------------
function ParticipantRoute({ children }: { children: React.ReactNode }) {
  const { profile, group, loading } = useAuth()
  if (loading) return <LoadingScreen />
  // A participant is identified by a group session (or participant profile)
  if (!group && profile?.role !== 'participant') return <Navigate to="/join" replace />
  return <>{children}</>
}

// ------------------------------------------------------------
// Comms guard: must be authenticated with the 'comms' role.
// ------------------------------------------------------------
function CommsRoute({ children }: { children: React.ReactNode }) {
  const { profile, loading } = useAuth()
  if (loading) return <LoadingScreen />
  if (!profile) return <Navigate to="/login" replace />
  if (profile.role !== 'comms') return <Navigate to="/" replace />
  return <>{children}</>
}

export default function App() {
  const { loading } = useAuth()
  if (loading) return <LoadingScreen message="Connecting to game server..." />

  return (
    <>
      {/* App-wide ambient sound — mounted once so it keeps playing across pages */}
      <AmbientAudio />
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
        {/* Public */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />

        {/* Participant — radio (with rune panel overlay), then cracked leaderboard. */}
        <Route path="/play" element={<ParticipantRoute><RadioEntryPage /></ParticipantRoute>} />
        <Route path="/play/frequency" element={<ParticipantRoute><FrequencyPage /></ParticipantRoute>} />
        <Route path="/play/cracked" element={<ParticipantRoute><CrackedPage /></ParticipantRoute>} />

        {/* Comms (full control of all groups) */}
        <Route path="/comms" element={<CommsRoute><CommsDashboard /></CommsRoute>} />

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  )
}
