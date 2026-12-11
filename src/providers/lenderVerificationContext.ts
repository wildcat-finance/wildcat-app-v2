import { createContext, useContext } from "react"

import type { LenderVerificationStatus } from "@/lib/kyc/lenderPolicyStatus"

export const VerificationContext = createContext<
  LenderVerificationStatus | undefined
>(undefined)

export const useLenderVerificationStatus = () => useContext(VerificationContext)
