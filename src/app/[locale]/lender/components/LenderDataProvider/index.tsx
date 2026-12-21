"use client"

import { ReactNode, useCallback, useEffect, useMemo } from "react"

import { LenderRole, MarketAccount } from "@wildcatfi/wildcat-sdk"

import { useBorrowerNames } from "@/app/[locale]/borrower/hooks/useBorrowerNames"
import { LenderMarketsContext } from "@/app/[locale]/lender/context"
import { useLenderPolicyMarkets } from "@/app/[locale]/lender/hooks/useLenderPolicyMarkets"
import { useLendersMarkets } from "@/app/[locale]/lender/hooks/useLendersMarkets"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useDefaultedMarkets } from "@/hooks/useDefaultedMarkets"
import { useEthersProvider } from "@/hooks/useEthersSigner"
import { useLenderWrappedPositions } from "@/hooks/wrapper/useLenderWrappedPositions"
import { useAppDispatch } from "@/store/hooks"
import {
  setLendersSectionAmount,
  setHasCompleteWrapperBalances,
} from "@/store/slices/lenderDashboardAmountSlice/lenderDashboardAmountsSlice"
import { EXCLUDED_MARKETS } from "@/utils/constants"
import { getLenderLoan, hasLenderPosition } from "@/utils/lenderPositions"

import { getAllMarketsAmounts } from "./allMarketsAmounts"

