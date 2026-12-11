"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import * as React from "react"

import { Box, Collapse, Fade, Skeleton, Typography } from "@mui/material"
import {
  DepositStatus,
  HooksKind,
  Market,
  MarketAccount,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { useLenderMarketsContext } from "@/app/[locale]/lender/context"
import {
  RecentDepositsData,
  useRecentDeposits,
} from "@/app/[locale]/lender/hooks/useRecentDeposits"
import {
  DestinationsPanel,
  MobileDestinationsPanel,
} from "@/components/Destinations"
import { useDestinations } from "@/hooks/destinations/useDestinations"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { isStale } from "@/lib/destinations/freshness"
import { toHuman } from "@/lib/protocol-stats/format"
import { COLORS } from "@/theme/colors"
import { formatBps, formatCompactNumber, trimAddress } from "@/utils/formatters"
import {
  getDisplayLenderAprBips,
  isRevolvingAprMarket,
} from "@/utils/marketApr"
import { acceptsKycForDeposit } from "@/utils/marketCapabilities"
import { compareByCurrentAprBestInMarket } from "@/utils/marketSort"
import {
  getMarketStatusChip,
  getPenaltyBorrowers,
  isExploreVisible,
  isMarketHealthy,
} from "@/utils/marketStatus"
import { getMarketTypeChip } from "@/utils/marketType"
import { formatCompactDuration } from "@/utils/periodicWithdrawalWindow"

import { getActivityEligibleMarkets } from "./activitySelection"
import {
  TrendingMarketCard,
  TrendingMarketCardVariant,
} from "./TrendingMarketsCard"
import { useTrendingUsdPrices } from "./useTrendingUsdPrices"

const SLOT_COUNT = 5

const ZERO = BigInt(0)
const ACTIVITY_UNAVAILABLE = "Unavailable"
const ACTIVITY_UNAVAILABLE_VALUE = "—"

const formatTokenCompact = (raw: bigint, decimals: number): string =>
  formatCompactNumber(parseFloat(formatUnits(raw, decimals)))

const formatSignedTokenCompact = (raw: bigint, decimals: number): string => {
  if (raw > ZERO) return `+${formatTokenCompact(raw, decimals)}`
  if (raw < ZERO) return `-${formatTokenCompact(-raw, decimals)}`
  return "0"
}

const pickMax = <T,>(
  items: T[],
  score: (item: T) => bigint | number | undefined,
): T | undefined => {
  let best: T | undefined
  let bestScore: bigint | number | undefined
  items.forEach((item) => {
    const s = score(item)
    if (s === undefined) return
    if (bestScore === undefined) {
      best = item
      bestScore = s
      return
    }
    if (typeof s === "bigint" && typeof bestScore === "bigint") {
      if (s > bestScore) {
        best = item
        bestScore = s
      }
      return
    }
    if (typeof s === "number" && typeof bestScore === "number") {
      if (s > bestScore) {
        best = item
        bestScore = s
      }
    }
  })
  return best
}

const pickLendersWinner = (
  eligible: MarketAccount[],
  bucket: RecentDepositsData,
) =>
  pickMax(eligible, (account) => {
    const stats = bucket[account.market.address.toLowerCase()]
    return stats && stats.uniqueLenders > 0 ? stats.uniqueLenders : undefined
  })

type Slot = {
  key: string
  variant: TrendingMarketCardVariant
  account: MarketAccount
  value: string
  secondaryValue?: string
  context?: string
}

const SECONDS_IN_YEAR = BigInt(365 * 24 * 60 * 60)
const BIPS = BigInt(10_000)

// Market state is hydrated from the lens on the live refresh, but it can still
// age between polls. Project supply linearly from that block so a market that
// crosses capacity between refreshes can't win Peak APR.
export const isBelowProjectedCapacity = (
  market: Market,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean => {
  const capacity = market.maxTotalSupply.raw
  const supply = market.totalSupply.raw
  const elapsed = BigInt(
    Math.max(0, nowSeconds - market.lastInterestAccruedTimestamp),
  )
  const rateBips = BigInt(getDisplayLenderAprBips(market))
  const projectedSupply =
    supply + (supply * rateBips * elapsed) / (BIPS * SECONDS_IN_YEAR)
  return projectedSupply < capacity
}

const formatMaturityDate = (millisecondsFromNow: number) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  })
    .format(Date.now() + millisecondsFromNow)
    .replaceAll("/", ".")

