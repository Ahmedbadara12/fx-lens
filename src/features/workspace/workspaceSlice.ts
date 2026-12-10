import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

const STORAGE_KEY = 'fxlens.activeWorkspace'

interface WorkspaceState {
  activeWorkspaceId: string | null
}

function loadInitial(): WorkspaceState {
  try {
    return { activeWorkspaceId: window.localStorage.getItem(STORAGE_KEY) }
  } catch {
    return { activeWorkspaceId: null }
  }
}

const workspaceSlice = createSlice({
  name: 'workspace',
  initialState: loadInitial(),
  reducers: {
    setActiveWorkspace(state, action: PayloadAction<string | null>) {
      state.activeWorkspaceId = action.payload
      try {
        if (action.payload) window.localStorage.setItem(STORAGE_KEY, action.payload)
        else window.localStorage.removeItem(STORAGE_KEY)
      } catch {
        // Private browsing: selection stays in memory for this tab.
      }
    },
  },
})

export const { setActiveWorkspace } = workspaceSlice.actions
export default workspaceSlice.reducer
