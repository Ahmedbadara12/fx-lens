import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/** Last line of defence: a render error shows a recovery card, not a blank page. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled render error', error, info.componentStack)
  }

  private reset = () => this.setState({ error: null })

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="container" style={{ padding: '3rem 0' }}>
        <div className="card" role="alert">
          <h1>Something broke on this page</h1>
          <p className="page-head__lede">
            The dashboard hit an unexpected error while rendering. Your filters are still in the URL,
            so reloading or resetting usually brings it back.
          </p>
          <div className="row">
            <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
              Reload
            </button>
            <button type="button" className="btn" onClick={this.reset}>
              Try again
            </button>
          </div>
        </div>
      </div>
    )
  }
}
