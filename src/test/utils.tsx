import { configureStore } from '@reduxjs/toolkit'
import { render } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { fxApi } from '../app/api'
import filtersReducer, { type FiltersState, initialState } from '../features/filters/filtersSlice'

export function makeStore(filters: Partial<FiltersState> = {}) {
  return configureStore({
    reducer: { [fxApi.reducerPath]: fxApi.reducer, filters: filtersReducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(fxApi.middleware),
    preloadedState: { filters: { ...initialState, ...filters } },
  })
}

interface Options {
  route?: string
  filters?: Partial<FiltersState>
}

export function renderWithProviders(ui: ReactElement, { route = '/', filters }: Options = {}) {
  const store = makeStore(filters)
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
      </Provider>
    )
  }
  return { store, ...render(ui, { wrapper: Wrapper }) }
}
