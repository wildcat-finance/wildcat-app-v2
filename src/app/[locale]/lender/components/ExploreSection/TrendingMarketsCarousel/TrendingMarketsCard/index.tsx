"use client"

import { Box, SvgIcon, Tooltip, Typography } from "@mui/material"
import { type DepositStatus } from "@wildcatfi/wildcat-sdk"
import Link from "next/link"
import { useTranslation } from "react-i18next"

import {
  TrendingAssetChip,
  TrendingMarketDetails,
} from "@/app/[locale]/lender/components/ExploreSection/TrendingMarketsCarousel/TrendingMarketsCard/BorrowerBlock"
import HotRateIcon from "@/assets/icons/hotRateCard_icon.svg"
import PopularIcon from "@/assets/icons/popularCard_icon.svg"
import ProvenIcon from "@/assets/icons/provenCard_icon.svg"
import ShieldIcon from "@/assets/icons/shield_icon.svg"
import TopFundedIcon from "@/assets/icons/topFundedCard_icon.svg"
import TrendingIcon from "@/assets/icons/trendingCard_icon.svg"
import { ComposableCardFooter } from "@/components/Destinations"
import { useOpenVerificationDialog } from "@/components/VerifiedOnly"
import { useMarketHref } from "@/hooks/useMarketHref"
import { useLenderVerificationStatus } from "@/providers/lenderVerificationContext"
import { COLORS } from "@/theme/colors"
import { lh, pxToRem } from "@/theme/units"
import { formatBps } from "@/utils/formatters"
import {
  getVerifiedOnlyMarketAction,
  LenderMarketAction,
} from "@/utils/marketOnboarding"
import { getMarketStatusChip } from "@/utils/marketStatus"

import {
  CardContainerStyle,
  CardContentStyle,
  CardHeaderStyle,
  CardIconStyle,
  CardTextStyle,
  CtaAreaStyle,
  MarketContainerStyle,
  VerificationPendingCtaStyle,
  VerifiedOnlyTabStyle,
} from "./style"

export type TrendingMarketCardVariant =
  | "fastestGrowing"
  | "popular"
  | "newest"
  | "hotRate"
  | "topFunded"

const VARIANT_BADGE: Record<
  TrendingMarketCardVariant,
  {
    label: string
    context: string
    accent: string
    iconColor: string
    labelColor: string
    Icon: typeof TrendingIcon
  }
> = {
  fastestGrowing: {
    label: "Fastest Growing",
    context: "Last 7 days",
    accent: COLORS.cornflowerBlue,
    iconColor: "#B6C8FF",
    labelColor: COLORS.blueRibbon,
    Icon: TrendingIcon,
  },
  popular: {
    label: "Popular",
    context: "Last 7 days",
    accent: COLORS.caribbeanGreen,
    iconColor: COLORS.caribbeanGreen,
    labelColor: "#1A955A",
    Icon: PopularIcon,
  },
  newest: {
    label: "Newest Market",
    context: "",
    accent: "#7547F5",
    iconColor: "#7547F5",
    labelColor: "#7547F5",
    Icon: ProvenIcon,
  },
  hotRate: {
    label: "Peak APR",
    context: "",
    accent: "#F5651D",
    iconColor: "#F5651D",
    labelColor: "#D2622A",
    Icon: HotRateIcon,
  },
  topFunded: {
    label: "Top Funded",
    context: "",
    accent: "#48B5F4",
    iconColor: "#48B5F4",
    labelColor: "#238CC8",
    Icon: TopFundedIcon,
  },
}

type TrendingMarketCardProps = {
  variant: TrendingMarketCardVariant
  value: string
  /** Small colored companion stat rendered beside the value (e.g. growth rate) */
  secondaryValue?: string
  context?: string
  marketName: string
  verifiedOnly?: boolean
  depositStatus: DepositStatus
  marketAddress: string
  chainId?: number
  borrowerName: string
  borrowerAddress: string
  asset: string
  apr: number
  isRevolving?: boolean
  maxAprBips?: number
  needsVerification?: boolean
  supplied: string
  capacity: string
  suppliedPct: number
  status: ReturnType<typeof getMarketStatusChip>
  termLabel: string
  composableCount?: number
  composableExpanded?: boolean
  onToggleComposable?: () => void
  showComposableFooter?: boolean
  /** Destinations are still loading: hold the footer's space, show nothing */
  composablePending?: boolean
  composableControls?: string
}

