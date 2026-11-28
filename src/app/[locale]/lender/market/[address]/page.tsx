"use client"

import * as React from "react"
import { useEffect, useState } from "react"

import {
  Alert,
  Box,
  Button,
  Divider,
  Skeleton,
  Typography,
  useTheme,
} from "@mui/material"
import { useSearchParams } from "next/navigation"
import { useTranslation } from "react-i18next"
import { useAccount } from "wagmi"

import { LenderKycSidebarCard } from "@/app/[locale]/lender/components/LenderKyc/LenderKycSidebarCard"
import { useLenderKycVerificationState } from "@/app/[locale]/lender/hooks/useLenderKyc"
import { BarCharts } from "@/app/[locale]/lender/market/[address]/components/BarCharts"
import { BorrowerPenaltyWarning } from "@/app/[locale]/lender/market/[address]/components/BorrowerPenaltyWarning"
import { MobileLenderBanner } from "@/app/[locale]/lender/market/[address]/components/mobile/MobileLenderBanner"
import { MobileMarketActions } from "@/app/[locale]/lender/market/[address]/components/mobile/MobileMarketActions"
import { MobileMlaAlert } from "@/app/[locale]/lender/market/[address]/components/mobile/MobileMlaAlert"
import { MobileMlaModal } from "@/app/[locale]/lender/market/[address]/components/mobile/MobileMlaModal/MobileMlaModal"
import { DepositModal } from "@/app/[locale]/lender/market/[address]/components/Modals/DepositModal"
import { MobileMarketDescriptionModal } from "@/app/[locale]/lender/market/[address]/components/Modals/MobileMarketDescriptionModal"
import { MobileMarketHistoryModal } from "@/app/[locale]/lender/market/[address]/components/Modals/MobileMarketHistoryModal"
import { NonMlaAcknowledgementModal } from "@/app/[locale]/lender/market/[address]/components/Modals/NonMlaAcknowledgementModal"
import { WithdrawModal } from "@/app/[locale]/lender/market/[address]/components/Modals/WithdrawModal"
import { SwitchChainAlert } from "@/app/[locale]/lender/market/[address]/components/SwitchChainAlert"
import { WithdrawalRequests } from "@/app/[locale]/lender/market/[address]/components/WithdrawalRequests"
import {
  BorrowerDefaultNotice,
  LenderMarketDefaultNotice,
} from "@/components/DefaultNotice"
import { MarketDestinationsSection } from "@/components/Destinations"
import { Footer } from "@/components/Footer"
import { ConnectWalletDialog } from "@/components/Header/HeaderButton/ConnectWalletDialog"
import { LeadBanner } from "@/components/LeadBanner"
import { MarketHeader } from "@/components/MarketHeader"
import { MarketParameters } from "@/components/MarketParameters"
import { MarketStandaloneActions } from "@/components/MarketStandaloneActions"
import { MobileConnectWallet } from "@/components/MobileConnectWallet"
import { PaginatedMarketRecordsTable } from "@/components/PaginatedMarketRecordsTable"
import { ProfileSection } from "@/components/Profile/ProfileSection"
import { isVerificationAction } from "@/components/VerifiedOnly"
import { useMarketDestinations } from "@/hooks/destinations/useDestinations"
import { useDefaultedMarkets } from "@/hooks/useDefaultedMarkets"
import { useGetMarket } from "@/hooks/useGetMarket"
import { useMarketAccount } from "@/hooks/useMarketAccount"
import { useMarketMla } from "@/hooks/useMarketMla"
import { useMarketSummary } from "@/hooks/useMarketSummary"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { useNetworkGate } from "@/hooks/useNetworkGate"
import { useWagmiHydrated } from "@/hooks/useWagmiHydrated"
import { useWrapperBalances } from "@/hooks/wrapper/useWrapperBalances"
import { useWrapperForMarket } from "@/hooks/wrapper/useWrapperForMarket"
import { ROUTES } from "@/routes"
import { useAppDispatch, useAppSelector } from "@/store/hooks"
import { hideDescriptionSection } from "@/store/slices/hideMarketSectionsSlice/hideMarketSectionsSlice"
import {
  LenderMarketSections,
  setIsLender,
  setIsLoading,
  setIsVerifiedOnly,
  setDefaultSection,
  resetPageState,
  setSection,
  setDestinationsCount,
  setWithdrawalsCount,
} from "@/store/slices/lenderMarketRoutingSlice/lenderMarketRoutingSlice"
import {
  setActiveTab,
  setIsMobileOpenedState,
  WrapDebtTokenTab,
} from "@/store/slices/wrapDebtTokenFlowSlice/wrapDebtTokenFlowSlice"
import { COLORS } from "@/theme/colors"
import { isVerifiedOnlyMarket } from "@/utils/marketCapabilities"
import {
  getVerifiedOnlyMarketAction,
  LenderMarketAction,
} from "@/utils/marketOnboarding"

