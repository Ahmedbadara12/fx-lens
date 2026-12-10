import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useGetMeQuery } from '../../app/accountApi'
import { SkeletonBlock } from '../../components/Skeleton'

export default function RequireAuth({ children }: { children: ReactNode }) {
  const { data, isLoading, isError } = useGetMeQuery()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="stack" aria-busy="true">
        <SkeletonBlock height={28} width="30%" />
        <SkeletonBlock height={160} />
      </div>
    )
  }
  if (isError || !data) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  return <>{children}</>
}
