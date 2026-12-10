import { createSlice, PayloadAction } from "@reduxjs/toolkit"

export type LenderKycDialogSliceType = {
  open: boolean
  connectRequested: boolean
}

const initialState: LenderKycDialogSliceType = {
  open: false,
  connectRequested: false,
}

const lenderKycDialogSlice = createSlice({
  name: "lenderKycDialog",
  initialState,
  reducers: {
    setLenderKycDialogOpen: (state, action: PayloadAction<boolean>) => {
      state.open = action.payload
    },
    setLenderKycConnectRequested: (state, action: PayloadAction<boolean>) => {
      state.connectRequested = action.payload
    },
  },
})

export const { setLenderKycDialogOpen, setLenderKycConnectRequested } =
  lenderKycDialogSlice.actions

export default lenderKycDialogSlice.reducer