export const TrendingMarketCard = ({
  variant,
  value,
  secondaryValue,
  context,
  marketName,
  verifiedOnly,
  depositStatus,
  marketAddress,
  chainId,
  borrowerName,
  borrowerAddress,
  asset,
  apr,
  isRevolving = false,
  maxAprBips,
  needsVerification = false,
  supplied,
  capacity,
  suppliedPct,
  status,
  termLabel,
  composableCount = 0,
  composableExpanded = false,
  onToggleComposable,
  showComposableFooter = false,
  composablePending = false,
  composableControls,
}: TrendingMarketCardProps) => {
  const { t } = useTranslation()
  const buildMarketHref = useMarketHref()
  const verification = useLenderVerificationStatus()
  const verificationAction = verifiedOnly
    ? getVerifiedOnlyMarketAction(depositStatus, verification)
    : undefined
  const openVerificationDialog = useOpenVerificationDialog()

  const getVerified =
    verificationAction === LenderMarketAction.GetVerified ||
    (verifiedOnly && !verification && needsVerification)
  const pending =
    verificationAction === LenderMarketAction.VerificationInProgress
  const marketLink = {
    component: Link,
    href: buildMarketHref(marketAddress, chainId),
  }
  const marketCta = pending ? { component: "div" as const } : marketLink
  const ctaProps = getVerified
    ? {
        component: "button" as const,
        type: "button" as const,
        onClick: openVerificationDialog,
        "aria-haspopup": "dialog" as const,
      }
    : marketCta
  let ctaLabel = t("common.labels.deposit")
  if (getVerified) ctaLabel = t("lender.kyc.markets.getVerified")
  else if (pending) ctaLabel = t("lender.kyc.markets.inProgress")
  else if (needsVerification)
    ctaLabel = t("marketList.lender.explore.getVerified")

  const ctaTextColor = pending ? COLORS.santasGrey : COLORS.white

  const badge = VARIANT_BADGE[variant]
  const badgeContext =
    context ??
    (variant === "newest"
      ? t("marketList.lender.explore.allTime")
      : badge.context)
  const growthTooltip =
    badgeContext === "Unavailable"
      ? "Recent capital activity is temporarily unavailable"
      : `Net new capital in the ${badgeContext.toLowerCase()}. The % shows growth compared to the start of that period`

  const statisticTitle = {
    fastestGrowing: "Fresh Capital",
    popular: "Lenders Joined",
    newest: "Launched",
    hotRate: "Best In Market APR",
    topFunded: "Total Value Locked",
  }[variant]

  return (
    <Box
      sx={{
        ...CardContainerStyle,
        ...(composableExpanded && {
          borderColor: { xs: COLORS.cornflowerBlue, md: COLORS.blueRibbon },
        }),
        borderTop: `1px solid ${badge.accent}`,
      }}
    >
      <Box sx={CardHeaderStyle}>
        <Box
          sx={{
            minWidth: 0,
            display: "flex",
            alignItems: "center",
            gap: "4px",
            paddingRight: "4px",
          }}
        >
          <SvgIcon
            component={badge.Icon}
            sx={{
              ...CardIconStyle,
              '& [fill="#30313E"]': { fill: badge.iconColor },
            }}
          />
          <Typography
            variant="text4Highlighted"
            sx={{
              ...CardTextStyle,
              color: badge.labelColor,
              whiteSpace: "nowrap",
            }}
          >
            {badge.label}
          </Typography>
        </Box>

        {badgeContext && (
          <Typography
            variant="text4"
            sx={{
              ...CardTextStyle,
              color: COLORS.manate,
              whiteSpace: "nowrap",
            }}
          >
            {badgeContext}
          </Typography>
        )}
      </Box>

      <Box sx={CardContentStyle}>
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            padding: "8px 6px 0",
          }}
        >
          <Typography
            variant="text3"
            sx={{
              color: COLORS.blackRock,
              opacity: 0.9,
              fontSize: pxToRem(13),
              lineHeight: lh(20, 13),
            }}
          >
            {statisticTitle}
          </Typography>
          <Tooltip
            title={variant === "fastestGrowing" ? growthTooltip : ""}
            placement="bottom-start"
            enterTouchDelay={0}
            leaveTouchDelay={4000}
          >
            <Box
              sx={{
                width: "fit-content",
                display: "flex",
                alignItems: "center",
                gap: "4px",
                ...(variant === "fastestGrowing" && { cursor: "help" }),
              }}
            >
              <Typography
                variant="mobH2SemiBold"
                sx={{
                  color: COLORS.blackRock,
                  fontSize: pxToRem(20),
                  lineHeight: lh(32, 20),
                  whiteSpace: "nowrap",
                }}
              >
                {value}
              </Typography>
              {(variant === "topFunded" || variant === "fastestGrowing") && (
                <TrendingAssetChip
                  asset={asset}
                  chainId={chainId}
                  size="value"
                />
              )}
              {secondaryValue && (
                <Typography
                  variant="text4Highlighted"
                  sx={{
                    ...CardTextStyle,
                    padding: "0 6px",
                    borderRadius: "20px",
                    backgroundColor: COLORS.lightGreen,
                    color: "#1A955A",
                    whiteSpace: "nowrap",
                  }}
                >
                  ↑{secondaryValue}
                </Typography>
              )}
            </Box>
          </Tooltip>
        </Box>

        <TrendingMarketDetails
          marketName={marketName}
          marketHref={
            verifiedOnly ? buildMarketHref(marketAddress, chainId) : undefined
          }
          borrower={borrowerName}
          borrowerAddress={borrowerAddress}
          asset={asset}
          chainId={chainId}
          suppliedPct={suppliedPct}
          supplied={supplied}
          capacity={capacity}
          status={status}
          termLabel={termLabel}
          isRevolving={isRevolving}
          currentAprBips={apr}
        />

        <Box sx={CtaAreaStyle}>
          <Box
            aria-hidden={!verifiedOnly}
            sx={{
              ...VerifiedOnlyTabStyle,
              ...(!verifiedOnly && { visibility: "hidden" }),
            }}
          >
            <SvgIcon
              viewBox="0 0 8 8"
              aria-hidden
              sx={{ width: "10px", height: "10px", flexShrink: 0 }}
            >
              <ShieldIcon />
            </SvgIcon>
            <Typography
              variant="caption"
              sx={{
                color: COLORS.ultramarineBlue,
                fontSize: pxToRem(9),
                fontWeight: 500,
                lineHeight: lh(12, 9),
                whiteSpace: "nowrap",
              }}
            >
              {t("marketList.lender.explore.verifiedOnly")}
            </Typography>
          </Box>

          <Box
            {...ctaProps}
            sx={{
              ...MarketContainerStyle,
              ...(pending && VerificationPendingCtaStyle),
            }}
          >
            <Typography
              variant="text4"
              sx={{
                ...CardTextStyle,
                color: ctaTextColor,
                opacity: 0.8,
                whiteSpace: "nowrap",
              }}
            >
              {isRevolving && maxAprBips !== undefined
                ? t("marketList.lender.explore.earnUpTo", {
                    apr: formatBps(maxAprBips),
                  })
                : `${t("marketList.lender.explore.earn")} ${formatBps(apr)}${t(
                    "marketList.lender.explore.apr",
                  )}`}
            </Typography>
            <Typography
              variant="text4Highlighted"
              sx={{
                ...CardTextStyle,
                color: ctaTextColor,
                whiteSpace: "nowrap",
              }}
            >
              {ctaLabel}
            </Typography>
          </Box>
        </Box>

        {showComposableFooter && (
          <ComposableCardFooter
            count={composableCount}
            pending={composablePending}
            expanded={composableExpanded}
            onToggle={() => onToggleComposable?.()}
            controls={composableControls}
          />
        )}
      </Box>
    </Box>
  )
}
