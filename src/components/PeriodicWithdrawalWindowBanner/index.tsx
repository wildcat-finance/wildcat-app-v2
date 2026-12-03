import * as React from "react"

import { Box, SvgIcon, Tooltip, Typography } from "@mui/material"
import type { Market } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"

import Clock from "@/assets/icons/clock_icon.svg"
import { useLivePeriodicNowSeconds } from "@/hooks/useLiveNowSeconds"
import { COLORS } from "@/theme/colors"
import {
  formatExactWindowTooltipLines,
  formatPeriodicWithdrawalWindowStart,
  formatShortPeriodicWindowDateUtc,
  formatWindowCountdown,
  getPeriodicWindowTiming,
} from "@/utils/periodicWithdrawalWindow"

export type PeriodicWithdrawalWindowBannerProps = {
  market: Market
  /**
   * "nextWindow": shows "Next window 10 Dec, 10:00 UTC" when open (Lender view).
   * "closesAt": shows "Closes 3 Dec 2026, 10:00 UTC" when open (Borrower view).
   */
  openSubtitleMode?: "nextWindow" | "closesAt"
}

export const PeriodicWithdrawalWindowBanner = ({
  market,
  openSubtitleMode = "nextWindow",
}: PeriodicWithdrawalWindowBannerProps) => {
  const { t } = useTranslation()
  const nowSec = useLivePeriodicNowSeconds(market)
  const timing = getPeriodicWindowTiming(market, nowSec)

  if (!timing || timing.isTermClosed || market.isClosed) return null

  const { isOpen, currentWindowEnd, nextWindowStart } = timing
  const targetTimestamp = isOpen ? currentWindowEnd : nextWindowStart
  const remainingSeconds =
    targetTimestamp !== undefined ? Math.max(0, targetTimestamp - nowSec) : 0
  const countdown = formatWindowCountdown(remainingSeconds)

  const tooltipLines =
    targetTimestamp !== undefined
      ? formatExactWindowTooltipLines(
          targetTimestamp,
          isOpen ? "Closes" : "Opens",
        )
      : undefined

  let subtitle: string | undefined
  if (isOpen) {
    if (openSubtitleMode === "closesAt" && currentWindowEnd !== undefined) {
      subtitle = t("marketDetails.shared.windowBanner.closesAt", {
        date: formatPeriodicWithdrawalWindowStart(currentWindowEnd),
      })
    } else {
      subtitle = t("marketDetails.shared.windowBanner.nextWindow", {
        date: formatShortPeriodicWindowDateUtc(nextWindowStart),
      })
    }
  } else {
    subtitle = t("marketDetails.shared.windowBanner.opensAt", {
      date: formatPeriodicWithdrawalWindowStart(nextWindowStart),
    })
  }

  const primaryColor = isOpen ? COLORS.ultramarineBlue : COLORS.blackRock

  return (
    <Box
      sx={{
        width: "100%",
        boxSizing: "border-box",
        backgroundColor: isOpen
          ? "rgba(228, 235, 254, 0.6)"
          : COLORS.whiteSmoke,
        border: `1px solid ${isOpen ? COLORS.hawkesBlue : COLORS.iron}`,
        borderRadius: "10px",
        padding: "8px 12px",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "4px 8px",
      }}
    >
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          minWidth: 0,
          flex: "1 1 auto",
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: "4px",
            color: primaryColor,
          }}
        >
          {isOpen ? (
            <Typography
              component="span"
              sx={{
                fontSize: "13px",
                lineHeight: "20px",
                fontWeight: 500,
                color: "inherit",
              }}
              aria-hidden
            >
              ↑
            </Typography>
          ) : (
            <SvgIcon
              viewBox="0 0 16 16"
              aria-hidden
              sx={{
                fontSize: "14px",
                flexShrink: 0,
                color: COLORS.manate,
              }}
            >
              <path
                d="M5 7V5a3 3 0 0 1 6 0v2M4.5 7h7A1.5 1.5 0 0 1 13 8.5v4A1.5 1.5 0 0 1 11.5 14h-7A1.5 1.5 0 0 1 3 12.5v-4A1.5 1.5 0 0 1 4.5 7Z"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </SvgIcon>
          )}
          <Typography
            sx={{
              fontSize: "13px",
              lineHeight: "20px",
              fontWeight: 500,
              color: primaryColor,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {isOpen
              ? t("marketDetails.shared.windowBanner.openTitle")
              : t("marketDetails.shared.windowBanner.closedTitle")}
          </Typography>
        </Box>

        {subtitle && (
          <Typography
            sx={{
              fontSize: "11px",
              lineHeight: "16px",
              fontWeight: 500,
              color: primaryColor,
              opacity: isOpen ? 0.8 : 0.7,
              paddingLeft: isOpen ? "15px" : "18px",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {subtitle}
          </Typography>
        )}
      </Box>

      <Tooltip
        arrow
        placement="right"
        title={
          tooltipLines ? (
            <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <Typography
                sx={{
                  fontSize: "12px",
                  lineHeight: "16px",
                  fontWeight: 600,
                  color: COLORS.white,
                }}
              >
                {tooltipLines.utcLine}
              </Typography>
              <Typography
                sx={{
                  fontSize: "11px",
                  lineHeight: "16px",
                  fontWeight: 500,
                  color: COLORS.greySuit,
                }}
              >
                {tooltipLines.localLine}
              </Typography>
            </Box>
          ) : (
            ""
          )
        }
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: "4px",
            flexShrink: 0,
            color: primaryColor,
            cursor: "default",
          }}
        >
          <SvgIcon
            aria-hidden
            sx={{
              fontSize: "12px",
              "& path": { fill: primaryColor },
            }}
          >
            <Clock />
          </SvgIcon>
          <Typography
            sx={{
              fontSize: "13px",
              lineHeight: "20px",
              fontWeight: 500,
              color: primaryColor,
              whiteSpace: "nowrap",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {isOpen
              ? t("marketDetails.shared.windowBanner.closesIn", { countdown })
              : t("marketDetails.shared.windowBanner.opensIn", { countdown })}
          </Typography>
        </Box>
      </Tooltip>
    </Box>
  )
}
