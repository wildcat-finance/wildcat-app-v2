"use client"

import { useMemo, useState } from "react"
import * as React from "react"

import { Box, Skeleton, Typography } from "@mui/material"
import { MarketAccount, TokenAmount } from "@wildcatfi/wildcat-sdk"
import Link from "next/link"

import { BorrowerWithName } from "@/app/[locale]/borrower/hooks/useBorrowerNames"
import { rankMarketsByActivity } from "@/app/[locale]/lender/components/ExploreSection/ExploreMarketsTable/activityRanking"
import { LenderMarketsDefaults } from "@/app/[locale]/lender/context"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { COLORS } from "@/theme/colors"
import {
  buildMarketHref,
  formatBps,
  formatCompactNumber,
  formatSecsToHours,
  trimAddress,
} from "@/utils/formatters"
import { getMarketTotalDebt } from "@/utils/marketDebt"
import {
  getKnownMarketOnboardingMode,
  MarketOnboardingByAddress,
  MarketOnboardingMode,
} from "@/utils/marketOnboarding"
import {
  compareByHighestYield,
  compareByMostFunded,
  compareByShortestCycle,
} from "@/utils/marketSort"
import { getPenaltyBorrowers, isExploreVisible } from "@/utils/marketStatus"

const SORT_OPTIONS = ["Most Funded", "Highest Yield", "Shortest Cycle"] as const
type SortOption = (typeof SORT_OPTIONS)[number]

const BADGE_STYLES = [
  { bgcolor: "rgba(40, 202, 124, 0.13)", color: "#1A955A" },
  { bgcolor: "rgba(62, 104, 255, 0.10)", color: "#3D68FF" },
  { bgcolor: COLORS.whiteSmoke, color: COLORS.blackRock07 },
] as const

const formatAmount = (amount: TokenAmount, usdPrice?: number): string => {
  const value = parseFloat(amount.format(amount.decimals))
  if (usdPrice === undefined) {
    return `${formatCompactNumber(value)} ${amount.symbol}`
  }
  return `$${formatCompactNumber(value * usdPrice)}`
}

type MarketCardData = {
  id: string
  chainId?: number
  name: string
  borrower: string | undefined
  borrowerAddress: string | undefined
  asset: string
  apr: number
  supplied: string
  capacity: string
  badgeBgcolor: string
  badgeColor: string
  badgeText: string
  isMobile?: boolean
}

