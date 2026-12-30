import { createContext, useContext } from "react"

import type { LenderKycVerificationState } from "@/lib/lenderKyc/types"

export const VerificationContext = createContext<
  LenderKycVerificationState | undefined
>(undefined)

export const useLenderVerificationStatus = () => useContext(VerificationContext)
