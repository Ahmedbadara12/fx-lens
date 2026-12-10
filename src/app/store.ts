import { configureStore } from '@reduxjs/toolkit'
import { fxApi } from './api'
import { accountApi } from './accountApi'
import filtersReducer from '../features/filters/filtersSlice'
import workspaceReducer from '../features/workspace/workspaceSlice'

export const store = configureStore({
  reducer: {
    [fxApi.reducerPath]: fxApi.reducer,
    [accountApi.reducerPath]: accountApi.reducer,
    filters: filtersReducer,
    workspace: workspaceReducer,
  },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(fxApi.middleware, accountApi.middleware),
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
