import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiErrorMessage, useRegisterMutation } from '../app/accountApi'

export default function RegisterPage() {
  const navigate = useNavigate()
  const [register, { isLoading }] = useRegisterMutation()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      await register({ email, password, displayName }).unwrap()
      navigate('/', { replace: true })
    } catch (err) {
      setError(apiErrorMessage(err))
    }
  }

  return (
    <div className="stack" style={{ maxWidth: 420 }}>
      <div className="page-head">
        <h1>Create an account</h1>
        <p className="page-head__lede">
          You get a workspace you own. Invite a colleague later and they join as a member with
          read access to the same watchlists and alerts.
        </p>
      </div>
      <form className="card stack" onSubmit={onSubmit} noValidate>
        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}
        <label className="field">
          <span>Name</span>
          <input
            className="input"
            autoComplete="name"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />
        </label>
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
            autoComplete="new-password"
            minLength={10}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <small>At least 10 characters.</small>
        </label>
        <button className="btn btn--primary" type="submit" disabled={isLoading}>
          {isLoading ? 'Creating…' : 'Create account'}
        </button>
        <p>
          Already have one? <Link to="/login">Sign in</Link>.
        </p>
      </form>
    </div>
  )
}
