import { useGetCurrenciesQuery } from '../app/api'
import Converter from '../features/converter/Converter'
import { SkeletonBlock } from '../components/Skeleton'

export default function ConverterPage() {
  const { data, isLoading, isError, refetch } = useGetCurrenciesQuery()

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Currency converter</h1>
          <p className="page-head__lede">
            Convert with the latest ECB reference rate. The form validates locally with Zod before
            it asks the API for anything.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="card">
          <SkeletonBlock height={220} />
        </div>
      ) : isError || !data ? (
        <div className="alert" role="alert">
          <span>Could not load the currency list.</span>
          <button type="button" className="btn btn--sm" onClick={() => void refetch()}>
            Retry
          </button>
        </div>
      ) : (
        <Converter currencies={data} />
      )}
    </div>
  )
}
