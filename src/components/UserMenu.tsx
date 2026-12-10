import { Link, useNavigate } from 'react-router-dom'
import { useGetMeQuery, useLogoutMutation } from '../app/accountApi'

export default function UserMenu() {
  const { data, isError, isLoading } = useGetMeQuery()
  const [logout] = useLogoutMutation()
  const navigate = useNavigate()

  // Same footprint as the signed-out link below, so the header does not change
  // height when the session resolves and push the page down.
  if (isLoading) {
    return (
      <Link className="btn btn--ghost btn--sm" to="/login" aria-hidden="true" tabIndex={-1} style={{ visibility: 'hidden' }}>
        Sign in
      </Link>
    )
  }
  if (isError || !data) {
    return (
      <Link className="btn btn--ghost btn--sm" to="/login">
        Sign in
      </Link>
    )
  }

  return (
    <span className="row" style={{ gap: 8 }}>
      <span className="chip" title={data.user.email}>
        {data.user.displayName}
      </span>
      <button
        className="btn btn--ghost btn--sm"
        type="button"
        onClick={async () => {
          await logout().unwrap().catch(() => undefined)
          navigate('/', { replace: true })
        }}
      >
        Sign out
      </button>
    </span>
  )
}
