import * as React from "react"

import {
  Box,
  Button,
  Skeleton,
  SvgIcon,
  Tooltip,
  Typography,
  useTheme,
} from "@mui/material"
import { HooksKind } from "@wildcatfi/wildcat-sdk"
import humanizeDuration from "humanize-duration"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTranslation } from "react-i18next"

import { useGetBorrowerProfile } from "@/app/[locale]/lender/profile/hooks/useGetBorrowerProfile"
import Avatar from "@/assets/icons/avatar_icon.svg"
import BorrowAndRepayIcon from "@/assets/icons/borrowAndRepay_icon.svg"
import DocsIcon from "@/assets/icons/docs_icon.svg"
import StatusAndDetailsIcon from "@/assets/icons/statusAndDetails_icon.svg"
import SummaryIcon from "@/assets/icons/summary_icon.svg"
import WithdrawalAndRequestsIcon from "@/assets/icons/withdrawalAndRequests_icon.svg"
import { MarketStatusChip } from "@/components/@extended/MarketStatusChip"
import {
  BorrowerProfileChip,
  DefaultedBorrowerBadge,
} from "@/components/BorrowerProfileChip"
import { MarketCycleChip } from "@/components/MarketCycleChip"
import { MobileMoreButton } from "@/components/Mobile/MobileMoreButton"
import { VerifiedOnlyChip } from "@/components/VerifiedOnly"
import { useDefaultedMarkets } from "@/hooks/useDefaultedMarkets"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { ROUTES } from "@/routes"
import { COLORS } from "@/theme/colors"
import { lh, pxToRem } from "@/theme/units"
import { buildBorrowerProfileHref, trimAddress } from "@/utils/formatters"
import {
  getConfiguredAprLabelKey,
  getMarketAprDisplayBips,
  isRevolvingAprMarket,
} from "@/utils/marketApr"
import { getMarketStatusChip, MarketStatus } from "@/utils/marketStatus"
import { getMarketTypeChip } from "@/utils/marketType"
import { isBorrowerContextPath } from "@/utils/profileRoutes"

import { MarketHeaderProps } from "./interface"
import {
  MarketHeaderDetailsRow,
  MarketHeaderInfoContainer,
  MarketHeaderStatusContainer,
  MarketHeaderStatusRow,
  MarketHeaderTitleRow,
  MarketHeaderUpperContainer,
} from "./style"

const headerSeparator = "・"

