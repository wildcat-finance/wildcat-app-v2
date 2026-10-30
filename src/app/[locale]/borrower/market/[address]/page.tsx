"use client"

import * as React from "react"
import { useEffect, useState } from "react"

import { Box, Divider, Skeleton, Typography } from "@mui/material"
import { MarketVersion } from "@wildcatfi/wildcat-sdk"
import { useSearchParams } from "next/navigation"
import { useAccount } from "wagmi"

import { useBorrowerNameOrAddress } from "@/app/[locale]/borrower/hooks/useBorrowerNames"
import { MarketStatusChart } from "@/app/[locale]/borrower/market/[address]/components/MarketStatusChart"
import { WrapDebtToken } from "@/app/[locale]/borrower/market/[address]/components/WrapDebtToken"
import { useGetWithdrawals } from "@/app/[locale]/borrower/market/[address]/hooks/useGetWithdrawals"
import { SwitchChainAlert } from "@/app/[locale]/lender/market/[address]/components/SwitchChainAlert"
import { useMarketAnalytics } from "@/components/GlassDoor/api"
import { MarketAnalytics } from "@/components/GlassDoor/MarketAnalytics"
import { marketTypeLabels } from "@/components/GlassDoor/typeLabels"
import { MarketHeader } from "@/components/MarketHeader"
import { MarketParameters } from "@/components/MarketParameters"
import { MarketStandaloneActions } from "@/components/MarketStandaloneActions"
import { PaginatedMarketRecordsTable } from "@/components/PaginatedMarketRecordsTable"
import { useGetMarket } from "@/hooks/useGetMarket"
import { useMarketAccount } from "@/hooks/useMarketAccount"
import { useMarketMla } from "@/hooks/useMarketMla"
import { useMarketSummary } from "@/hooks/useMarketSummary"
import { useNetworkGate } from "@/hooks/useNetworkGate"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useWrapperForMarket } from "@/hooks/wrapper/useWrapperForMarket"
import { ROUTES } from "@/routes"
import { useAppDispatch } from "@/store/hooks"
import {
  hideAnalyticsSection,
  hideDescriptionSection,
} from "@/store/slices/hideMarketSectionsSlice/hideMarketSectionsSlice"
import {
  resetPageState,
  setCheckBlock,
  setWithdrawalsCount,
} from "@/store/slices/highlightSidebarSlice/highlightSidebarSlice"
import { COLORS } from "@/theme/colors"
import {
  BORROW_REPAY_SECTION,
  borrowerMarketFallbackSection,
  showBorrowRepayTab,
  STATUS_DETAILS_SECTION,
} from "@/utils/borrowerMarketSections"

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
import { LeadBanner } from "../../../../../components/LeadBanner"

export default function MarketDetails({
  params: { address },
}: {
  params: { address: string }
}) {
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
    apiError,
    apiLoading,
    isDiscoveringChainId,
  } = useGetMarket({
    address,
    chainId: marketChainId,
  })
  const { data: withdrawals } = useGetWithdrawals(market)
  const { data: marketAccount } = useMarketAccount(market)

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

  // Keep preparation and failure states reachable from the analytics section.
  const { data: analytics, isError: analyticsError } = useMarketAnalytics(
    market?.chainId,
    market?.address,
  )
  const hasAnalytics =
    analytics?.status === "ok" ||
    analytics?.status === "preparing" ||
    analyticsError
  useEffect(() => {
    dispatch(hideAnalyticsSection(!hasAnalytics))
  }, [hasAnalytics, dispatch])

  const [prevURL, setPrevURL] = useState<string | null>(null)
  const { data: marketMla, isLoading: isLoadingMarketMla } = useMarketMla(
    marketAccount?.market.address,
    marketAccount?.market.chainId,
  )
  const borrowerName = useBorrowerNameOrAddress(market?.borrower ?? "")

  const {
    wrapper,
    hasWrapper,
    hasFactory,
    isLoading: isWrapperLoading,
    isError: isWrapperError,
    refetch: refetchWrapper,
  } = useWrapperForMarket(market)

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
    if (isLoadingMarket || fallbackSection === null || !marketAccount) return
    dispatch(setCheckBlock(fallbackSection))
  }, [dispatch, fallbackSection, isLoadingMarket, marketAccount])

  if (apiError) {
    return (
      <Box sx={{ padding: "52px 20px 0 44px" }}>
        <Box sx={{ width: "69%" }}>
          <Typography variant="title2">
            Market not found or unable to load market data
          </Typography>
        </Box>
      </Box>
    )
  }

  if (isLoadingMarket || !market || !marketAccount)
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
    currentSection !== 6 &&
    market?.version === MarketVersion.V2 &&
    canBorrowAndRepay
  )
    return (
      <Box sx={{ padding: "52px 20px 0 44px" }}>
        <Box sx={{ width: "69%" }}>
          <LeadBanner
            title="Select MLA Settings"
            subtitle="Your MLA selection was not successfully uploaded. Please try again."
            buttonText="Go to MLA Settings"
            buttonOnClick={() => dispatch(setCheckBlock(5))}
          />
          {/* this gate replaces the actions row too, so its actions stand alone */}
          <Box paddingTop="12px">
            <MarketStandaloneActions market={market} />
          </Box>
        </Box>
      </Box>
    )

  return (
    <Box sx={MarketPageContainer}>
      <Box sx={MarketPageContainer}>
        <MarketHeader market={market} variant="borrower" />
        {isDifferentChain && (
          <SwitchChainAlert desiredChainId={market?.chainId} />
        )}
        <Box
          // ref={scrollContainer}
          sx={{
            width: "100%",
            overflow: "hidden",
            overflowY: "visible",
            padding: checked === 9 ? "0 44px 24px 44px" : "0 32.3% 24px 44px",
            flex: "1 1 0",
            minHeight: 0,
          }}
        >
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
              <MarketTransactions
                market={market}
                marketAccount={marketAccount}
                withdrawals={withdrawals}
                holdTheMarket={holdTheMarket}
              />
              <Divider sx={{ margin: "32px 0" }} />
              <MarketStatusChart market={market} />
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
              <MarketStatusChart market={market} />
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
              <MarketWithdrawalRequests
                marketAccount={marketAccount}
                withdrawals={withdrawals}
                isHoldingMarket={canInteract}
              />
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
          {currentSection === 5 && (
            <Box sx={SlideContentContainer} marginTop="12px">
              <MarketAuthorisedLenders
                market={market}
                marketAccount={marketAccount}
              />
            </Box>
          )}

          {currentSection === 6 && canInteract && (
            <Box sx={SlideContentContainer} marginTop="12px">
              <MarketMLA marketAccount={marketAccount} />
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
          {checked === 9 && (
            <Box
              sx={SlideContentContainer}
              marginTop="12px"
              display="flex"
              flexDirection="column"
              gap="16px"
            >
              <Typography variant="title3">Analytics</Typography>
              <MarketAnalytics
                chainId={market.chainId}
                address={market.address}
                borrowerAddress={market.borrower}
                typeLabels={marketTypeLabels(market, marketMla)}
                borrowerName={borrowerName}
              />
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  )
}
