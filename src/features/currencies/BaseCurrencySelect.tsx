import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { selectBase, setBase } from '../filters/filtersSlice'

interface Props {
  currencies: Record<string, string>
}

export default function BaseCurrencySelect({ currencies }: Props) {
  const base = useAppSelector(selectBase)
  const dispatch = useAppDispatch()
  const options = Object.entries(currencies).sort(([a], [b]) => a.localeCompare(b))

  return (
    <div className="field" style={{ minWidth: 210 }}>
      <label className="field__label" htmlFor="base-currency">
        Base currency
      </label>
      <select
        id="base-currency"
        className="select"
        value={base}
        onChange={(event) => dispatch(setBase(event.target.value))}
      >
        {options.map(([code, name]) => (
          <option key={code} value={code}>
            {code} — {name}
          </option>
        ))}
      </select>
    </div>
  )
}
