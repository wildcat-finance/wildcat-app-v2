"use client"

import * as React from "react"
import { useEffect, useState } from "react"

import { Box, Divider, Skeleton, Typography } from "@mui/material"
import {
  getHooksFactoryAddress,
  MarketVersion,
  SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { useSearchParams } from "next/navigation"
import { useTranslation } from "react-i18next"
import { getAddress } from "viem"
import { useAccount } from "wagmi"

import { MarketStatusChart } from "@/app/[locale]/borrower/market/[address]/components/MarketStatusChart"
import { WrapDebtToken } from "@/app/[locale]/borrower/market/[address]/components/WrapDebtToken"
import { useGetWithdrawals } from "@/app/[locale]/borrower/market/[address]/hooks/useGetWithdrawals"
import { SwitchChainAlert } from "@/app/[locale]/lender/market/[address]/components/SwitchChainAlert"
import { LeadBanner } from "@/components/LeadBanner"
import {
  AccountRowsSkeleton,
  BorrowerTransactionsSkeleton,
  ChartSectionSkeleton,
} from "@/components/MarketDetailSkeletons"
import { MarketHeader } from "@/components/MarketHeader"
import { MarketParameters } from "@/components/MarketParameters"
import { MarketStandaloneActions } from "@/components/MarketStandaloneActions"
import { PaginatedMarketRecordsTable } from "@/components/PaginatedMarketRecordsTable"
import { useIdlePrefetchMarketRecords } from "@/components/PaginatedMarketRecordsTable/hooks/usePrefetchMarketRecords"
import { KycHooksAuthorization } from "@/components/RoleProviders/KycMarketAuthorization"
import { useGetMarket } from "@/hooks/useGetMarket"
import { useGetMarketAccountForBorrowerLegacy } from "@/hooks/useGetMarketAccount"
import { useMarketDetailPerformanceMark } from "@/hooks/useMarketDetailPerformance"
import { useMarketMla } from "@/hooks/useMarketMla"
import { useMarketSummary } from "@/hooks/useMarketSummary"
import { useNetworkGate } from "@/hooks/useNetworkGate"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useVerifiedOnlyMarkets } from "@/hooks/useVerifiedOnlyMarkets"
import { useWrapperForMarket } from "@/hooks/wrapper/useWrapperForMarket"
import { ROUTES } from "@/routes"
import { useAppDispatch } from "@/store/hooks"
import { hideDescriptionSection } from "@/store/slices/hideMarketSectionsSlice/hideMarketSectionsSlice"
import {
  resetPageState,
  setCheckBlock,
  setWithdrawalsCount,
} from "@/store/slices/highlightSidebarSlice/highlightSidebarSlice"
import { COLORS } from "@/theme/colors"
import {
  BORROW_REPAY_SECTION,
  LENDERS_SECTION,
  MLA_SECTION,
  borrowerMarketFallbackSection,
  showBorrowRepayTab,
  STATUS_DETAILS_SECTION,
} from "@/utils/borrowerMarketSections"
import { pageCalcHeights } from "@/utils/constants"

import { BorrowerMarketSummary } from "./components/BorrowerMarketSummary"
import { MarketAuthorisedLenders } from "./components/MarketAuthorisedLenders"
import { MarketMLA } from "./components/MarketMLA"
import { MarketTransactions } from "./components/MarketTransactions"
import { MarketWithdrawalRequests } from "./components/MarketWithdrawalRequests"
import useScrollHandler from "./hooks/useScrollHandler"
import {
  MarketPageContainer,
  SlideContentContainer,
  SkeletonContainer,
  SkeletonStyle,
} from "./style"