const formatWithdrawalCycle = (seconds: number) => {
  const hours = Math.floor(seconds / 3600)
  return hours > 0 ? `${hours}h` : "<1h"
}

export const getTrendingMarketTermLabel = (market: Market): string => {
  const term = getMarketTypeChip(market)

  if (term.kind === HooksKind.PeriodicTerm) {
    const config = market.periodicHooksConfig
    if (config?.periodDuration && config?.withdrawalWindowDuration) {
      return `Withdrawal ${formatCompactDuration(
        config.withdrawalWindowDuration,
        1,
      )} every ${formatCompactDuration(config.periodDuration, 1)}`
    }
    return "Periodic Term"
  }
  if (term.kind === HooksKind.FixedTerm) {
    return `Fixed Term • ${formatMaturityDate(term.fixedPeriod ?? 0)}`
  }
  return `Open Term • ${formatWithdrawalCycle(market.withdrawalBatchDuration)}`
}

const formatGrowthPct = (ratio: number): string => {
  // Beyond +1000% a percentage stops being readable - show a multiplier
  if (ratio >= 10) return `${formatCompactNumber(Math.round(ratio))}x`
  const pct = ratio * 100
  return `${pct >= 10 ? Math.round(pct).toString() : pct.toFixed(1)}%`
}

const formatMarketAge = (deployedTimestamp: number): string => {
  const ageSeconds = Math.max(
    0,
    Math.floor(Date.now() / 1000) - deployedTimestamp,
  )
  const days = Math.floor(ageSeconds / 86400)
  if (days >= 1) return `${days}d ago`
  const hours = Math.floor(ageSeconds / 3600)
  return hours >= 1 ? `${hours}h ago` : "just now"
}

const useDragScroll = () => {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef({ active: false, startX: 0, scrollLeft: 0 })
  const [isScrollable, setIsScrollable] = useState(false)

  const measure = useCallback(() => {
    const el = ref.current
    if (!el) return
    setIsScrollable(el.scrollWidth > el.clientWidth)
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure])

  const onMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el || el.scrollWidth <= el.clientWidth) return
    drag.current = {
      active: true,
      startX: e.pageX - el.offsetLeft,
      scrollLeft: el.scrollLeft,
    }
    el.style.cursor = "grabbing"
    el.style.userSelect = "none"
  }, [])

  const onMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!drag.current.active || !ref.current) return
    e.preventDefault()
    const x = e.pageX - ref.current.offsetLeft
    ref.current.scrollLeft = drag.current.scrollLeft - (x - drag.current.startX)
  }, [])

  const stopDrag = useCallback(() => {
    drag.current.active = false
    if (!ref.current) return
    ref.current.style.cursor = ""
    ref.current.style.userSelect = ""
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
      e.preventDefault()
      el.scrollLeft += e.deltaY
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    // eslint-disable-next-line consistent-return
    return () => el.removeEventListener("wheel", onWheel)
  }, [])

  return {
    ref,
    isScrollable,
    measure,
    onMouseDown,
    onMouseMove,
    onMouseUp: stopDrag,
    onMouseLeave: stopDrag,
  }
}

const PEEK_SESSION_KEY = "trending-markets-peek-shown"
const PEEK_ENTER_DELAY_MS = 200
const PEEK_HOLD_MS = 400
const PEEK_DISTANCE_PX = 150

