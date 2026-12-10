import { useMemo } from 'react'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { MAX_COMPARE_CURRENCIES } from '../../lib/constants'
import { selectBase, selectSymbols, toggleSymbol } from '../filters/filtersSlice'

interface Props {
  currencies: Record<string, string>
}

export default function CurrencyChecklist({ currencies }: Props) {
  const base = useAppSelector(selectBase)
  const symbols = useAppSelector(selectSymbols)
  const dispatch = useAppDispatch()

  const options = useMemo(
    () =>
      Object.entries(currencies)
        .filter(([code]) => code !== base)
        .sort(([a], [b]) => a.localeCompare(b)),
    [currencies, base],
  )

  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="field__label" style={{ marginBottom: '0.4rem' }}>
        Compare against {base} (max {MAX_COMPARE_CURRENCIES})
      </legend>
      <div className="checklist">
        {options.map(([code, name]) => {
          const checked = symbols.includes(code)
          const atLimit = !checked && symbols.length >= MAX_COMPARE_CURRENCIES
          return (
            <label key={code} title={name}>
              <input
                type="checkbox"
                checked={checked}
                disabled={atLimit}
                onChange={() => dispatch(toggleSymbol(code))}
              />
              <span>
                {code}
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
