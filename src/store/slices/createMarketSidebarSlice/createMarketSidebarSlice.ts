import { PayloadAction, createSlice } from "@reduxjs/toolkit"

export enum CreateMarketSteps {
  POLICY = "policy",
  BASIC = "basicSetup",
  FINANCIAL = "financialTerms",
  BRESTRICTIONS = "borrowerRestrictions",
  LRESTRICTIONS = "lenderRestrictions",
  PERIODS = "periods",
  WRAPPER = "wrapper",
  MLA = "mla",
  CONFIRM = "confirmation",
}

export type CreateMarketSidebarSliceType = {
  currentStep: CreateMarketSteps
  steps: {
    number?: number
    title: string
    valid: boolean
    step: CreateMarketSteps
  }[]
}

const initialState: CreateMarketSidebarSliceType = {
  currentStep: CreateMarketSteps.POLICY,
  steps: [
    {
      number: 1,
      title: "createNewMarket.policy.title",
      valid: false,
      step: CreateMarketSteps.POLICY,
    },
    {
      number: 2,
      title: "createNewMarket.basic.title",
      valid: false,
      step: CreateMarketSteps.BASIC,
    },
    {
      number: 3,
      title: "createNewMarket.financial.title",
      valid: false,
      step: CreateMarketSteps.FINANCIAL,
    },
    {
      number: 4,
      title: "createNewMarket.lenderRestrictions.title",
      valid: false,
      step: CreateMarketSteps.LRESTRICTIONS,
    },
    {
      number: 5,
      title: "createNewMarket.wrapper.title",
      valid: false,
      step: CreateMarketSteps.WRAPPER,
    },
    {
      number: 6,
      title: "createNewMarket.mla.title",
      valid: false,
      step: CreateMarketSteps.MLA,
    },
    {
      number: undefined,
      title: "createNewMarket.confirm.title",
      valid: false,
      step: CreateMarketSteps.CONFIRM,
    },
  ],
}

export const isCreateMarketStepOpen = (
  steps: CreateMarketSidebarSliceType["steps"],
  index: number,
) => steps.slice(0, index).every((step) => step.valid)

const createMarketSidebarSlice = createSlice({
  name: "createMarketSidebar",
  initialState,
  reducers: {
    setCreatingStep: (state, action: PayloadAction<CreateMarketSteps>) => {
      state.currentStep = action.payload
    },
    setIsValid: (
      state,
      action: PayloadAction<{ step: CreateMarketSteps; valid: boolean }>,
    ) => {
      const step = state.steps.find((s) => s.step === action.payload.step)
      if (step) {
        step.valid = action.payload.valid
      }
    },
    resumeAtConfirmation: (state) => {
      state.steps.forEach((step) => {
        step.valid = step.step !== CreateMarketSteps.CONFIRM
      })
      state.currentStep = CreateMarketSteps.CONFIRM
    },
    setInitialCreateState: () => initialState,
  },
})

export const {
  setCreatingStep,
  setIsValid,
  resumeAtConfirmation,
  setInitialCreateState,
} = createMarketSidebarSlice.actions

export default createMarketSidebarSlice.reducer