const usePeekOnFirstVisit = (
  ref: React.RefObject<HTMLDivElement | null>,
  ready: boolean,
) => {
  useEffect(() => {
    if (!ready) return undefined
    if (typeof window === "undefined") return undefined
    if (window.sessionStorage.getItem(PEEK_SESSION_KEY)) return undefined
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
      return undefined

    const el = ref.current
    if (!el) return undefined
    if (el.scrollWidth <= el.clientWidth) return undefined

    window.sessionStorage.setItem(PEEK_SESSION_KEY, "1")

    const peekDistance = Math.min(
      PEEK_DISTANCE_PX,
      el.scrollWidth - el.clientWidth,
    )
    let cancelled = false

    const cancel = () => {
      cancelled = true
    }

    const enterTimeout = window.setTimeout(() => {
      if (cancelled) return
      el.scrollTo({ left: peekDistance, behavior: "smooth" })
    }, PEEK_ENTER_DELAY_MS)

    const returnTimeout = window.setTimeout(() => {
      if (cancelled) return
      el.scrollTo({ left: 0, behavior: "smooth" })
    }, PEEK_ENTER_DELAY_MS + PEEK_HOLD_MS)

    el.addEventListener("pointerdown", cancel, { once: true })
    el.addEventListener("wheel", cancel, { once: true, passive: true })
    el.addEventListener("touchstart", cancel, { once: true, passive: true })

    return () => {
      cancel()
      window.clearTimeout(enterTimeout)
      window.clearTimeout(returnTimeout)
      el.removeEventListener("pointerdown", cancel)
      el.removeEventListener("wheel", cancel)
      el.removeEventListener("touchstart", cancel)
    }
  }, [ref, ready])
}

const TRENDING_PANEL_ID = "trending-composable-panel"

