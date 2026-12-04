import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { KeyRound, ArrowLeft, Loader2 } from 'lucide-react'

export default function LoginPage() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { loginComms } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const pw = password.trim()
    if (!pw) { setError('Enter the password.'); return }

    setLoading(true)
    setError('')

    // Navigate immediately — the dashboard will load while auth finishes
    // If the password is wrong, loginComms returns an error and we stay here
    const result = await loginComms(pw)
    
    if (result.error) {
      setError(result.error)
      setLoading(false)
    } else {
      // Already navigating — loginComms set the profile
      navigate('/comms', { replace: true })
    }
  }

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center px-4 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-[#0a0f0b] via-navy-950 to-[#070a08]" />

      <div className="relative z-10 w-full max-w-sm">
        <Link to="/" className="inline-flex items-center gap-1 text-navy-400 hover:text-navy-200 transition-colors mb-8 text-sm">
          <ArrowLeft size={16} />
          Back
        </Link>

        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gold-500/10 border border-gold-500/30 flex items-center justify-center mx-auto mb-4">
            <KeyRound size={28} className="text-gold-300" />
          </div>
          <h1 className="font-display text-2xl font-bold text-gold-200 mb-1">Comms Login</h1>
          <p className="text-navy-400 text-sm">Enter the team password</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); setError('') }}
            placeholder="Password"
            className="input-field text-center text-lg tracking-wide"
            autoComplete="current-password"
            autoFocus
          />

          {error && (
            <p className="text-sm text-red-300 text-center">{error}</p>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full text-lg">
            {loading ? (
              <><Loader2 size={18} className="animate-spin" /> Signing in…</>
            ) : (
              'Enter'
            )}
          </button>
        </form>
      </div>
    </div>
  )
}
