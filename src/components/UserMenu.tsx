import { Link, useNavigate } from 'react-router-dom'
import { useGetMeQuery, useLogoutMutation } from '../app/accountApi'

export default function UserMenu() {
  const { data, isError, isLoading } = useGetMeQuery()
  const [logout] = useLogoutMutation()
  const navigate = useNavigate()

  if (isLoading) return <span className="chip">…</span>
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
