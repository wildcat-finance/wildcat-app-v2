import { createSlice, PayloadAction } from "@reduxjs/toolkit"

export type LenderDashboardAmountsType = {
  deposited: number
  nonDeposited: number
  prevActive: number
  neverActive: number
  defaulted: number
  selfOnboard: number
  manual: number
  terminatedOther: number
  defaultedOther: number
  allMarkets: number
}

export const initialState: LenderDashboardAmountsType & {
  hasCompleteWrapperBalances: boolean
} = {
  hasCompleteWrapperBalances: false,
  deposited: 0,
  nonDeposited: 0,
  prevActive: 0,
  neverActive: 0,
  defaulted: 0,
  selfOnboard: 0,
  manual: 0,
  terminatedOther: 0,
  defaultedOther: 0,
  allMarkets: 0,
}

const lenderDashboardAmountsSlice = createSlice({
  name: "lenderDashboardAmounts",
  initialState,
  reducers: {
    setHasCompleteWrapperBalances: (state, action: PayloadAction<boolean>) => {
      state.hasCompleteWrapperBalances = action.payload
    },
    setLendersSectionAmount: (
      state,
      action: PayloadAction<{
        name: keyof LenderDashboardAmountsType
        value: number
      }>,
    ) => {
      const { name, value } = action.payload
      state[name] = value
    },
  },
})

export const { setLendersSectionAmount, setHasCompleteWrapperBalances } =
  lenderDashboardAmountsSlice.actions
export default lenderDashboardAmountsSlice.reducer
