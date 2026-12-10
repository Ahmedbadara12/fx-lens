import { Link } from 'react-router-dom'
import EmptyState from '../components/EmptyState'

export default function NotFoundPage() {
  return (
    <EmptyState
      title="That page does not exist"
      action={
        <p style={{ marginTop: '1rem' }}>
          <Link to="/" className="btn btn--primary">
            Back to the dashboard
          </Link>
        </p>
      }
    >
      The link may be old, or the currency code may be misspelled.
    </EmptyState>
  )
}
