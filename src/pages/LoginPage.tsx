import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { apiErrorMessage, useLoginMutation } from '../app/accountApi'

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [login, { isLoading }] = useLoginMutation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  const target = (location.state as { from?: string } | null)?.from ?? '/'

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      await login({ email, password }).unwrap()
      navigate(target, { replace: true })
    } catch (err) {
      setError(apiErrorMessage(err))
    }
  }

  return (
    <div className="stack" style={{ maxWidth: 420 }}>
      <div className="page-head">
        <h1>Sign in</h1>
        <p className="page-head__lede">
          Your watchlists, saved conversions and alert rules live in a workspace, so the dashboard
          follows you between devices.
        </p>
      </div>
      <form className="card stack" onSubmit={onSubmit} noValidate>
        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}
        <label className="field">
          <span>Email</span>
          <input
            className="input"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <button className="btn btn--primary" type="submit" disabled={isLoading}>
          {isLoading ? 'Signing in…' : 'Sign in'}
        </button>
        <p>
          No account yet? <Link to="/register">Create one</Link>.
        </p>
      </form>
    </div>
  )
}