export const LenderDataProvider = ({ children }: { children: ReactNode }) => {
  const dispatch = useAppDispatch()
  const { isWrongNetwork, targetChainId } = useCurrentNetwork()
  const { address } = useEthersProvider()

  const {
    data: marketAccounts,
    isLoadingInitial,
    isLoadingUpdate,
    onboardingByMarket,
    onboardingStatus,
  } = useLendersMarkets()

  const { data: borrowers } = useBorrowerNames()
  const {
    isLoading: isDefaultsLoading,
    isError: isDefaultsError,
    hasStatus: hasDefaultsStatus,
    isDefaulted,
    isDefaultedForDisplay,
    defaultedMarketsOfBorrower,
  } = useDefaultedMarkets()
  const { policyMarkets, isPolicyMarketsLoading } =
    useLenderPolicyMarkets(marketAccounts)

  const {
    positions: wrappedPositions,
    lastKnownPositions,
    isLoading: isWrappedPositionsLoading,
    hasUnavailablePositions: hasUnavailableWrappedPositions,
  } = useLenderWrappedPositions(
    isWrongNetwork ? undefined : targetChainId,
    address,
  )

  const hasPosition = useCallback(
    (account: MarketAccount) => hasLenderPosition(account, lastKnownPositions),
    [lastKnownPositions],
  )

  const getLoan = useCallback(
    (account: MarketAccount) => getLenderLoan(account, wrappedPositions),
    [wrappedPositions],
  )

  const lenderMarkets = useMemo(
    () =>
      marketAccounts
        .filter(
          (account) =>
            !EXCLUDED_MARKETS.includes(account.market.address.toLowerCase()) ||
            account.isAuthorizedOnController ||
            account.role !== LenderRole.Null,
        )
        .filter(hasPosition),
    [marketAccounts, hasPosition],
  )

  const othersMarkets = useMemo(
    () =>
      marketAccounts
        .filter(
          (account) =>
            !EXCLUDED_MARKETS.includes(account.market.address.toLowerCase()) ||
            account.isAuthorizedOnController ||
            account.role !== LenderRole.Null,
        )
        .filter((account) => hasPosition(account) === false),
    [marketAccounts, hasPosition],
  )

  const policyOnlyMarkets = useMemo(
    () =>
      othersMarkets.filter((account) =>
        policyMarkets.has(account.market.address.toLowerCase()),
      ),
    [othersMarkets, policyMarkets],
  )

  const depositedMarketsAmount = useMemo(
    () =>
      lenderMarkets.filter(
        (market) =>
          !market.market.isClosed && !isDefaulted(market.market.address),
      ).length,
    [lenderMarkets, isDefaulted],
  )

  const nonDepositedMarketsAmount = useMemo(
    () =>
      policyOnlyMarkets.filter(
        (market) =>
          !market.market.isClosed && !isDefaulted(market.market.address),
      ).length,
    [policyOnlyMarkets, isDefaulted],
  )

  const prevActiveAmount = useMemo(
    () =>
      lenderMarkets.filter(
        (market) =>
          market.market.isClosed && !isDefaulted(market.market.address),
      ).length,
    [lenderMarkets, isDefaulted],
  )

  const neverActiveAmount = useMemo(
    () =>
      policyOnlyMarkets.filter(
        (market) =>
          market.market.isClosed && !isDefaulted(market.market.address),
      ).length,
    [policyOnlyMarkets, isDefaulted],
  )

  const defaultedAmount = useMemo(
    () =>
      [...lenderMarkets, ...policyOnlyMarkets].filter((account) =>
        isDefaulted(account.market.address),
      ).length,
    [lenderMarkets, policyOnlyMarkets, isDefaulted],
  )

  const {
    selfOnboard: selfOnboardAmount,
    manual: manualAmount,
    terminatedOther: terminatedOtherAmount,
    defaultedOther: defaultedOtherAmount,
  } = useMemo(
    () => getAllMarketsAmounts(othersMarkets, onboardingByMarket, isDefaulted),
    [othersMarkets, onboardingByMarket, isDefaulted],
  )

  useEffect(() => {
    dispatch(
      setHasCompleteWrapperBalances(
        !isWrappedPositionsLoading && !hasUnavailableWrappedPositions,
      ),
    )
    if (isWrappedPositionsLoading) return
    dispatch(
      setLendersSectionAmount({
        name: "deposited",
        value: isWrongNetwork ? 0 : depositedMarketsAmount,
      }),
    )
    dispatch(
      setLendersSectionAmount({
        name: "nonDeposited",
        value: isWrongNetwork ? 0 : nonDepositedMarketsAmount,
      }),
    )
    dispatch(
      setLendersSectionAmount({
        name: "prevActive",
        value: isWrongNetwork ? 0 : prevActiveAmount,
      }),
    )
    dispatch(
      setLendersSectionAmount({
        name: "neverActive",
        value: isWrongNetwork ? 0 : neverActiveAmount,
      }),
    )
    dispatch(
      setLendersSectionAmount({
        name: "defaulted",
        value: isWrongNetwork ? 0 : defaultedAmount,
      }),
    )
    dispatch(
      setLendersSectionAmount({
        name: "selfOnboard",
        value: isWrongNetwork ? 0 : selfOnboardAmount,
      }),
    )
    dispatch(
      setLendersSectionAmount({
        name: "manual",
        value: isWrongNetwork ? 0 : manualAmount,
      }),
    )
    dispatch(
      setLendersSectionAmount({
        name: "terminatedOther",
        value: isWrongNetwork ? 0 : terminatedOtherAmount,
      }),
    )
    dispatch(
      setLendersSectionAmount({
        name: "defaultedOther",
        value: isWrongNetwork ? 0 : defaultedOtherAmount,
      }),
    )
    dispatch(
      setLendersSectionAmount({
        name: "allMarkets",
        value: isWrongNetwork
          ? 0
          : selfOnboardAmount +
            manualAmount +
            terminatedOtherAmount +
            defaultedOtherAmount,
      }),
    )
  }, [
    depositedMarketsAmount,
    nonDepositedMarketsAmount,
    prevActiveAmount,
    neverActiveAmount,
    defaultedAmount,
    selfOnboardAmount,
    manualAmount,
    terminatedOtherAmount,
    defaultedOtherAmount,
    isWrongNetwork,
    isWrappedPositionsLoading,
    hasUnavailableWrappedPositions,
    dispatch,
  ])

  const defaults = useMemo(
    () => ({
      isLoading: isDefaultsLoading,
      isError: isDefaultsError,
      hasStatus: hasDefaultsStatus,
      isDefaulted,
      isDefaultedForDisplay,
      defaultedMarketsOfBorrower,
    }),
    [
      isDefaultsLoading,
      isDefaultsError,
      hasDefaultsStatus,
      isDefaulted,
      isDefaultedForDisplay,
      defaultedMarketsOfBorrower,
    ],
  )

  const contextValue = useMemo(
    () => ({
      marketAccounts,
      isLoadingInitial,
      isLoadingUpdate,
      onboardingByMarket,
      onboardingStatus,
      borrowers,
      policyMarkets,
      isPolicyMarketsLoading,
      defaults,
      isWrappedPositionsLoading,
      hasUnavailableWrappedPositions,
      hasPosition,
      getLoan,
    }),
    [
      marketAccounts,
      isLoadingInitial,
      isLoadingUpdate,
      onboardingByMarket,
      onboardingStatus,
      borrowers,
      policyMarkets,
      isPolicyMarketsLoading,
      defaults,
      isWrappedPositionsLoading,
      hasUnavailableWrappedPositions,
      hasPosition,
      getLoan,
    ],
  )

  return (
    <LenderMarketsContext.Provider value={contextValue}>
      {children}
    </LenderMarketsContext.Provider>
  )
}