const MarketCard = ({
  id,
  chainId,
  name,
  borrower,
  borrowerAddress,
  asset,
  apr,
  supplied,
  capacity,
  badgeBgcolor,
  badgeColor,
  badgeText,
  isMobile,
}: MarketCardData) => (
  <Box
    sx={{
      position: "relative",
      pt: "44px",
      height: "100%",
      display: "flex",
      flexDirection: "column",
    }}
  >
    <Box
      sx={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 1,
        bgcolor: badgeBgcolor,
        borderRadius: "20px",
        px: "24px",
        py: "8px",
        display: "flex",
        alignItems: "flex-start",
      }}
    >
      <Typography
        sx={{
          color: badgeColor,
          fontSize: "16px",
          fontWeight: 500,
          lineHeight: "32px",
        }}
      >
        {badgeText}
      </Typography>
    </Box>

    <Box
      sx={{
        position: "relative",
        zIndex: 2,
        flex: 1,
        bgcolor: COLORS.white,
        border: `1px solid ${COLORS.whiteLilac}`,
        borderRadius: "20px",
        p: isMobile ? "16px" : "24px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: "8px",
      }}
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: "10px",
          }}
        >
          <Typography
            sx={{
              fontSize: "18px",
              fontWeight: 600,
              lineHeight: isMobile ? "24px" : "28px",
              letterSpacing: "0",
            }}
          >
            {name}
          </Typography>

          <Box sx={{ display: "flex", gap: "4px", flexShrink: 0 }}>
            <Box
              sx={{
                bgcolor: COLORS.whiteSmoke,
                borderRadius: "20px",
                px: "8px",
                py: "2px",
                display: "flex",
                alignItems: "center",
              }}
            >
              <Typography
                sx={{
                  color: COLORS.blackRock,
                  fontSize: isMobile ? "14px" : "16px",
                  fontWeight: 500,
                  lineHeight: "24px",
                }}
              >
                {asset}
              </Typography>
            </Box>
            <Box
              sx={{
                bgcolor: COLORS.whiteSmoke,
                borderRadius: "20px",
                px: "8px",
                py: "2px",
                display: "flex",
                alignItems: "center",
              }}
            >
              <Typography
                sx={{
                  color: COLORS.blackRock,
                  fontSize: isMobile ? "14px" : "16px",
                  fontWeight: 500,
                  lineHeight: "24px",
                }}
              >
                {formatBps(apr)}% APR
              </Typography>
            </Box>
          </Box>
        </Box>

        {borrowerAddress && (
          <Box
            sx={{
              width: "fit-content",
              display: "flex",
              p: "0 8px 0 4px",
              borderRadius: "12px",
              alignItems: "flex-start",
              gap: "6px",
              bgcolor: COLORS.whiteSmoke,
            }}
          >
            <Box
              sx={{
                width: "16px",
                height: "16px",
                borderRadius: "50%",
                bgcolor: "#4CA6D9",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flex: "0 0 auto",
                mt: "4px",
              }}
            >
              <Typography
                sx={{
                  fontSize: "8px",
                  color: COLORS.white,
                  textAlign: "center",
                }}
              >
                {borrower?.startsWith("0") ? "W" : borrower?.trim()?.[0]}
              </Typography>
            </Box>
            <Typography
              sx={{
                fontSize: isMobile ? "14px" : "16px",
                fontWeight: 500,
                lineHeight: "24px",
              }}
            >
              {borrower}
            </Typography>
          </Box>
        )}
      </Box>

      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          pt: "20px",
        }}
      >
        <Typography
          sx={{
            color: "#858593",
            fontSize: isMobile ? "14px" : "16px",
            fontWeight: 500,
            lineHeight: "24px",
          }}
        >
          {supplied} / {capacity} supplied
        </Typography>

        <Box
          component={Link}
          target="_blank"
          rel="noopener noreferrer"
          prefetch={false}
          href={buildMarketHref(id, chainId)}
          sx={{
            bgcolor: "#121212",
            borderRadius: "12px",
            px: "20px",
            py: "12px",
            textDecoration: "none",
            display: "flex",
            alignItems: "center",
            flexShrink: 0,
          }}
        >
          <Typography
            variant="text1"
            sx={{
              color: COLORS.white,
              fontWeight: 600,
              whiteSpace: "nowrap",
              fontSize: isMobile ? "12px" : "16px",
            }}
          >
            Go to market
          </Typography>
        </Box>
      </Box>
    </Box>
  </Box>
)

type TopMarketsSectionProps = {
  accounts: MarketAccount[]
  onboardingByMarket: MarketOnboardingByAddress
  borrowers: BorrowerWithName[] | undefined
  usdPrices: Record<string, number> | undefined
  defaults: Pick<
    LenderMarketsDefaults,
    "isDefaultedForDisplay" | "defaultedMarketsOfBorrower"
  >
  isLoading: boolean
  isError: boolean
}

const compareMarkets = (
  sortMode: SortOption,
  usdPrices: Record<string, number> | undefined,
) => {
  if (sortMode === "Highest Yield") return compareByHighestYield
  if (sortMode === "Shortest Cycle") return compareByShortestCycle
  return compareByMostFunded(usdPrices)
}