export const MarketHeader = ({
  market,
  mla,
  hasMarketDescription,
  isLiveMarketReady = true,
  variant = "lender",
  verifiedOnly = false,
}: MarketHeaderProps) => {
  const { t } = useTranslation()

  const theme = useTheme()
  const isMobile = useMobileResolution()
  const pathname = usePathname()

  const [remainingTime, setRemainingTime] = React.useState<string>("")

  React.useEffect(() => {
    const cycleEnd = market.pendingWithdrawalExpiry

    if (!isLiveMarketReady || !cycleEnd) {
      setRemainingTime("")
      return undefined
    }

    const updateRemainingTime = () => {
      const now = Math.floor(Date.now() / 1000)
      const timeLeft = cycleEnd - now
      if (timeLeft > 0) {
        setRemainingTime(
          humanizeDuration(timeLeft * 1000, {
            round: true,
            largest: 1,
            units: ["h", "m", "s"],
          }),
        )
      } else {
        setRemainingTime("")
      }
    }

    updateRemainingTime()

    const intervalId = setInterval(updateRemainingTime, 1000)

    return () => clearInterval(intervalId)
  }, [market.pendingWithdrawalExpiry, isLiveMarketReady])

  // The header only displays status, so it reads the last snapshot rather
  // than dropping to a skeleton each time the status refreshes.
  const { isDefaultedForDisplay, defaultedMarketsOfBorrower } =
    useDefaultedMarkets(market.chainId)
  const borrowerDefaultsCount = defaultedMarketsOfBorrower(
    market.borrower,
  ).length

  const defaultStatus = isDefaultedForDisplay(market.address)
  const marketStatus =
    isLiveMarketReady && defaultStatus !== undefined
      ? getMarketStatusChip(market, defaultStatus)
      : undefined
  const isStatusDefaulted = marketStatus?.status === MarketStatus.DEFAULTED
  const shouldShowCycleChip =
    !!marketStatus && Boolean(remainingTime) && !market.isClosed

  const isBorrowerView = variant === "borrower"
  const penaltyDays = Math.floor(marketStatus?.penaltyPeriod ?? 0)
  const termKind = getMarketTypeChip(market).kind
  const termLabelKey = {
    [HooksKind.PeriodicTerm]: "marketParameters.marketTypeChip.PeriodicTerm",
    [HooksKind.FixedTerm]: "marketDetails.header.fixedTerm",
    [HooksKind.OpenTerm]: "marketDetails.header.openTerm",
    [HooksKind.Unknown]: "marketDetails.header.openTerm",
  }[termKind]
  const baseApr = (market.annualInterestBips / 100).toFixed(2)
  const isRevolving = isRevolvingAprMarket(market)
  const aprDisplay = getMarketAprDisplayBips(market)
  const currentLenderApr = (
    aprDisplay.currentEffectiveLenderAprBips / 100
  ).toFixed(2)
  const commitmentApr =
    aprDisplay.commitmentAprBips !== undefined
      ? (aprDisplay.commitmentAprBips / 100).toFixed(2)
      : undefined
  const drawApr = (aprDisplay.configuredAprBips / 100).toFixed(2)

  const statusChips = marketStatus ? (
    <>
      <MarketStatusChip
        status={marketStatus}
        variant="filled"
        periodLayout="inline"
        headerPill
      />
      {shouldShowCycleChip && (
        <MarketCycleChip status={marketStatus.status} time={remainingTime} />
      )}
    </>
  ) : (
    <Skeleton
      variant="rounded"
      width={190}
      height={16}
      aria-label={t("marketDetails.header.loadingStatus")}
    />
  )

  const { data: profileData } = useGetBorrowerProfile(
    market.chainId,
    market.borrower as `0x${string}`,
  )

  const getBorrowerName = () => {
    if (profileData) {
      return profileData.alias ?? profileData.name
    }

    return trimAddress(market.borrower)
  }

  if (isMobile)
    return (
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          backgroundColor: COLORS.white,
          borderRadius: "14px",
          padding: "12px 16px",
        }}
      >
        <Box sx={MarketHeaderStatusContainer(theme)}>
          {statusChips}
          {verifiedOnly && <VerifiedOnlyChip size="mobile" />}
        </Box>

        <Box
          sx={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
            alignItems: "flex-start",
            marginBottom: "20px",
          }}
        >
          <Box
            sx={{
              width: "100%",
              display: "flex",
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: "8px",
            }}
          >
            <Typography
              variant="mobH3"
              sx={{
                flex: 1,
                minWidth: 0,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
                wordBreak: "break-word",
              }}
            >
              {market.name}
            </Typography>

            <MobileMoreButton market={market} />
          </Box>

          <Box
            sx={{
              display: "flex",
              flexWrap: "wrap",
              gap: "6px 8px",
              alignItems: "center",
              marginTop: "2px",
            }}
          >
            <Link
              href={buildBorrowerProfileHref(
                market.borrower,
                market.chainId,
                isBorrowerContextPath(pathname) ? "borrower" : undefined,
              )}
              style={{ display: "flex", textDecoration: "none" }}
            >
              <Box
                sx={{
                  display: "flex",
                  gap: "6px",
                  alignItems: "center",
                  padding: "2px 10px 2px 4px",
                  borderRadius: "12px",
                  bgcolor: COLORS.whiteSmoke,
                }}
              >
                {profileData ? (
                  <Box
                    sx={{
                      width: "16px",
                      height: "16px",
                      borderRadius: "50%",
                      bgcolor: "#4CA6D9",

                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Typography
                      variant="mobText4"
                      sx={{
                        fontSize: "8px",
                        lineHeight: "8px",
                        color: COLORS.white,
                      }}
                    >
                      {String(getBorrowerName())[0]}
                    </Typography>
                  </Box>
                ) : (
                  <SvgIcon
                    sx={{
                      fontSize: "16px",
                      "& circle": { fill: "#4CA6D9", opacity: 1 },
                      "& path": { fill: COLORS.white },
                    }}
                  >
                    <Avatar />
                  </SvgIcon>
                )}

                <Typography variant="mobText3">{getBorrowerName()}</Typography>

                {borrowerDefaultsCount > 0 && (
                  <>
                    <Typography variant="caption" color={COLORS.greySuit}>
                      |
                    </Typography>
                    <DefaultedBorrowerBadge count={borrowerDefaultsCount} />
                  </>
                )}
              </Box>
            </Link>

            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                padding: "2px 8px",
                borderRadius: "12px",
                bgcolor: COLORS.whiteSmoke,
              }}
            >
              <Typography variant="mobText3">
                {market.underlyingToken.symbol}
              </Typography>
            </Box>
          </Box>

          {(isRevolving || Boolean(market.periodicHooksConfig)) && (
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "4px",
              }}
            >
              <Typography variant="mobText3" color={COLORS.blackRock}>
                {t(termLabelKey)}
              </Typography>
              <Typography variant="mobText3" color={COLORS.manate} aria-hidden>
                {headerSeparator}
              </Typography>
              <Typography variant="mobText3" color={COLORS.blackRock}>
                {isRevolving
                  ? t("marketDetails.header.currentApr")
                  : t(getConfiguredAprLabelKey(market))}
              </Typography>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  padding: "1px 6px",
                  borderRadius: "12px",
                  bgcolor: COLORS.athensGrey,
                }}
              >
                <Typography
                  variant="mobText3"
                  sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}
                >
                  {isRevolving ? currentLenderApr : baseApr}%
                </Typography>
              </Box>
            </Box>
          )}
        </Box>

        <Box
          sx={{
            display: "flex",
            width: "100%",
            overflowX: "auto",
            whiteSpace: "nowrap",
            gap: "6px",
          }}
        >
          {!isBorrowerView && (
            <Button
              variant="text"
              size="small"
              sx={{
                minWidth: "fit-content",
                padding: "6px 10px",
                flexShrink: 0,
                fontSize: 12,
                fontWeight: 500,
                lineHeight: "20px",
                borderRadius: "8px",
                gap: "6px",
                color: COLORS.ultramarineBlue,
                backgroundColor: COLORS.glitter,
                "&:hover": {
                  backgroundColor: COLORS.glitter,
                  color: COLORS.ultramarineBlue,
                },
              }}
              component="a"
              href="#depositWithdraw"
            >
              <SvgIcon
                sx={{
                  fontSize: "14px",
                  "& path": { fill: COLORS.ultramarineBlue },
                }}
              >
                <BorrowAndRepayIcon />
              </SvgIcon>
              {t("marketDetails.lender.sidebar.actions")}
            </Button>
          )}
          <Button
            variant="text"
            size="small"
            sx={{
              minWidth: "fit-content",
              padding: "6px 10px",
              flexShrink: 0,
              fontSize: 12,
              fontWeight: 500,
              lineHeight: "20px",
              borderRadius: "8px",
              gap: "6px",
              color: COLORS.blackRock,
              backgroundColor: COLORS.hintOfRed,
            }}
            component="a"
            href="#status"
          >
            <SvgIcon
              sx={{
                fontSize: "14px",
                "& path": { fill: COLORS.blackRock },
              }}
            >
              <StatusAndDetailsIcon />
            </SvgIcon>
            {t("common.fields.status")}
          </Button>
          {hasMarketDescription && (
            <Button
              variant="text"
              size="small"
              sx={{
                minWidth: "fit-content",
                padding: "6px 10px",
                flexShrink: 0,
                fontSize: 12,
                fontWeight: 500,
                lineHeight: "20px",
                borderRadius: "8px",
                gap: "6px",
                color: COLORS.blackRock,
                backgroundColor: COLORS.hintOfRed,
              }}
              component="a"
              href="#marketDescription"
            >
              <SvgIcon
                sx={{
                  fontSize: "14px",
                  "& path": { fill: COLORS.blackRock },
                }}
              >
                <SummaryIcon />
              </SvgIcon>
              {t("common.fields.marketDescription")}
            </Button>
          )}
          <Button
            variant="text"
            size="small"
            sx={{
              minWidth: "fit-content",
              padding: "6px 10px",
              flexShrink: 0,
              fontSize: 12,
              fontWeight: 500,
              lineHeight: "20px",
              borderRadius: "8px",
              gap: "6px",
              color: COLORS.blackRock,
              backgroundColor: COLORS.hintOfRed,
            }}
            component="a"
            href="#requests"
          >
            <SvgIcon
              sx={{
                fontSize: "14px",
                "& path": { fill: COLORS.blackRock },
              }}
            >
              <WithdrawalAndRequestsIcon />
            </SvgIcon>
            {t("nav.withdrawalRequests")}
          </Button>
          {mla && !("noMLA" in mla) && (
            <Button
              variant="text"
              size="small"
              sx={{
                minWidth: "fit-content",
                padding: "6px 10px",
                flexShrink: 0,
                fontSize: 12,
                fontWeight: 500,
                lineHeight: "20px",
                borderRadius: "8px",
                gap: "6px",
                color: COLORS.blackRock,
                backgroundColor: COLORS.hintOfRed,
              }}
              component="a"
              href="#mla"
            >
              <SvgIcon
                sx={{
                  fontSize: "14px",
                  "& path": { fill: COLORS.blackRock },
                }}
              >
                <DocsIcon />
              </SvgIcon>
              MLA
            </Button>
          )}
        </Box>
      </Box>
    )

  const titleText = (
    <Typography
      variant="title2"
      sx={{
        whiteSpace: "nowrap",
        textOverflow: "ellipsis",
        overflow: "hidden",
      }}
    >
      {market.name}
    </Typography>
  )

  return (
    <Box sx={MarketHeaderUpperContainer}>
      <Box sx={MarketHeaderInfoContainer}>
        <Box sx={MarketHeaderTitleRow}>
          {market.name.length > 32 ? (
            <Tooltip title={market.name} placement="right">
              {titleText}
            </Tooltip>
          ) : (
            titleText
          )}

          <Box sx={MarketHeaderStatusRow}>
            {marketStatus ? (
              <>
                <MarketStatusChip
                  status={marketStatus}
                  variant="filled"
                  withPeriod={!isStatusDefaulted}
                  headerPill
                />
                {isStatusDefaulted && penaltyDays >= 1 && (
                  <Typography
                    variant={isBorrowerView ? "text4" : undefined}
                    sx={{
                      color: COLORS.blackRock08,
                      whiteSpace: "nowrap",
                      ...(!isBorrowerView && {
                        fontSize: pxToRem(9),
                        lineHeight: lh(12, 9),
                        fontWeight: 500,
                      }),
                    }}
                  >
                    {t("marketDetails.defaults.chip.penaltyDays", {
                      days: penaltyDays,
                    })}
                  </Typography>
                )}
                {shouldShowCycleChip && (
                  <MarketCycleChip
                    status={marketStatus.status}
                    time={remainingTime}
                  />
                )}
              </>
            ) : (
              <Skeleton
                variant="rounded"
                width={190}
                height={16}
                aria-label={t("marketDetails.header.loadingStatus")}
              />
            )}
          </Box>
        </Box>

        <Box
          sx={{
            ...MarketHeaderDetailsRow,
            justifyContent: "space-between",
            alignItems:
              isRevolving && !isBorrowerView ? "flex-start" : "center",
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", columnGap: "4px" }}>
            {!isBorrowerView && (
              <BorrowerProfileChip
                borrower={getBorrowerName()}
                size="header"
                href={`${ROUTES.lender.profile}/${market.borrower}`}
                defaultedMarketsCount={borrowerDefaultsCount}
              />
            )}

            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: "2px",
                padding: isBorrowerView ? "2px 0" : "2px 8px",
              }}
            >
              <Typography variant="text2">
                {market.underlyingToken.symbol}
              </Typography>
              <Typography variant="text3" aria-hidden>
                {headerSeparator}
              </Typography>
              <Typography variant="text2">{t(termLabelKey)}</Typography>

              {(!isRevolving || isBorrowerView) && (
                <>
                  <Typography variant="text3" aria-hidden>
                    {headerSeparator}
                  </Typography>
                  <Typography variant="text2">
                    {isRevolving && isBorrowerView
                      ? t("marketDetails.header.currentLenderApr")
                      : t(getConfiguredAprLabelKey(market))}
                  </Typography>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      padding: "1px 6px",
                      borderRadius: "12px",
                      bgcolor: COLORS.athensGrey,
                    }}
                  >
                    <Typography
                      variant="text2"
                      sx={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {isRevolving ? currentLenderApr : baseApr}%
                    </Typography>
                  </Box>
                </>
              )}
            </Box>
          </Box>
          {verifiedOnly && <VerifiedOnlyChip size="medium" />}

          {isRevolving && !isBorrowerView && (
            <Box
              sx={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                gap: "2px",
                flexShrink: 0,
              }}
            >
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <Typography variant="text2" color={COLORS.blackRock}>
                  {t("marketDetails.header.currentApr")}
                </Typography>
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    padding: "1px 8px",
                    borderRadius: "12px",
                    bgcolor: COLORS.athensGrey,
                  }}
                >
                  <Typography
                    variant="text2"
                    sx={{
                      fontWeight: 500,
                      color: COLORS.blackRock,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {t("marketDetails.header.aprNow", {
                      apr: currentLenderApr,
                    })}
                  </Typography>
                </Box>
              </Box>

              {commitmentApr !== undefined && (
                <Typography
                  sx={{
                    fontSize: "11px",
                    lineHeight: "16px",
                    fontWeight: 500,
                    color: COLORS.manate,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {t("marketDetails.header.aprBreakdown", {
                    commitment: commitmentApr,
                    draw: drawApr,
                  })}
                </Typography>
              )}
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  )
}