export const TrendingMarketsCarousel = () => {
  const { t } = useTranslation()
  const {
    marketAccounts,
    borrowers,
    isLoadingInitial,
    defaults,
    isVerifiedOnlyMarket,
  } = useLenderMarketsContext()
  const {
    data: recentDeposits,
    isLoading: isRecentDepositsLoading,
    isError: isRecentDepositsError,
  } = useRecentDeposits()
  const dragScroll = useDragScroll()
  const { measure: measureDragScroll } = dragScroll
  const [activeMobileSlot, setActiveMobileSlot] = useState(0)
  const mobileScrollFrame = useRef<number>()

  const handleMobileScroll = useCallback(
    (event: React.UIEvent<HTMLDivElement>) => {
      const scroller = event.currentTarget
      if (mobileScrollFrame.current !== undefined) return

      mobileScrollFrame.current = window.requestAnimationFrame(() => {
        mobileScrollFrame.current = undefined
        const viewportCenter = scroller.scrollLeft + scroller.clientWidth / 2
        const cards = Array.from(
          scroller.querySelectorAll<HTMLElement>("[data-carousel-index]"),
        )

        let closestIndex = 0
        let closestDistance = Number.POSITIVE_INFINITY
        cards.forEach((card) => {
          const distance = Math.abs(
            card.offsetLeft + card.offsetWidth / 2 - viewportCenter,
          )
          if (distance < closestDistance) {
            closestDistance = distance
            closestIndex = Number(card.dataset.carouselIndex)
          }
        })
        setActiveMobileSlot((current) =>
          current === closestIndex ? current : closestIndex,
        )
      })
    },
    [],
  )

  useEffect(
    () => () => {
      if (mobileScrollFrame.current !== undefined) {
        window.cancelAnimationFrame(mobileScrollFrame.current)
      }
    },
    [],
  )

  const scrollToMobileSlot = useCallback(
    (index: number) => {
      const scroller = dragScroll.ref.current
      const card = scroller?.querySelector<HTMLElement>(
        `[data-carousel-index="${index}"]`,
      )
      if (!scroller || !card) return
      scroller.scrollTo({
        left: card.offsetLeft - (scroller.clientWidth - card.offsetWidth) / 2,
        behavior: "smooth",
      })
    },
    [dragScroll.ref],
  )

  const { chainId } = useSelectedNetwork()
  const destinationsState = useDestinations(chainId)
  const { markets: destinationsByMarket } = destinationsState
  const [expandedSlotKey, setExpandedSlotKey] = useState<string | null>(null)
  const tokenAddresses = useMemo(
    () =>
      Array.from(
        new Set(
          marketAccounts.map((a) =>
            a.market.underlyingToken.address.toLowerCase(),
          ),
        ),
      ),
    [marketAccounts],
  )
  // Deliberately not part of the loading gate: prices can't start fetching
  // until the market catalogue lands, so waiting on them chains a third
  // request in front of first paint. They only weight the Top Funded ranking,
  // which re-sorts via the slots memo when the price map arrives.
  const { data: priceMap } = useTrendingUsdPrices(chainId, tokenAddresses)

  const slots = useMemo<Slot[]>(() => {
    const penaltyBorrowers = getPenaltyBorrowers(
      marketAccounts.map((a) => a.market),
    )

    const exploreMarkets = marketAccounts.filter(
      (a) =>
        defaults.isDefaultedForDisplay(a.market.address) === false &&
        isExploreVisible(a.market) &&
        a.market.maxTotalSupply.gt(0) &&
        !penaltyBorrowers.has(a.market.borrower.toLowerCase()) &&
        defaults.defaultedMarketsOfBorrower(a.market.borrower).length === 0,
    )
    if (exploreMarkets.length === 0) return []

    const healthyMarkets = exploreMarkets.filter(
      (account) =>
        isMarketHealthy(account.market) &&
        isBelowProjectedCapacity(account.market),
    )
    const rankableMarkets =
      healthyMarkets.length > 0 ? healthyMarkets : exploreMarkets

    const eligible = getActivityEligibleMarkets(
      rankableMarkets,
      chainId,
      Math.floor(Date.now() / 1000),
      recentDeposits.latestDepositTimestampByMarket,
    )

    const newestWinner =
      pickMax(
        rankableMarkets,
        (account) => account.market.deployedEvent?.blockTimestamp ?? 0,
      ) ?? rankableMarkets[0]
    const newestStat = newestWinner.market.deployedEvent?.blockTimestamp
      ? formatMarketAge(newestWinner.market.deployedEvent.blockTimestamp)
      : "Unknown"

    const marketUsdScore = (account: MarketAccount, raw: bigint): number => {
      const { address, decimals } = account.market.underlyingToken
      const human = toHuman(raw, decimals)
      const price = priceMap?.[address.toLowerCase()]
      return price != null ? human * price : human
    }

    // PO metric: net inflow / total debt at the start of the selected window.
    // Window-start debt is approximated as current supply minus net inflow
    // (interest accrued inside the window slightly inflates it). Markets whose
    // entire supply arrived inside the window are excluded - the ratio
    // degenerates to infinity there, and the Newest Market slot is their home.
    const growthScore = (
      account: MarketAccount,
      netInflows: Record<string, bigint>,
    ): number | undefined => {
      const net = netInflows[account.market.address.toLowerCase()]
      if (net === undefined || net <= ZERO) return undefined
      const startDebt = account.market.totalSupply.raw - net
      if (startDebt <= ZERO) return undefined
      const { decimals } = account.market.underlyingToken
      return toHuman(net, decimals) / toHuman(startDebt, decimals)
    }
    const positiveGrowthWindow = isRecentDepositsError
      ? undefined
      : [
          { days: 7, netInflows: recentDeposits.netInflow7d },
          { days: 30, netInflows: recentDeposits.netInflow30d },
          { days: 90, netInflows: recentDeposits.netInflow90d },
        ]
          .map((window) => ({
            ...window,
            winner: pickMax(eligible, (account) =>
              growthScore(account, window.netInflows),
            ),
          }))
          .find((window) => window.winner !== undefined)
    // Keep the original Fastest Growing card even when the network has no
    // positive net inflow. Ninety days is the terminal window; in that case
    // the winner is the market with the highest (possibly zero/negative) flow.
    const growthWindow =
      positiveGrowthWindow ??
      ({
        days: 90,
        netInflows: recentDeposits.netInflow90d,
        winner: pickMax(
          eligible,
          (account) =>
            recentDeposits.netInflow90d[account.market.address.toLowerCase()] ??
            ZERO,
        ),
      } as const)
    const fastestGrowingWinner = growthWindow.winner ?? eligible[0]
    const fastestGrowingRatio = isRecentDepositsError
      ? undefined
      : growthScore(fastestGrowingWinner, growthWindow.netInflows)
    const fastestGrowingStat = isRecentDepositsError
      ? ACTIVITY_UNAVAILABLE_VALUE
      : formatSignedTokenCompact(
          growthWindow.netInflows[
            fastestGrowingWinner.market.address.toLowerCase()
          ] ?? ZERO,
          fastestGrowingWinner.market.underlyingToken.decimals,
        )
    const fastestGrowingRate = fastestGrowingRatio
      ? formatGrowthPct(fastestGrowingRatio)
      : undefined

    const lenders7dWinner = isRecentDepositsError
      ? undefined
      : pickLendersWinner(eligible, recentDeposits.last7d)
    const lendersBroadWinner = isRecentDepositsError
      ? undefined
      : pickLendersWinner(eligible, recentDeposits.broad)

    // Prefer funded markets so an unused market cannot win while a funded
    // alternative exists. Fall back to the catalogue to preserve the slot.
    const fundedMarkets = eligible.filter(
      (account) => account.market.totalSupply.raw > ZERO,
    )
    const aprWinner = [
      ...(fundedMarkets.length > 0 ? fundedMarkets : eligible),
    ].sort(compareByCurrentAprBestInMarket)[0]

    const tvlWinner =
      pickMax(eligible, (account) => {
        const big = account.market.totalSupply.raw
        return marketUsdScore(account, big)
      }) ?? eligible[0]

    const tvlStat = formatTokenCompact(
      tvlWinner.market.totalSupply.raw,
      tvlWinner.market.underlyingToken.decimals,
    )

    const lendersAccount = lenders7dWinner ?? lendersBroadWinner ?? eligible[0]
    const lendersCount =
      lenders7dWinner || lendersBroadWinner
        ? (lenders7dWinner ? recentDeposits.last7d : recentDeposits.broad)[
            lendersAccount.market.address.toLowerCase()
          ]?.uniqueLenders ?? 0
        : 0

    let lendersContext = "No deposits yet"
    if (isRecentDepositsError) lendersContext = ACTIVITY_UNAVAILABLE
    else if (lenders7dWinner) lendersContext = "Last 7 days"
    else if (lendersBroadWinner) lendersContext = "Historical"

    const built: Slot[] = [
      {
        key: "fastestGrowing",
        variant: "fastestGrowing",
        account: fastestGrowingWinner,
        value: fastestGrowingStat,
        secondaryValue: fastestGrowingRate,
        context: isRecentDepositsError
          ? ACTIVITY_UNAVAILABLE
          : `Last ${growthWindow.days} days`,
      },
      {
        key: "lenders",
        variant: "popular",
        account: lendersAccount,
        value: isRecentDepositsError
          ? ACTIVITY_UNAVAILABLE_VALUE
          : lendersCount.toString(),
        context: lendersContext,
      },
      {
        key: "highestApr",
        variant: "hotRate",
        account: aprWinner,
        value: `${formatBps(getDisplayLenderAprBips(aprWinner.market))}%`,
      },
      {
        key: "newest",
        variant: "newest",
        account: newestWinner,
        value: newestStat,
      },
      {
        key: "highestTvl",
        variant: "topFunded",
        account: tvlWinner,
        value: tvlStat,
      },
    ]

    return built.slice(0, SLOT_COUNT)
  }, [
    chainId,
    marketAccounts,
    recentDeposits,
    priceMap,
    isRecentDepositsError,
    defaults,
  ])

  const isLoading =
    isLoadingInitial || isRecentDepositsLoading || !defaults.hasStatus

  const isMobile = useMobileResolution()

  useEffect(() => {
    measureDragScroll()
  }, [measureDragScroll, isLoading, isMobile, slots.length])

  useEffect(() => {
    setActiveMobileSlot((index) =>
      Math.min(index, Math.max(0, slots.length - 1)),
    )
  }, [slots.length])

  const lastMobileSlot = useRef(activeMobileSlot)
  useEffect(() => {
    if (lastMobileSlot.current === activeMobileSlot) return
    lastMobileSlot.current = activeMobileSlot
    setExpandedSlotKey(null)
  }, [activeMobileSlot])

  usePeekOnFirstVisit(
    dragScroll.ref,
    !isMobile && !isLoading && slots.length > 0,
  )

  const showComposableFooter = destinationsState.showDestinations

  const expandedSlot =
    showComposableFooter && !isLoading && expandedSlotKey !== null
      ? slots.find((slot) => slot.key === expandedSlotKey)
      : undefined
  const expandedDestinations = expandedSlot
    ? destinationsByMarket[expandedSlot.account.market.address.toLowerCase()] ??
      []
    : []

  useEffect(() => {
    if (expandedSlotKey !== null && expandedDestinations.length === 0) {
      setExpandedSlotKey(null)
    }
  }, [expandedSlotKey, expandedDestinations.length])

  const isPanelOpen = !!expandedSlot && expandedDestinations.length > 0
  const [panelSlotKey, setPanelSlotKey] = useState<string | null>(null)
  if (isPanelOpen && expandedSlotKey !== panelSlotKey) {
    setPanelSlotKey(expandedSlotKey)
  }
  const panelSlot = slots.find((slot) => slot.key === panelSlotKey)
  const panelDestinations = panelSlot
    ? destinationsByMarket[panelSlot.account.market.address.toLowerCase()] ?? []
    : []

  const closeComposablePanel = () => {
    const trigger = document.querySelector<HTMLElement>(
      `[aria-controls="${TRENDING_PANEL_ID}"][aria-expanded="true"]`,
    )
    setExpandedSlotKey(null)
    trigger?.focus()
  }

  const renderCard = (slot: Slot) => {
    const { market } = slot.account
    const borrower = (borrowers ?? []).find(
      (candidate) =>
        candidate.address.toLowerCase() === market.borrower.toLowerCase(),
    )
    const borrowerName = borrower
      ? borrower.alias || borrower.name || trimAddress(market.borrower)
      : trimAddress(market.borrower)

    const { decimals } = market.underlyingToken
    const suppliedRaw = market.totalSupply.raw
    const capacityRaw = market.maxTotalSupply.raw
    const suppliedPct =
      capacityRaw > ZERO
        ? Number((suppliedRaw * BigInt(10000)) / capacityRaw) / 100
        : 0
    const termLabel = getTrendingMarketTermLabel(market)
    const isRevolving = isRevolvingAprMarket(market)
    const displayApr = getDisplayLenderAprBips(market)
    const maxAprBips = isRevolving ? market.annualInterestBips : undefined
    const requiresVerification = acceptsKycForDeposit(market)
    const needsVerification =
      requiresVerification &&
      slot.account.depositAvailability !== DepositStatus.Ready

    return (
      <TrendingMarketCard
        variant={slot.variant}
        value={slot.value}
        secondaryValue={slot.secondaryValue}
        context={slot.context}
        marketName={market.name}
        verifiedOnly={isVerifiedOnlyMarket(market)}
        depositStatus={slot.account.depositAvailability}
        marketAddress={market.address}
        chainId={market.chainId}
        borrowerName={borrowerName}
        borrowerAddress={market.borrower}
        asset={market.underlyingToken.symbol}
        apr={displayApr}
        isRevolving={isRevolving}
        maxAprBips={maxAprBips}
        needsVerification={needsVerification}
        supplied={formatTokenCompact(suppliedRaw, decimals)}
        capacity={formatTokenCompact(capacityRaw, decimals)}
        suppliedPct={suppliedPct}
        status={getMarketStatusChip(
          market,
          defaults.isDefaultedForDisplay(market.address),
        )}
        termLabel={termLabel}
        isMobile={isMobile}
        composableCount={
          destinationsByMarket[market.address.toLowerCase()]?.length ?? 0
        }
        composableExpanded={
          showComposableFooter && expandedSlotKey === slot.key
        }
        onToggleComposable={() =>
          setExpandedSlotKey((current) =>
            current === slot.key ? null : slot.key,
          )
        }
        showComposableFooter={showComposableFooter}
        composablePending={destinationsState.isPending}
        composableControls={TRENDING_PANEL_ID}
      />
    )
  }

  if (isMobile)
    return (
      <Box sx={{ display: "flex", flexDirection: "column" }}>
        <Typography
          variant="mobH3"
          sx={{
            padding: "8px 16px 16px",
            color: COLORS.bunker,
            letterSpacing: "-0.36px",
          }}
        >
          {t("marketList.lender.explore.trendingMarkets")}
        </Typography>

        <Box
          ref={dragScroll.ref}
          onMouseDown={dragScroll.onMouseDown}
          onMouseMove={dragScroll.onMouseMove}
          onMouseUp={dragScroll.onMouseUp}
          onMouseLeave={dragScroll.onMouseLeave}
          onScroll={handleMobileScroll}
          sx={{
            position: "relative",
            display: "flex",
            gap: "4px",
            overflowX: "auto",
            "&::-webkit-scrollbar": { display: "none" },
            scrollbarWidth: "none",
            scrollSnapType: "x mandatory",
            overscrollBehaviorX: "contain",
            cursor: dragScroll.isScrollable ? "grab" : "default",
          }}
        >
          {isLoading
            ? Array.from({ length: 5 }, (_, i) => `skeleton-row-${i}`).map(
                (key, index) => (
                  <Skeleton
                    key={key}
                    height={showComposableFooter ? "313px" : "277px"}
                    sx={{
                      flex: "0 0 222px",
                      borderRadius: "12px",
                      bgcolor: COLORS.athensGrey,
                      scrollSnapAlign: "center",
                      scrollSnapStop: "always",
                      ...(index === 0 && { marginLeft: "8px" }),
                      ...(index === 4 && { marginRight: "8px" }),
                    }}
                  />
                ),
              )
            : slots.map((slot, index) => (
                <Box
                  key={slot.key}
                  data-carousel-index={index}
                  sx={{
                    flex: "0 0 222px",
                    display: "flex",
                    scrollSnapAlign: "center",
                    scrollSnapStop: "always",
                    ...(index === 0 && { marginLeft: "8px" }),
                    ...(index === slots.length - 1 && {
                      marginRight: "8px",
                    }),
                  }}
                >
                  {renderCard(slot)}
                </Box>
              ))}
        </Box>

        {!isLoading && slots.length > 1 ? (
          <Box
            role="group"
            aria-label={t("marketList.lender.explore.trendingMarketPosition")}
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "4px",
              padding: "10px 0",
            }}
          >
            {slots.map((slot, index) => {
              const isActive = index === activeMobileSlot
              return (
                <Box
                  component="button"
                  key={slot.key}
                  type="button"
                  aria-label={`Show trending market ${index + 1}`}
                  aria-current={isActive ? "true" : undefined}
                  onClick={() => scrollToMobileSlot(index)}
                  sx={{
                    width: isActive ? "12px" : "4px",
                    height: "4px",
                    flexShrink: 0,
                    padding: 0,
                    border: 0,
                    borderRadius: "2px",
                    backgroundColor: isActive ? COLORS.bunker : COLORS.iron,
                    cursor: "pointer",
                    transition: "width 160ms ease, background-color 160ms ease",
                  }}
                />
              )
            })}
          </Box>
        ) : (
          <Box sx={{ height: "24px", flexShrink: 0 }} />
        )}

        <Collapse
          in={isPanelOpen}
          timeout={250}
          onExited={() => setPanelSlotKey(null)}
          unmountOnExit
        >
          <Fade in={isPanelOpen} timeout={250}>
            <Box sx={{ padding: "0 8px 24px" }}>
              {panelSlot && panelDestinations.length > 0 && (
                <MobileDestinationsPanel
                  id={TRENDING_PANEL_ID}
                  destinations={panelDestinations}
                  stale={isStale(panelDestinations, destinationsState)}
                  marketSymbol={panelSlot.account.market.marketToken.symbol}
                  aprBips={panelSlot.account.market.annualInterestBips}
                  onClose={closeComposablePanel}
                />
              )}
            </Box>
          </Fade>
        </Collapse>
      </Box>
    )

  return (
    <Box sx={{ width: "100%", marginTop: "30px" }}>
      <Typography
        variant="title3"
        sx={{ color: COLORS.bunker, paddingLeft: "16px" }}
      >
        {t("marketList.lender.explore.trendingMarkets")}
      </Typography>

      <Box
        ref={dragScroll.ref}
        onMouseDown={dragScroll.onMouseDown}
        onMouseMove={dragScroll.onMouseMove}
        onMouseUp={dragScroll.onMouseUp}
        onMouseLeave={dragScroll.onMouseLeave}
        sx={{
          display: "flex",
          gap: "6px",
          overflowX: "auto",
          padding: "20px 0 4px",
          "&::-webkit-scrollbar": { display: "none" },
          scrollbarWidth: "none",
          cursor: dragScroll.isScrollable ? "grab" : "default",
        }}
      >
        {isLoading
          ? Array.from({ length: 5 }, (_, i) => `skeleton-row-${i}`).map(
              (key, index) => (
                <Skeleton
                  key={key}
                  height={showComposableFooter ? "323px" : "297px"}
                  sx={{
                    flex: "1 0 222px",
                    minWidth: "222px",
                    borderRadius: "12px",
                    bgcolor: COLORS.athensGrey,
                    ...(index === 0 && { marginLeft: "16px" }),
                    ...(index === 4 && { marginRight: "16px" }),
                  }}
                />
              ),
            )
          : slots.map((slot, index) => (
              <Box
                key={slot.key}
                sx={{
                  flex: "1 0 222px",
                  minWidth: "222px",
                  display: "flex",
                  ...(index === 0 && { marginLeft: "16px" }),
                  ...(index === slots.length - 1 && { marginRight: "16px" }),
                }}
              >
                {renderCard(slot)}
              </Box>
            ))}
      </Box>

      <Collapse
        in={isPanelOpen}
        timeout={250}
        onExited={() => setPanelSlotKey(null)}
        unmountOnExit
      >
        <Fade in={isPanelOpen} timeout={250}>
          <Box sx={{ padding: "4px 16px 0", marginBottom: "-4px" }}>
            {panelSlot && panelDestinations.length > 0 && (
              <Box
                id={TRENDING_PANEL_ID}
                role="region"
                aria-label={t("marketDetails.destinations.panel.heading", {
                  token: panelSlot.account.market.marketToken.symbol,
                  interpolation: { escapeValue: false },
                })}
                onKeyDown={(event) => {
                  if (event.key === "Escape") closeComposablePanel()
                }}
                sx={{
                  borderRadius: "12px",
                  boxShadow:
                    "0 4px 4px -2px rgba(153, 153, 153, 0.02), 0 10px 6px -6px rgba(153, 153, 153, 0.03), 0 50px 64px -34px rgba(153, 153, 153, 0.16)",
                }}
              >
                <DestinationsPanel
                  destinations={panelDestinations}
                  stale={isStale(panelDestinations, destinationsState)}
                  marketSymbol={panelSlot.account.market.marketToken.symbol}
                  aprBips={panelSlot.account.market.annualInterestBips}
                  closeVariant="close"
                  onClose={closeComposablePanel}
                />
              </Box>
            )}
          </Box>
        </Fade>
      </Collapse>
    </Box>
  )
}