export const TopMarketsSection = ({
  accounts,
  onboardingByMarket,
  borrowers,
  usdPrices,
  defaults,
  isLoading,
  isError,
}: TopMarketsSectionProps) => {
  const isMobile = useMobileResolution()
  const [sortMode, setSortMode] = useState<SortOption>("Most Funded")

  const topMarkets = useMemo(() => {
    const penaltyBorrowers = getPenaltyBorrowers(accounts.map((a) => a.market))

    const eligible = accounts.filter(
      ({ market }) =>
        defaults.isDefaultedForDisplay(market.address) === false &&
        isExploreVisible(market) &&
        !penaltyBorrowers.has(market.borrower.toLowerCase()) &&
        defaults.defaultedMarketsOfBorrower(market.borrower).length === 0 &&
        getKnownMarketOnboardingMode(
          market.version,
          market.address,
          onboardingByMarket,
        ) === MarketOnboardingMode.SelfOnboard,
    )

    const sorted = rankMarketsByActivity(
      eligible,
      false,
      Math.floor(Date.now() / 1000),
      compareMarkets(sortMode, usdPrices),
    )

    return sorted.slice(0, 3).map((account, index): MarketCardData => {
      const { market } = account
      const usdPrice = usdPrices?.[market.underlyingToken.address.toLowerCase()]
      const supplied = formatAmount(getMarketTotalDebt(market), usdPrice)
      const borrowerProfile = (borrowers ?? []).find(
        (b) => b.address.toLowerCase() === market.borrower.toLowerCase(),
      )

      let badgeText = `Top ${index + 1}: ${formatBps(
        market.annualInterestBips,
      )}% APR`
      if (sortMode === "Most Funded") {
        badgeText = `Top ${index + 1}: ${supplied} funded`
      }
      if (sortMode === "Shortest Cycle") {
        badgeText = `Top ${index + 1}: ${formatSecsToHours(
          market.withdrawalBatchDuration,
          true,
        )} cycle`
      }

      return {
        id: market.address,
        chainId: market.chainId,
        name: market.name,
        borrower: borrowerProfile
          ? borrowerProfile.alias || borrowerProfile.name
          : trimAddress(market.borrower),
        borrowerAddress: market.borrower,
        asset: market.underlyingToken.symbol,
        apr: market.annualInterestBips,
        supplied,
        capacity: formatAmount(
          market.underlyingToken.getAmount(market.maxTotalSupply.raw),
          usdPrice,
        ),
        badgeBgcolor: BADGE_STYLES[index].bgcolor,
        badgeColor: BADGE_STYLES[index].color,
        badgeText,
      }
    })
  }, [accounts, onboardingByMarket, borrowers, usdPrices, defaults, sortMode])

  return (
    <Box sx={{ width: "100%", bgcolor: COLORS.white }}>
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          mb: "53px",
        }}
      >
        <Box
          sx={{
            width: "100%",
            display: "flex",
            gap: "4px",
            justifyContent: isMobile ? "flex-start" : "center",
            alignItems: "center",
            px: "16px",
          }}
        >
          {SORT_OPTIONS.map((option) => (
            <Box
              key={option}
              component="button"
              type="button"
              aria-pressed={sortMode === option}
              onClick={() => setSortMode(option)}
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                px: "16px",
                py: isMobile ? "6px" : "8px",
                border: "none",
                font: "inherit",
                borderRadius: "20px",
                bgcolor: sortMode === option ? "#4971FF" : "transparent",
                cursor: "pointer",
              }}
            >
              <Typography
                variant="text1"
                sx={{
                  fontSize: isMobile ? "12px" : "16px",
                  color: sortMode === option ? COLORS.white : COLORS.blackRock,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                }}
              >
                {option}
              </Typography>
            </Box>
          ))}
        </Box>
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" },
          gap: "18px",
          px: { xs: "16px", md: "80px" },
        }}
      >
        {isLoading
          ? [0, 1, 2].map((i) => (
              <Box
                key={i}
                sx={{ display: "flex", flexDirection: "column", gap: "8px" }}
              >
                <Skeleton
                  variant="rectangular"
                  sx={{ height: "258px", borderRadius: "20px" }}
                />
              </Box>
            ))
          : topMarkets.map((market) => (
              <MarketCard key={market.id} {...market} isMobile={isMobile} />
            ))}
      </Box>

      {!isLoading && topMarkets.length === 0 && (
        <Typography
          sx={{
            textAlign: "center",
            color: COLORS.blackRock07,
            fontSize: "16px",
            px: "16px",
          }}
        >
          {isError
            ? "Top markets are temporarily unavailable."
            : "No markets are open for deposits right now."}
        </Typography>
      )}

      <Box
        component={Link}
        target="_blank"
        rel="noopener noreferrer"
        prefetch={false}
        href="/lender"
        sx={{
          mt: "24px",
          mx: "auto",
          width: "fit-content",
          bgcolor: COLORS.whiteSmoke,
          borderRadius: "12px",
          px: "20px",
          py: "12px",
          textDecoration: "none",
          display: "flex",
          alignItems: "center",
        }}
      >
        <Typography
          variant="text1"
          sx={{ color: COLORS.blackRock, fontWeight: 600 }}
        >
          See all markets
        </Typography>
      </Box>
    </Box>
  )
}