export default function MarketDetails({
  params: { address },
}: {
  params: { address: string }
}) {
  const { t } = useTranslation()

  const dispatch = useAppDispatch()
  const searchParams = useSearchParams()
  const marketChainIdRaw = parseInt(searchParams.get("chainId") ?? "", 10)
  const marketChainId = Number.isFinite(marketChainIdRaw)
    ? marketChainIdRaw
    : undefined

  const { chainId: targetChainId } = useSelectedNetwork()
  const {
    data: market,
    isLoading: isMarketLoading,
    error: marketError,
    apiLoading,
    isDiscoveringChainId,
    isAwaitingMarketData,
  } = useGetMarket({
    address,
    chainId: marketChainId,
  })
  const policyMarkets = React.useMemo(() => (market ? [market] : []), [market])
  const isVerifiedOnly = useVerifiedOnlyMarkets(
    market?.chainId ?? targetChainId,
    policyMarkets,
  )
  const performanceContext = {
    address: market?.address ?? address,
    chainId: market?.chainId ?? marketChainId,
    role: "borrower" as const,
  }
  useMarketDetailPerformanceMark(
    "route-mount",
    {
      address,
      chainId: marketChainId,
      role: "borrower",
    },
    true,
  )
  useIdlePrefetchMarketRecords(market)
  const { data: withdrawals, isLoadingInitial: isWithdrawalsLoading } =
    useGetWithdrawals(market)
  const { data: marketAccount, isLoadingInitial: isMarketAccountLoading } =
    useGetMarketAccountForBorrowerLegacy(market)
  useMarketDetailPerformanceMark(
    "withdrawals-ready",
    performanceContext,
    !!market && !isWithdrawalsLoading,
  )
  useMarketDetailPerformanceMark(
    "account-ready",
    performanceContext,
    !!market && !isMarketAccountLoading,
  )

  const { isWrongNetwork, isSelectionMismatch } = useNetworkGate({
    desiredChainId: market?.chainId ?? marketChainId,
    includeAgreementStatus: false,
  })
  const isDifferentChain = isWrongNetwork || isSelectionMismatch

  const { data: marketSummary, isLoading: isSummaryLoading } = useMarketSummary(
    address.toLowerCase(),
    market?.chainId ?? targetChainId,
  )
  const { address: walletAddress } = useAccount()
  const holdTheMarket =
    market?.borrower.toLowerCase() === walletAddress?.toLowerCase()
  const canInteract = holdTheMarket && !isDifferentChain
  const kycTarget =
    canInteract &&
    market?.chainId === SupportedChainId.Sepolia &&
    !market.isClosed &&
    market.hooksFactory &&
    market.hooksConfig &&
    (["standard", "revolving"] as const).some(
      (kind) =>
        getHooksFactoryAddress(market.chainId, kind).toLowerCase() ===
        market.hooksFactory?.toLowerCase(),
    )
      ? {
          hooks: getAddress(market.hooksConfig.hooksAddress),
          hooksFactory: getAddress(market.hooksFactory),
        }
      : undefined
  const { checked } = useScrollHandler()
  const canBorrowAndRepay =
    !!market &&
    showBorrowRepayTab({
      canInteract,
      isClosed: market.isClosed,
    })
  const fallbackSection = market
    ? borrowerMarketFallbackSection({
        canInteract,
        isClosed: market.isClosed,
        checked,
      })
    : null
  const currentSection = fallbackSection ?? checked

  const [prevURL, setPrevURL] = useState<string | null>(null)
  const { data: marketMla, isLoading: isLoadingMarketMla } = useMarketMla(
    market?.address,
    market?.chainId,
  )

  const {
    wrapper,
    hasWrapper,
    hasFactory,
    isLoading: isWrapperLookupLoading,
    isError: isWrapperError,
    refetch: refetchWrapper,
  } = useWrapperForMarket(market)
  const isWrapperLoading = isWrapperLookupLoading

  useEffect(() => {
    if (typeof window === "undefined") return
    setPrevURL(sessionStorage.getItem("previousPageUrl"))
  }, [])

  useEffect(() => {
    if (prevURL && prevURL.includes(ROUTES.borrower.lendersList)) {
      dispatch(setCheckBlock(4))
    }
  }, [dispatch, prevURL])

  useEffect(() => {
    if (
      (!marketSummary || marketSummary!.description === "") &&
      !holdTheMarket
    ) {
      dispatch(hideDescriptionSection(true))
    } else {
      dispatch(hideDescriptionSection(false))
    }
  }, [marketSummary, holdTheMarket, walletAddress])

  useEffect(
    () => () => {
      dispatch(resetPageState())
    },
    [],
  )

  const ongoingCount = withdrawals.activeWithdrawal?.requests.length ?? 0

  const claimableCount = withdrawals.batchesWithClaimableWithdrawals?.flatMap(
    (batch) =>
      batch.withdrawals.flatMap((withdrawal) => {
        const claimableAmount = withdrawal.availableWithdrawalAmount
        return withdrawal.requests.filter((request) => {
          const amount = claimableAmount.mulDiv(
            request.scaledAmount,
            withdrawal.scaledAmount,
          )
          return amount.gt(0)
        })
      }),
  ).length

  const outstandingCount = (
    withdrawals?.expiredPendingWithdrawals ?? []
  ).flatMap((batch) =>
    batch.requests.filter((w) => w.getNormalizedAmountOwed(batch).gt(0)),
  ).length

  const totalWithdrawalsCount = ongoingCount + claimableCount + outstandingCount

  useEffect(() => {
    dispatch(setWithdrawalsCount(totalWithdrawalsCount))
  }, [totalWithdrawalsCount])

  const isLoadingMarket = isMarketLoading || apiLoading || isDiscoveringChainId
  useEffect(() => {
    if (isLoadingMarket || fallbackSection === null) return
    dispatch(setCheckBlock(fallbackSection))
  }, [dispatch, fallbackSection, isLoadingMarket])

  if (isAwaitingMarketData) {
    return (
      <Box sx={{ padding: "32px 20px 0 44px" }}>
        <Typography
          component="p"
          role="status"
          aria-live="polite"
          variant="text3"
          color={COLORS.santasGrey}
        >
          {t("common.labels.loadingMarketDetails")}
        </Typography>
      </Box>
    )
  }

  if (marketError) {
    return (
      <Box sx={{ padding: "32px 20px 0 44px" }}>
        <Typography
          component="p"
          role="alert"
          variant="text3"
          color={COLORS.santasGrey}
        >
          {t("common.labels.unableLoadMarketDetails")}
        </Typography>
      </Box>
    )
  }

  if (isLoadingMarket || !market)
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

  if (
    !isLoadingMarketMla &&
    marketMla === null &&
    currentSection !== MLA_SECTION &&
    market?.version === MarketVersion.V2 &&
    canBorrowAndRepay
  )
    return (
      <Box sx={{ padding: "52px 20px 0 44px" }}>
        <Box sx={{ width: "69%" }}>
          <LeadBanner
            title={t("marketDetails.borrower.selectMlaSettings")}
            subtitle={t(
              "marketDetails.borrower.mlaSelectionWasNotSuccessfully",
            )}
            buttonText={t("marketDetails.borrower.goMlaSettings")}
            buttonOnClick={() => dispatch(setCheckBlock(MLA_SECTION))}
          />
          {/* this gate replaces the actions row too, so its actions stand alone */}
          <Box paddingTop="12px">
            <MarketStandaloneActions market={market} />
            {kycTarget && <KycHooksAuthorization target={kycTarget} />}
          </Box>
        </Box>
      </Box>
    )

  return (
    <Box sx={MarketPageContainer}>
      <Box sx={MarketPageContainer}>
        <MarketHeader
          market={market}
          variant="borrower"
          verifiedOnly={isVerifiedOnly(market)}
        />
        {isDifferentChain && (
          <SwitchChainAlert desiredChainId={market?.chainId} />
        )}
        <Box
          // ref={scrollContainer}
          sx={{
            width: "100%",
            overflow: "hidden",
            overflowY: "visible",
            padding: "0 32.3% 24px 44px",
            flex: "1 1 0",
            minHeight: 0,
          }}
        >
          {kycTarget && <KycHooksAuthorization target={kycTarget} />}
          {/* the actions row, with its "..." menu, is only for the market owner on
              the market's chain while the market is open; everyone else gets
              its actions standalone */}
          {!canBorrowAndRepay && (
            <Box paddingBottom="12px">
              <MarketStandaloneActions market={market} />
            </Box>
          )}
          {/* <Slide */}
          {/*  direction={direction} */}
          {/*  container={scrollContainer.current} */}
          {/*  unmountOnExit */}
          {/*  in={checked === 1} */}
          {/* > */}
          {/*  <Box sx={SlideContentContainer}> */}
          {/*    {holdTheMarket && ( */}
          {/*      <MarketTransactions */}
          {/*        market={market} */}
          {/*        marketAccount={marketAccount} */}
          {/*        holdTheMarket={holdTheMarket} */}
          {/*      /> */}
          {/*    )} */}
          {/*    {holdTheMarket && <Divider sx={{ margin: "32px 0 44px" }} />} */}
          {/*    <MarketStatusChart market={market} /> */}
          {/*  </Box> */}
          {/* </Slide> */}
          {currentSection === BORROW_REPAY_SECTION && canBorrowAndRepay && (
            <Box sx={SlideContentContainer}>
              {marketAccount && (
                <MarketTransactions
                  market={market}
                  marketAccount={marketAccount}
                  withdrawals={withdrawals}
                  holdTheMarket={holdTheMarket}
                />
              )}
              {!marketAccount && <BorrowerTransactionsSkeleton />}
              <Divider sx={{ margin: "32px 0" }} />
              {isWithdrawalsLoading ? (
                <ChartSectionSkeleton />
              ) : (
                <MarketStatusChart market={market} withdrawals={withdrawals} />
              )}
            </Box>
          )}
          {/* <Slide */}
          {/*  direction={direction} */}
          {/*  container={scrollContainer.current} */}
          {/*  unmountOnExit */}
          {/*  in={checked === 2} */}
          {/* > */}
          {/*  <Box sx={SlideContentContainer} marginTop="12px"> */}
          {/*    <MarketStatusChart market={market} /> */}
          {/*    <Divider sx={{ margin: "32px 0 44px" }} /> */}
          {/*    <MarketParameters market={market} /> */}
          {/*  </Box> */}
          {/* </Slide> */}
          {currentSection === STATUS_DETAILS_SECTION && (
            <Box sx={SlideContentContainer} marginTop="12px">
              {isWithdrawalsLoading ? (
                <ChartSectionSkeleton />
              ) : (
                <MarketStatusChart market={market} withdrawals={withdrawals} />
              )}
              <Divider sx={{ margin: "32px 0 44px" }} />
              <MarketParameters
                market={market}
                wrapper={wrapper}
                hasWrapper={hasWrapper}
                viewerType="borrower"
              />
            </Box>
          )}

          {currentSection === 3 && (
            <Box sx={SlideContentContainer} marginTop="12px">
              <BorrowerMarketSummary
                marketAddress={market.address}
                chainId={market.chainId}
                isBorrower={holdTheMarket}
                marketSummary={marketSummary}
                isLoading={isSummaryLoading}
              />
            </Box>
          )}
          {/* <Slide */}
          {/*  direction={direction} */}
          {/*  container={scrollContainer.current} */}
          {/*  unmountOnExit */}
          {/*  in={checked === 3} */}
          {/* > */}
          {/*  <Box sx={SlideContentContainer} marginTop="12px"> */}
          {/*    <MarketWithdrawalRequests marketAccount={marketAccount} /> */}
          {/*  </Box> */}
          {/* </Slide> */}
          {currentSection === 4 && (
            <Box sx={SlideContentContainer} marginTop="12px">
              {marketAccount && !isWithdrawalsLoading ? (
                <MarketWithdrawalRequests
                  marketAccount={marketAccount}
                  withdrawals={withdrawals}
                  isHoldingMarket={canInteract}
                />
              ) : (
                <AccountRowsSkeleton />
              )}
            </Box>
          )}
          {/* <Slide */}
          {/*  direction={direction} */}
          {/*  container={scrollContainer.current} */}
          {/*  unmountOnExit */}
          {/*  in={checked === 4} */}
          {/* > */}
          {/*  <Box sx={SlideContentContainer} marginTop="12px"> */}
          {/*    <MarketAuthorisedLenders market={market} /> */}
          {/*  </Box> */}
          {/* </Slide> */}
          {currentSection === LENDERS_SECTION && (
            <Box sx={SlideContentContainer} marginTop="12px">
              <MarketAuthorisedLenders
                market={market}
                marketAccount={marketAccount}
              />
            </Box>
          )}

          {currentSection === MLA_SECTION && canInteract && marketAccount && (
            <Box sx={SlideContentContainer} marginTop="12px">
              <MarketMLA marketAccount={marketAccount} />
            </Box>
          )}
          {currentSection === MLA_SECTION && canInteract && !marketAccount && (
            <Box sx={SlideContentContainer} marginTop="12px">
              <AccountRowsSkeleton />
            </Box>
          )}
          {currentSection === 7 && (
            <Box sx={SlideContentContainer} marginTop="12px">
              <PaginatedMarketRecordsTable market={market} />
            </Box>
          )}
          {currentSection === 8 && (
            <Box sx={SlideContentContainer} marginTop="4px">
              <WrapDebtToken
                market={market}
                wrapper={wrapper}
                hasWrapper={hasWrapper}
                hasFactory={hasFactory}
                isWrapperLoading={isWrapperLoading}
                isWrapperError={isWrapperError}
                onRetryWrapper={refetchWrapper}
              />
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  )
}