import { CapacityBarChart } from "./components/BarCharts/CapacityBarChart"
import { MarketActions } from "./components/MarketActions"
import { MarketSummary } from "./components/MarketSummary"
import { WrapDebtToken } from "./components/WrapDebtToken"
import { useBorrowerPenaltyWarning } from "./hooks/useBorrowerPenaltyWarning"
import { useGetLenderWithdrawals } from "./hooks/useGetLenderWithdrawals"
import {
  DefaultNoticeWrapper,
  LenderBannerWrapper,
  MarketContentColumn,
  MarketPageContainer,
  SectionContainer,
  SkeletonContainer,
  SkeletonStyle,
  StandaloneActionsDivider,
  StandaloneActionsWrapper,
} from "./style"
import {
  getEffectiveLenderRole,
  getLenderBannerState,
  resolveLenderAccessState,
  shouldShowLenderTransactions,
} from "./utils"

const AccountSectionSkeleton = () => (
  <Box sx={SkeletonContainer} flexDirection="column" gap="20px">
    <Skeleton height="36px" width="100%" sx={SkeletonStyle} />
    <Skeleton height="36px" width="100%" sx={SkeletonStyle} />
    <Skeleton height="36px" width="100%" sx={SkeletonStyle} />
  </Box>
)

export default function LenderMarketDetails({
  params: { address },
}: {
  params: { address: string }
}) {
  const theme = useTheme()
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const {
    address: walletAddress,
    isConnected,
    isConnecting,
    isReconnecting,
  } = useAccount()
  const isWalletHydrated = useWagmiHydrated()
  const isWalletReady = isWalletHydrated && !isConnecting && !isReconnecting

  const [isConnectDialogOpen, setIsConnectDialogOpen] = useState(false)
  const openConnectDialog = () => setIsConnectDialogOpen(true)
  const closeConnectDialog = () => setIsConnectDialogOpen(false)

  const searchParams = useSearchParams()
  const marketChainIdRaw = parseInt(searchParams.get("chainId") ?? "", 10)
  const marketChainId = Number.isFinite(marketChainIdRaw)
    ? marketChainIdRaw
    : undefined

  const {
    data: liveMarket,
    indexedMarket,
    apiError,
    error: liveMarketError,
    refetch: refetchLiveMarket,
  } = useGetMarket({
    address,
    chainId: marketChainId,
  })
  const market = liveMarket ?? indexedMarket
  const hasLiveMarket = !!liveMarket

  const { isWrongNetwork, isSelectionMismatch, selectedChainId } =
    useNetworkGate({
      desiredChainId: market?.chainId ?? marketChainId,
      includeAgreementStatus: false,
    })

  const {
    data: marketAccount,
    liveAccount,
    authoritativeStatus,
    refetchUpdate: refetchAccount,
  } = useMarketAccount(market)
  const {
    data: withdrawals,
    isLoadingInitial: isWithdrawalsLoading,
    isErrorInitial: isWithdrawalsError,
    refetchInitial: refetchWithdrawals,
  } = useGetLenderWithdrawals(market)
  const { data: marketSummary, isLoading: isLoadingSummary } = useMarketSummary(
    address.toLowerCase(),
    market?.chainId ?? selectedChainId,
  )
  const { shouldWarn: showBorrowerPenaltyWarning } =
    useBorrowerPenaltyWarning(market)
  const { isDefaulted, isDefaultedForDisplay, defaultedMarketsOfBorrower } =
    useDefaultedMarkets(market?.chainId ?? marketChainId)
  const defaultStatus = isDefaulted(market?.address)
  const isMarketDefaulted = defaultStatus === true
  const isDefaultStatusUnknown = defaultStatus === undefined
  // Notices use the last snapshot so they do not disappear while the status
  // refreshes; actions keep the strict status above.
  const isKnownNotDefaultedForDisplay =
    isDefaultedForDisplay(market?.address) === false
  const borrowerHasOtherDefault =
    !!market &&
    !isMarketDefaulted &&
    defaultedMarketsOfBorrower(market.borrower).some(
      (defaultedAddress) => defaultedAddress !== market.address.toLowerCase(),
    )
  const requiresBorrowerRiskAcknowledgement =
    showBorrowerPenaltyWarning || borrowerHasOtherDefault

  const hasMarketDescription =
    !!marketSummary && marketSummary?.description !== ""

  const isDifferentChain = isSelectionMismatch || isWrongNetwork

  const accessState = resolveLenderAccessState({
    authoritativeStatus,
    role: liveAccount ? getEffectiveLenderRole(liveAccount) : undefined,
  })
  const verifiedOnly = !!market && isVerifiedOnlyMarket(market)
  const verificationState = useLenderKycVerificationState(verifiedOnly)
  const canPromptVerification = verifiedOnly && isKnownNotDefaultedForDisplay
  const verificationAction =
    canPromptVerification && liveAccount
      ? getVerifiedOnlyMarketAction(
          liveAccount.depositAvailability,
          verificationState,
        )
      : undefined
  const isVerificationStateLoading =
    verifiedOnly &&
    isConnected &&
    !isDifferentChain &&
    accessState === "unauthorized" &&
    (verificationState === undefined ||
      isDefaultedForDisplay(market?.address) === undefined)
  const authorizedInMarket =
    isWalletReady &&
    isConnected &&
    !isDifferentChain &&
    accessState === "authorized"
  const isAuthorizationPending =
    !isWalletReady ||
    (isConnected && !isDifferentChain && accessState === "resolving")

  const {
    wrapper,
    hasWrapper,
    hasFactory,
    isLoading: isWrapperLoading,
    isError: isWrapperError,
    refetch: refetchWrapper,
  } = useWrapperForMarket(market)

  const {
    data: wrapperBalances,
    isLoading: isWrapperBalanceLoading,
    isError: isWrapperBalanceError,
    refetch: refetchWrapperBalances,
  } = useWrapperBalances(
    market?.chainId,
    wrapper,
    isConnected ? walletAddress : undefined,
  )
  const hasWithdrawalActivity =
    !!withdrawals.activeWithdrawal ||
    (withdrawals.expiredPendingWithdrawals?.length ?? 0) > 0
  const hasMarketPosition =
    !!liveAccount?.marketBalance.gt(0) || !!wrapperBalances?.shareBalance.gt(0)
  const showLenderTransactions =
    isWalletReady &&
    isConnected &&
    !isDifferentChain &&
    (shouldShowLenderTransactions({
      accessState,
      hasMarketPosition,
      hasWithdrawalActivity,
    }) ||
      (canPromptVerification &&
        verificationState !== undefined &&
        accessState === "unauthorized"))
  const isActivityLoading =
    isWithdrawalsLoading || isWrapperLoading || isWrapperBalanceLoading
  const isActivityError =
    isWithdrawalsError || isWrapperError || isWrapperBalanceError
  const bannerState = getLenderBannerState({
    isWalletHydrated,
    isConnected,
    isConnecting,
    isReconnecting,
    isDifferentChain,
    accessState,
    hasLenderTransactions: showLenderTransactions,
    isWithdrawalActivityLoading: isActivityLoading || isActivityError,
  })
  // Indexed identity is enough to show the shell. Account and market reads
  // independently control the dynamic sections and transaction readiness.
  const isLoading = !market
  const isTransactionsLoading =
    isAuthorizationPending ||
    (isConnected && !isDifferentChain && isActivityLoading)
  const isBarChartsLoading =
    !hasLiveMarket ||
    isAuthorizationPending ||
    !liveAccount ||
    isWithdrawalsLoading
  const isMarketActionsLoading =
    !hasLiveMarket ||
    !isWalletReady ||
    !liveAccount ||
    accessState === "resolving" ||
    accessState === "error"
  const showLenderRequestBanner =
    bannerState === "request-access" &&
    isKnownNotDefaultedForDisplay &&
    !verifiedOnly
  const mobileVerificationBannerState =
    showLenderTransactions && isVerificationAction(verificationAction)
      ? verificationAction
      : undefined
  const showLenderActionsRow =
    showLenderTransactions && !!liveAccount && !!marketAccount
  const showStandaloneActions = !isTransactionsLoading && !showLenderActionsRow
  const currentSection = useAppSelector(
    (state) => state.lenderMarketRouting.currentSection,
  )

  useEffect(() => {
    dispatch(setIsLoading(isLoading))
  }, [dispatch, isLoading])

  useEffect(() => {
    dispatch(setIsVerifiedOnly(verifiedOnly))
  }, [dispatch, verifiedOnly])

  useEffect(() => {
    dispatch(setIsLender(showLenderTransactions))
    if (
      isAuthorizationPending ||
      isVerificationStateLoading ||
      (isConnected && !isDifferentChain && isActivityLoading)
    )
      return
    dispatch(
      setDefaultSection(
        showLenderTransactions
          ? LenderMarketSections.TRANSACTIONS
          : LenderMarketSections.STATUS,
      ),
    )
  }, [
    dispatch,
    showLenderTransactions,
    isAuthorizationPending,
    isVerificationStateLoading,
    isActivityLoading,
    isConnected,
    isDifferentChain,
  ])

  const accessNotice = (
    <>
      {bannerState === "authorization-error" && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" onClick={() => refetchAccount()}>
              Retry
            </Button>
          }
        >
          Unable to load market access
        </Alert>
      )}
      {bannerState === "blocked" && (
        <Alert severity="warning">This wallet is blocked from deposits</Alert>
      )}
    </>
  )
  const activityNotice =
    isWalletReady && isConnected && !isDifferentChain && isActivityError ? (
      <Alert
        severity="error"
        action={
          <Button
            color="inherit"
            onClick={() => {
              if (isWithdrawalsError) refetchWithdrawals()
              if (isWrapperError) refetchWrapper()
              if (isWrapperBalanceError) refetchWrapperBalances()
            }}
          >
            Retry
          </Button>
        }
      >
        Unable to load lender activity
      </Alert>
    ) : null
  const marketNotice =
    !hasLiveMarket && liveMarketError ? (
      <Alert
        severity="error"
        action={
          <Button color="inherit" onClick={() => refetchLiveMarket()}>
            Retry
          </Button>
        }
      >
        Unable to load live market data
      </Alert>
    ) : null

  const ongoingCount = (
    withdrawals.activeWithdrawal ? [withdrawals.activeWithdrawal] : []
  ).flatMap((b) => b.requests).length

  const claimableCount = (withdrawals.expiredPendingWithdrawals ?? []).flatMap(
    (withdrawal) => {
      const claimableAmount = withdrawal.availableWithdrawalAmount
      return withdrawal.requests.filter((request) => {
        const amount = claimableAmount.mulDiv(
          request.scaledAmount,
          withdrawal.scaledAmount,
        )
        return amount.gt(0)
      })
    },
  ).length

  const outstandingCount = (
    withdrawals?.expiredPendingWithdrawals ?? []
  ).flatMap((b) =>
    b.requests.filter((wd) => wd.getNormalizedAmountOwed(b.batch).gt(0)),
  ).length

  const totalWithdrawalsCount = ongoingCount + claimableCount + outstandingCount

  const hasUnfulfilledWithdrawal =
    isWalletReady && isConnected && outstandingCount > 0

  const renderDefaultNotice = () => {
    if (!market) return null
    if (isMarketDefaulted)
      return (
        <LenderMarketDefaultNotice
          showUnfulfilledRequest={hasUnfulfilledWithdrawal}
        />
      )
    if (borrowerHasOtherDefault)
      return (
        <BorrowerDefaultNotice
          href={`${ROUTES.lender.profile}/${market.borrower.toLowerCase()}`}
        />
      )
    return null
  }
  const showDefaultNotice = isMarketDefaulted || borrowerHasOtherDefault
  const showPenaltyOnlyWarning =
    hasLiveMarket &&
    showBorrowerPenaltyWarning &&
    isKnownNotDefaultedForDisplay &&
    !borrowerHasOtherDefault

  useEffect(() => {
    dispatch(setWithdrawalsCount(totalWithdrawalsCount))
  }, [totalWithdrawalsCount])

  const { destinations, isPending: areDestinationsPending } =
    useMarketDestinations(market?.chainId, market?.address)

  useEffect(() => {
    dispatch(setDestinationsCount(destinations.length))
  }, [dispatch, destinations.length])

  useEffect(() => {
    if (
      !areDestinationsPending &&
      !isAuthorizationPending &&
      !(isConnected && !isDifferentChain && isActivityLoading) &&
      destinations.length === 0 &&
      currentSection === LenderMarketSections.DESTINATIONS
    ) {
      dispatch(
        setSection(
          showLenderTransactions
            ? LenderMarketSections.TRANSACTIONS
            : LenderMarketSections.STATUS,
        ),
      )
    }
  }, [
    dispatch,
    destinations.length,
    areDestinationsPending,
    currentSection,
    isAuthorizationPending,
    isConnected,
    isDifferentChain,
    isActivityLoading,
    showLenderTransactions,
  ])

  useEffect(() => {
    if (currentSection !== LenderMarketSections.WRAP_DEBT_TOKEN) {
      dispatch(setActiveTab(WrapDebtTokenTab.WRAP))
    }
  }, [currentSection])

  useEffect(
    () => () => {
      dispatch(resetPageState())
      dispatch(setActiveTab(WrapDebtTokenTab.WRAP))
    },
    [],
  )

  const isMobile = useMobileResolution()

  const { data: mla, isLoading: mlaLoading } = useMarketMla(
    market?.address,
    market?.chainId,
  )

  const [isMobileDepositOpen, setIsMobileDepositOpen] = React.useState(false)
  const [isMobileAckOpen, setIsMobileAckOpen] = React.useState(false)
  const [isMobileWithdrawalOpen, setIsMobileWithdrawalOpen] =
    React.useState(false)
  const [isMobileMLAOpen, setIsMobileMLAOpen] = React.useState(false)
  const [isMobileDescriptionOpen, setIsMobileDescriptionOpen] =
    React.useState(false)
  const [isMobileHistoryOpen, setIsMobileHistoryOpen] = React.useState(false)
  const isMobileWrapperSectionOpen = useAppSelector(
    (state) => state.wrapDebtTokenFlow.isMobileOpenedState,
  )

  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (!marketSummary || marketSummary!.description === "") {
      dispatch(hideDescriptionSection(true))
    } else {
      dispatch(hideDescriptionSection(false))
    }
  }, [marketSummary])

  useEffect(() => {
    if (!isMobile) {
      dispatch(setIsMobileOpenedState(true))
    } else {
      dispatch(setIsMobileOpenedState(false))
    }
  }, [isMobile])

  if (!mounted) return null

  if (apiError && !market)
    return (
      <Box sx={{ padding: "52px 20px 0 44px" }}>
        <Box sx={{ width: "69%" }}>
          <Typography variant="title2">
            Failed to load market data. Please try again later.
          </Typography>
        </Box>
      </Box>
    )

  if (isLoading && isMobile)
    return (
      <Box
        sx={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        <Skeleton
          sx={{
            width: "100%",
            height: "156px",
            backgroundColor: COLORS.white06,
            borderRadius: "14px",
          }}
        />

        <Skeleton
          sx={{
            width: "100%",
            height: "126px",
            backgroundColor: COLORS.white06,
            borderRadius: "14px",
          }}
        />
      </Box>
    )

  if (isLoading && !isMobile)
    return (
      <Box sx={{ padding: "52px 20px 0 44px" }}>
        <Box sx={{ width: "69%" }}>
          <Box width="100%" height="90px">
            <Skeleton
              height="20px"
              width="132px"
              sx={{ bgcolor: COLORS.athensGrey }}
            />
          </Box>
          <Box sx={SkeletonContainer}>
            <Skeleton height="82px" width="395px" sx={SkeletonStyle} />
            <Skeleton height="82px" width="395px" sx={SkeletonStyle} />
          </Box>
          <Box
            sx={SkeletonContainer}
            marginTop="56px"
            flexDirection="column"
            gap="20px"
          >
            <Skeleton height="36px" width="100%" sx={SkeletonStyle} />
            <Skeleton height="36px" width="100%" sx={SkeletonStyle} />
            <Skeleton height="36px" width="100%" sx={SkeletonStyle} />
          </Box>
        </Box>
      </Box>
    )

  if (!market)
    return (
      <Box sx={{ padding: "52px 20px 0 44px" }}>
        <Box sx={{ width: "69%" }}>
          <Typography variant="text2">
            {t("borrowerMarketDetails.noDataAvailable")}
          </Typography>
        </Box>
      </Box>
    )

  if (isMobile && isMobileAckOpen)
    return (
      <NonMlaAcknowledgementModal
        open
        marketAddress={market.address}
        marketName={market.name}
        borrowerAddress={market.borrower}
        chainId={market.chainId}
        onClose={() => setIsMobileAckOpen(false)}
        onAcknowledged={() => {
          setIsMobileAckOpen(false)
          setIsMobileDepositOpen(true)
        }}
      />
    )

  if (isMobile && isMobileDepositOpen && marketAccount)
    return (
      <DepositModal
        isMobileOpen={isMobileDepositOpen}
        setIsMobileOpen={setIsMobileDepositOpen}
        marketAccount={marketAccount}
        showBorrowerPenaltyWarning={requiresBorrowerRiskAcknowledgement}
        isMarketDefaulted={isMarketDefaulted}
        isDefaultStatusUnknown={isDefaultStatusUnknown}
      />
    )

  if (isMobile && isMobileWithdrawalOpen && marketAccount)
    return (
      <WithdrawModal
        marketAccount={marketAccount}
        wrapper={wrapper}
        hasWrapper={hasWrapper}
        isMobileOpen={isMobileWithdrawalOpen}
        setIsMobileOpen={setIsMobileWithdrawalOpen}
      />
    )

  if (isMobile && isMobileMLAOpen)
    return (
      <MobileMlaModal
        isMobileOpen={isMobileMLAOpen}
        setIsMobileOpen={setIsMobileMLAOpen}
        mla={mla}
        isLoading={mlaLoading}
      />
    )

  if (isMobile && isMobileDescriptionOpen)
    return (
      <Box>
        <MobileMarketDescriptionModal
          marketName={market?.name}
          marketSummary={marketSummary}
          isLoading={isLoadingSummary}
          setIsMobileDescriptionOpen={setIsMobileDescriptionOpen}
        />

        {marketAccount &&
          (liveAccount || isDifferentChain) &&
          !isWithdrawalsLoading &&
          (showLenderTransactions ||
            (isWalletReady && isConnected && isDifferentChain)) && (
            <MobileMarketActions
              marketAccount={marketAccount}
              withdrawals={withdrawals}
              wrapper={wrapper}
              hasWrapper={hasWrapper}
              isLiveMarketReady={!isMarketActionsLoading}
              isMarketDefaulted={isMarketDefaulted}
              isDefaultStatusUnknown={isDefaultStatusUnknown}
              isMobileWithdrawalOpen={isMobileWithdrawalOpen}
              setIsMobileDepositOpen={setIsMobileDepositOpen}
              setIsMobileAckOpen={setIsMobileAckOpen}
              setIsMobileWithdrawalOpen={setIsMobileWithdrawalOpen}
              isMLAOpen={isMobileMLAOpen}
              setIsMLAOpen={setIsMobileMLAOpen}
              verificationAction={verificationAction}
            />
          )}

        <Footer showFooter={false} />
      </Box>
    )

  if (isMobile && isMobileHistoryOpen)
    return (
      <Box sx={{ display: "flex", flexDirection: "column", flex: "1 0 auto" }}>
        <MobileMarketHistoryModal
          market={market}
          setIsMobileHistoryOpen={setIsMobileHistoryOpen}
        />

        {marketAccount &&
          (liveAccount || isDifferentChain) &&
          !isWithdrawalsLoading &&
          (showLenderTransactions ||
            (isWalletReady && isConnected && isDifferentChain)) && (
            <MobileMarketActions
              marketAccount={marketAccount}
              withdrawals={withdrawals}
              wrapper={wrapper}
              hasWrapper={hasWrapper}
              isLiveMarketReady={!isMarketActionsLoading}
              isMarketDefaulted={isMarketDefaulted}
              isDefaultStatusUnknown={isDefaultStatusUnknown}
              isMobileWithdrawalOpen={isMobileWithdrawalOpen}
              setIsMobileDepositOpen={setIsMobileDepositOpen}
              setIsMobileAckOpen={setIsMobileAckOpen}
              setIsMobileWithdrawalOpen={setIsMobileWithdrawalOpen}
              isMLAOpen={isMobileMLAOpen}
              setIsMLAOpen={setIsMobileMLAOpen}
              verificationAction={verificationAction}
            />
          )}

        <Footer showFooter={false} />
      </Box>
    )

  if (isMobile && isMobileWrapperSectionOpen)
    return (
      <>
        <WrapDebtToken
          market={market}
          wrapper={wrapper}
          hasWrapper={hasWrapper}
          hasFactory={hasFactory}
          isWrapperLoading={isWrapperLoading}
          isWrapperError={isWrapperError}
          onRetryWrapper={refetchWrapper}
          isAuthorizedLender={authorizedInMarket}
          isDifferentChain={isDifferentChain}
        />

        <Footer showFooter={false} showDivider={false} />
      </>
    )

  if (isMobile)
    return (
      <>
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: "4px",
          }}
        >
          <MarketHeader
            market={market}
            isLiveMarketReady={hasLiveMarket}
            mla={mla}
            hasMarketDescription={hasMarketDescription}
          />

          {renderDefaultNotice()}

          {showPenaltyOnlyWarning && <BorrowerPenaltyWarning />}

          {mobileVerificationBannerState && (
            <LenderKycSidebarCard
              state={
                mobileVerificationBannerState === LenderMarketAction.GetVerified
                  ? "notStarted"
                  : "pending"
              }
            />
          )}

          <Box id="depositWithdraw">
            {!isBarChartsLoading && marketAccount ? (
              <BarCharts
                marketAccount={marketAccount}
                withdrawals={withdrawals}
                isLender={showLenderTransactions}
              />
            ) : (
              (isAuthorizationPending ||
                isWithdrawalsLoading ||
                (!hasLiveMarket && !liveMarketError)) && (
                <AccountSectionSkeleton />
              )
            )}
          </Box>

          {destinations.length > 0 && (
            <Box id="destinations">
              <MarketDestinationsSection
                chainId={market.chainId}
                marketAddress={market.address}
                marketSymbol={market.marketToken.symbol}
                aprBips={market.annualInterestBips}
              />
            </Box>
          )}

          {hasMarketDescription && (
            <Box id="marketDescription">
              <MarketSummary
                marketSummary={marketSummary}
                isLoading={isLoadingSummary}
                isOpen={isMobileDescriptionOpen}
                setIsOpen={setIsMobileDescriptionOpen}
              />
            </Box>
          )}

          <Box id="status">
            <MarketParameters
              market={market}
              viewerType="lender"
              wrapper={wrapper}
              hasWrapper={hasWrapper}
            />
          </Box>

          <Box id="requests">
            <WithdrawalRequests
              withdrawals={withdrawals}
              chainId={market.chainId}
            />
          </Box>

          <Box id="marketHistory">
            <PaginatedMarketRecordsTable
              market={market}
              setIsOpen={setIsMobileHistoryOpen}
            />
          </Box>

          <Box id="mla">
            <MobileMlaAlert
              mla={mla}
              isLoading={mlaLoading}
              isMLAOpen={isMobileMLAOpen}
              setIsMLAOpen={setIsMobileMLAOpen}
            />
          </Box>

          {authorizedInMarket && (
            <WrapDebtToken
              market={market}
              wrapper={wrapper}
              hasWrapper={hasWrapper}
              hasFactory={hasFactory}
              isWrapperLoading={isWrapperLoading}
              isWrapperError={isWrapperError}
              onRetryWrapper={refetchWrapper}
              isAuthorizedLender={authorizedInMarket}
              isDifferentChain={isDifferentChain}
            />
          )}

          {bannerState === "connect" && (
            <MobileLenderBanner
              title="Connect Your Wallet"
              subtitle="Connect a wallet to deposit into this market, view your position, and manage withdrawals."
              buttonText="Connect Wallet"
              onButtonClick={openConnectDialog}
            />
          )}

          {accessNotice}
          {activityNotice}
          {marketNotice}

          {showLenderRequestBanner && (
            <MobileLenderBanner
              title="Lend through Wildcat"
              subtitle="Interested in lending through Wildcat? Click the link below to connect with this borrower!"
              buttonText="Leave a Request"
              href={`${ROUTES.lender.profile}/${market.borrower.toLowerCase()}`}
            />
          )}

          {!isConnected && (
            <MobileConnectWallet
              open={isConnectDialogOpen}
              handleClose={closeConnectDialog}
            />
          )}

          {marketAccount &&
            (liveAccount || isDifferentChain) &&
            !isWithdrawalsLoading &&
            (showLenderTransactions ||
              (isWalletReady && isConnected && isDifferentChain)) && (
              <MobileMarketActions
                marketAccount={marketAccount}
                withdrawals={withdrawals}
                wrapper={wrapper}
                hasWrapper={hasWrapper}
                isLiveMarketReady={!isMarketActionsLoading}
                isMarketDefaulted={isMarketDefaulted}
                isDefaultStatusUnknown={isDefaultStatusUnknown}
                isMobileWithdrawalOpen={isMobileWithdrawalOpen}
                setIsMobileDepositOpen={setIsMobileDepositOpen}
                setIsMobileAckOpen={setIsMobileAckOpen}
                setIsMobileWithdrawalOpen={setIsMobileWithdrawalOpen}
                isMLAOpen={isMobileMLAOpen}
                setIsMLAOpen={setIsMobileMLAOpen}
                verificationAction={verificationAction}
              />
            )}
        </Box>

        <Footer showFooter={false} />
      </>
    )

  return (
    <Box sx={MarketPageContainer(theme)}>
      <MarketHeader market={market} isLiveMarketReady={hasLiveMarket} />

      {isDifferentChain && (
        <SwitchChainAlert desiredChainId={market?.chainId} />
      )}

      <Box sx={MarketContentColumn(theme)}>
        {accessNotice}
        {activityNotice}
        {marketNotice}
        {bannerState === "connect" && (
          <Box sx={LenderBannerWrapper}>
            <LeadBanner
              title="Connect Your Wallet"
              subtitle="Connect a wallet to deposit into this market, view your position, and manage withdrawals."
              buttonText="Connect Wallet"
              buttonOnClick={openConnectDialog}
              compact
            />
          </Box>
        )}

        {showLenderRequestBanner && (
          <Box sx={LenderBannerWrapper}>
            <LeadBanner
              title="Lend through Wildcat"
              subtitle="Interested in lending through Wildcat? Click the link below to connect with this borrower!"
              buttonText="Leave a Request"
              buttonLink={{
                isExternal: false,
                url: `${
                  ROUTES.lender.profile
                }/${market.borrower.toLowerCase()}`,
              }}
            />
          </Box>
        )}

        {!isConnected && (
          <ConnectWalletDialog
            open={isConnectDialogOpen}
            handleClose={closeConnectDialog}
          />
        )}

        {showDefaultNotice && (
          <Box sx={DefaultNoticeWrapper(showStandaloneActions)}>
            {renderDefaultNotice()}
          </Box>
        )}

        {showPenaltyOnlyWarning && <BorrowerPenaltyWarning />}

        {showStandaloneActions && (
          <Box
            sx={StandaloneActionsWrapper(
              showDefaultNotice || showPenaltyOnlyWarning,
            )}
          >
            <MarketStandaloneActions market={market} />
            <Divider sx={StandaloneActionsDivider} />
          </Box>
        )}

        <Box sx={SectionContainer(theme)}>
          {currentSection === LenderMarketSections.TRANSACTIONS && (
            <Box>
              {isTransactionsLoading ? (
                <AccountSectionSkeleton />
              ) : (
                liveAccount &&
                marketAccount && (
                  <>
                    {showLenderTransactions && !isDifferentChain && (
                      <MarketActions
                        marketAccount={marketAccount}
                        withdrawals={withdrawals}
                        showBorrowerPenaltyWarning={
                          requiresBorrowerRiskAcknowledgement
                        }
                        wrapper={wrapper}
                        hasWrapper={hasWrapper}
                        isLiveMarketReady={!isMarketActionsLoading}
                        isMarketDefaulted={isMarketDefaulted}
                        isDefaultStatusUnknown={isDefaultStatusUnknown}
                        verifiedOnly={verifiedOnly}
                        verificationAction={verificationAction}
                      />
                    )}
                    <CapacityBarChart
                      marketAccount={marketAccount}
                      legendType="big"
                      isLender={showLenderTransactions}
                    />
                  </>
                )
              )}
            </Box>
          )}

          {currentSection === LenderMarketSections.STATUS && (
            <Box marginTop="12px">
              {!isBarChartsLoading && marketAccount ? (
                <>
                  <BarCharts
                    marketAccount={marketAccount}
                    withdrawals={withdrawals}
                    isLender={showLenderTransactions}
                  />
                  <Divider sx={{ margin: "40px 0 44px" }} />
                </>
              ) : (
                (isAuthorizationPending ||
                  isWithdrawalsLoading ||
                  (!hasLiveMarket && !liveMarketError)) && (
                  <AccountSectionSkeleton />
                )
              )}
              <MarketParameters
                market={market}
                viewerType="lender"
                wrapper={wrapper}
                hasWrapper={hasWrapper}
              />
            </Box>
          )}

          {currentSection === LenderMarketSections.SUMMARY && (
            <MarketSummary
              marketSummary={marketSummary}
              isLoading={isLoadingSummary}
            />
          )}

          {currentSection === LenderMarketSections.BORROWER_PROFILE && (
            <ProfileSection
              profileAddress={market.borrower as `0x${string}`}
              externalChainId={market.chainId}
            />
          )}

          {currentSection === LenderMarketSections.REQUESTS && (
            <Box marginTop="12px">
              <WithdrawalRequests
                withdrawals={withdrawals}
                chainId={market.chainId}
              />
            </Box>
          )}
          {currentSection === LenderMarketSections.MARKET_HISTORY && (
            <Box marginTop="12px">
              <PaginatedMarketRecordsTable market={market} />
            </Box>
          )}
          {currentSection === LenderMarketSections.DESTINATIONS && (
            <MarketDestinationsSection
              chainId={market.chainId}
              marketAddress={market.address}
              marketSymbol={market.marketToken.symbol}
              aprBips={market.annualInterestBips}
            />
          )}
          {currentSection === LenderMarketSections.WRAP_DEBT_TOKEN && (
            <WrapDebtToken
              market={market}
              wrapper={wrapper}
              hasWrapper={hasWrapper}
              hasFactory={hasFactory}
              isWrapperLoading={isWrapperLoading}
              isWrapperError={isWrapperError}
              onRetryWrapper={refetchWrapper}
              isAuthorizedLender={authorizedInMarket}
              isDifferentChain={isDifferentChain}
            />
          )}
        </Box>
      </Box>
    </Box>
  )
}
