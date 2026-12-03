import * as React from "react"

import { Box, Typography } from "@mui/material"
import type { Market } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"

import { useLivePeriodicNowSeconds } from "@/hooks/useLiveNowSeconds"
import { COLORS } from "@/theme/colors"
import {
  formatCompactDuration,
  formatPeriodicWithdrawalWindowStart,
  formatShortPeriodicWindowDate,
  getPeriodicWindowTiming,
} from "@/utils/periodicWithdrawalWindow"

export type PeriodicWithdrawalScheduleCardProps = {
  market: Market
  /** Compact variant for narrow mobile cards (shows 1 cycle when closed, 2 when open). */
  compact?: boolean
}

export const PeriodicWithdrawalScheduleCard = ({
  market,
  compact = false,
}: PeriodicWithdrawalScheduleCardProps) => {
  const { t } = useTranslation()
  const nowSec = useLivePeriodicNowSeconds(market)
  const config = market.periodicHooksConfig
  const timing = getPeriodicWindowTiming(market, nowSec)

  if (!config || !config.periodDuration || !timing || timing.isTermClosed) {
    return null
  }

  const {
    firstWithdrawalWindowStart,
    periodDuration,
    withdrawalWindowDuration,
  } = config
  const closedDuration = Math.max(0, periodDuration - withdrawalWindowDuration)
  const openFraction = Math.min(
    Math.max(withdrawalWindowDuration / periodDuration, 0.06),
    0.94,
  )

  // Anchor the visible 2-cycle timeline at the current cycle start (or first start if upcoming).
  const cycleStart =
    nowSec < firstWithdrawalWindowStart
      ? firstWithdrawalWindowStart
      : nowSec - ((nowSec - firstWithdrawalWindowStart) % periodDuration)
  const secondCycleStart = cycleStart + periodDuration
  const thirdCycleStart = cycleStart + periodDuration * 2

  const elapsedInCycle =
    nowSec >= cycleStart ? Math.min(nowSec - cycleStart, periodDuration) : 0
  const nowPercentWithinCycle = (elapsedInCycle / periodDuration) * 100

  const windowCompact = formatCompactDuration(withdrawalWindowDuration, 1)
  const closedCompact = formatCompactDuration(closedDuration, 1)
  const periodLabel = formatCompactDuration(periodDuration, 1)
  const firstWindowDate = formatPeriodicWithdrawalWindowStart(
    firstWithdrawalWindowStart,
  )
  const hasOpenedBefore = nowSec >= firstWithdrawalWindowStart

  // Mobile closed card shows a single cycle (239:63487); desktop & mobile open show 2 cycles.
  const showSingleCycle = compact && !timing.isOpen
  const cycleCount = showSingleCycle ? 1 : 2
  const openWidthPct = (openFraction * 100) / cycleCount
  const closedWidthPct = ((1 - openFraction) * 100) / cycleCount
  const nowDotLeftPct = showSingleCycle
    ? Math.min(Math.max(nowPercentWithinCycle, 2), 98)
    : Math.min(Math.max(nowPercentWithinCycle / 2, 1.5), 48.5)

  // Position first "Closed" label over the actual grey closed segment [openWidthPct .. 50%],
  // right-aligned cleanly before 50% when the open segment is wide so it never sits over the blue bar or collides with "Open".
  const firstClosedIsWideOpen = !showSingleCycle && openWidthPct > 24
  const firstClosedCenterPct = showSingleCycle
    ? Math.min(Math.max(((openFraction + 1) / 2) * 100, 32), 75)
    : ((openFraction + 1) / 2) * 50

  return (
    <Box
      sx={{
        width: "100%",
        boxSizing: "border-box",
        border: `1px solid ${COLORS.iron}`,
        borderRadius: "12px",
        padding: "16px",
        backgroundColor: COLORS.white,
        display: "flex",
        flexDirection: "column",
        gap: "16px",
      }}
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: "4px" }}>
        <Typography
          sx={{
            fontSize: "16px",
            lineHeight: "24px",
            fontWeight: 500,
            color: COLORS.blackRock,
          }}
        >
          {t("marketDetails.shared.withdrawalSchedule.title")}
        </Typography>

        <Typography
          sx={{
            fontSize: "13px",
            lineHeight: "20px",
            fontWeight: 500,
            color: COLORS.manate,
          }}
        >
          {t(
            hasOpenedBefore
              ? "marketDetails.shared.withdrawalSchedule.summaryOpened"
              : "marketDetails.shared.withdrawalSchedule.summaryStarts",
            {
              window: windowCompact,
              period: periodLabel,
            },
          )}{" "}
          <Box
            component="span"
            sx={{ color: COLORS.ultramarineBlue, fontWeight: 500 }}
          >
            {firstWindowDate}.
          </Box>
        </Typography>
      </Box>

      {/* Track block matching Figma node 238:63227 (labels y=0, 6px flush pill segments y=20, timestamps y=32) */}
      <Box sx={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        {/* Labels row */}
        <Box sx={{ position: "relative", width: "100%", height: "16px" }}>
          <Typography
            sx={{
              position: "absolute",
              left: 0,
              top: 0,
              fontSize: "11px",
              lineHeight: "16px",
              fontWeight: 500,
              color: COLORS.ultramarineBlue,
              whiteSpace: "nowrap",
            }}
          >
            {t("marketDetails.shared.withdrawalSchedule.now")}
          </Typography>

          <Typography
            sx={{
              position: "absolute",
              ...(firstClosedIsWideOpen
                ? { right: "calc(50% + 6px)" }
                : {
                    left: `${firstClosedCenterPct}%`,
                    transform: "translateX(-50%)",
                  }),
              top: 0,
              fontSize: "11px",
              lineHeight: "16px",
              fontWeight: 500,
              color: COLORS.manate,
              whiteSpace: "nowrap",
            }}
          >
            {t("marketDetails.shared.withdrawalSchedule.closedDuration", {
              duration: closedCompact,
            })}
          </Typography>

          {cycleCount === 2 && (
            <>
              <Typography
                sx={{
                  position: "absolute",
                  left: "50%",
                  top: 0,
                  fontSize: "11px",
                  lineHeight: "16px",
                  fontWeight: 500,
                  color: COLORS.ultramarineBlue,
                  whiteSpace: "nowrap",
                }}
              >
                {t(
                  compact
                    ? "marketDetails.shared.withdrawalSchedule.openDuration"
                    : "marketDetails.shared.withdrawalSchedule.windowDuration",
                  { duration: windowCompact },
                )}
              </Typography>

              <Typography
                sx={{
                  position: "absolute",
                  right: 0,
                  top: 0,
                  fontSize: "11px",
                  lineHeight: "16px",
                  fontWeight: 500,
                  color: COLORS.manate,
                  whiteSpace: "nowrap",
                }}
              >
                {t("marketDetails.shared.withdrawalSchedule.closedDuration", {
                  duration: closedCompact,
                })}
              </Typography>
            </>
          )}
        </Box>

        {/* Flush per-segment 6px rounded pill bars (matches Figma 238:63228-238:63231) */}
        <Box
          sx={{
            position: "relative",
            width: "100%",
            height: "6px",
            display: "flex",
          }}
        >
          {(cycleCount === 1 ? [0] : [0, 1]).map((cycle) => (
            <React.Fragment key={cycle}>
              <Box
                sx={{
                  width: `${openWidthPct}%`,
                  height: "6px",
                  borderRadius: "999px",
                  backgroundColor: COLORS.ultramarineBlue,
                }}
              />
              <Box
                sx={{
                  width: `${closedWidthPct}%`,
                  height: "6px",
                  borderRadius: "999px",
                  backgroundColor: COLORS.athensGrey,
                }}
              />
            </React.Fragment>
          ))}

          {/* Clean 4px Now dot sitting inside the 6px pill (no outer halo) */}
          {nowSec >= cycleStart && (
            <Box
              sx={{
                position: "absolute",
                top: "50%",
                left: `${nowDotLeftPct}%`,
                transform: "translate(-50%, -50%)",
                width: "4px",
                height: "4px",
                borderRadius: "50%",
                backgroundColor: timing.isOpen
                  ? COLORS.white
                  : COLORS.blackRock,
              }}
            />
          )}
        </Box>

        {/* Timestamps row (middle date left-aligned at 50% directly under 2nd blue bar) */}
        <Box sx={{ position: "relative", width: "100%", height: "16px" }}>
          <Typography
            sx={{
              position: "absolute",
              left: 0,
              top: 0,
              fontSize: "11px",
              lineHeight: "16px",
              fontWeight: 500,
              color: COLORS.manate,
              whiteSpace: "nowrap",
            }}
          >
            {formatShortPeriodicWindowDate(cycleStart)}
          </Typography>
          <Typography
            sx={{
              position: "absolute",
              ...(cycleCount === 2 ? { left: "50%" } : { right: 0 }),
              top: 0,
              fontSize: "11px",
              lineHeight: "16px",
              fontWeight: 500,
              color: COLORS.manate,
              whiteSpace: "nowrap",
            }}
          >
            {formatShortPeriodicWindowDate(secondCycleStart)}
          </Typography>
          {cycleCount === 2 && (
            <Typography
              sx={{
                position: "absolute",
                right: 0,
                top: 0,
                fontSize: "11px",
                lineHeight: "16px",
                fontWeight: 500,
                color: COLORS.manate,
                whiteSpace: "nowrap",
              }}
            >
              {formatShortPeriodicWindowDate(thirdCycleStart)}
            </Typography>
          )}
        </Box>
      </Box>
    </Box>
  )
}
