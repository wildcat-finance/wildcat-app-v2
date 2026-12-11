"use client"

import { createContext, useContext } from "react"

import { type Market, MarketAccount } from "@wildcatfi/wildcat-sdk"

import { BorrowerWithName } from "@/app/[locale]/borrower/hooks/useBorrowerNames"
import { LenderMarketsOnboardingStatus } from "@/app/[locale]/lender/hooks/useLendersMarkets"
import { MarketLiveDataStatus } from "@/utils/marketLiveData"
import { MarketOnboardingByAddress } from "@/utils/marketOnboarding"

export type LenderMarketsDefaults = {
  isLoading: boolean
  isError: boolean
  // A snapshot exists for the selected chain, possibly past its expiry.
  hasStatus: boolean
  isDefaulted: (marketAddress?: string) => boolean | undefined
  // Last-known status for listings; never use it to gate an action.
  isDefaultedForDisplay: (marketAddress?: string) => boolean | undefined
  defaultedMarketsOfBorrower: (borrowerAddress?: string) => string[]
}

export type LenderMarketsContextType = {
  marketAccounts: MarketAccount[]
  isVerifiedOnlyMarket: (market: Market) => boolean
  isLoadingInitial: boolean
  isLoadingUpdate: boolean
  onboardingByMarket: MarketOnboardingByAddress
  onboardingStatus: LenderMarketsOnboardingStatus
  liveDataStatus: MarketLiveDataStatus
  borrowers: BorrowerWithName[] | undefined
  policyMarkets: Set<string>
  isPolicyMarketsLoading: boolean
  defaults: LenderMarketsDefaults
}

const defaultContext: LenderMarketsContextType = {
  marketAccounts: [],
  isVerifiedOnlyMarket: () => false,
  isLoadingInitial: false,
  isLoadingUpdate: false,
  onboardingByMarket: {},
  onboardingStatus: "loading",
  liveDataStatus: "loading",
  borrowers: undefined,
  policyMarkets: new Set(),
  isPolicyMarketsLoading: false,
  defaults: {
    isLoading: false,
    isError: false,
    hasStatus: false,
    isDefaulted: () => undefined,
    isDefaultedForDisplay: () => undefined,
    defaultedMarketsOfBorrower: () => [],
  },
}

export const LenderMarketsContext =
  createContext<LenderMarketsContextType>(defaultContext)

export const useLenderMarketsContext = () => useContext(LenderMarketsContext)
