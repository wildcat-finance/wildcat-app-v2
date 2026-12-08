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

  // Dynamic status sentence:
  // 1. Before first window -> First window opens on <date>
  // 2. Window open -> Withdrawal window closes on <date>
  // 3. Window closed -> Next window opens on <date>
  const isBeforeFirstWindow = nowSec < firstWithdrawalWindowStart
  let summaryKey:
    | "marketDetails.shared.withdrawalSchedule.summaryStarts"
    | "marketDetails.shared.withdrawalSchedule.summaryCloses"
    | "marketDetails.shared.withdrawalSchedule.summaryNextOpens"
  let summaryEventDate: string
  if (isBeforeFirstWindow) {
    summaryKey = "marketDetails.shared.withdrawalSchedule.summaryStarts"
    summaryEventDate = formatPeriodicWithdrawalWindowStart(
      firstWithdrawalWindowStart,
    )
  } else if (timing.isOpen) {
    summaryKey = "marketDetails.shared.withdrawalSchedule.summaryCloses"
    summaryEventDate = formatPeriodicWithdrawalWindowStart(
      timing.currentWindowEnd ?? cycleStart + withdrawalWindowDuration,
    )
  } else {
    summaryKey = "marketDetails.shared.withdrawalSchedule.summaryNextOpens"
    summaryEventDate = formatPeriodicWithdrawalWindowStart(
      timing.nextWindowStart ?? secondCycleStart,
    )
  }

  // Mobile (compact) shows 1 cycle ending with the next open window (Figma 282:79902);
  // Desktop shows 2 full cycles (Figma 282:79878, Opt 3).
  const cycleCount = compact ? 1 : 2
  const openWidthPct = compact
    ? Math.min(Math.max(openFraction * 100, 14), 32)
    : (openFraction * 100) / 2
  const closedWidthPct = compact
    ? Math.max(100 - openWidthPct * 2, 36)
    : ((1 - openFraction) * 100) / 2

  // Compute Now marker horizontal position (%) across the visible track.
  const nowLeftPct = (() => {
    if (compact) {
      // Track is [open1 (0..openWidthPct), closed1 (openWidthPct..100-openWidthPct), open2 (100-openWidthPct..100)]
      const windowEndFraction = withdrawalWindowDuration / periodDuration
      const elapsedFrac = elapsedInCycle / periodDuration
      if (elapsedFrac <= windowEndFraction && windowEndFraction > 0) {
        return Math.min(
          Math.max((elapsedFrac / windowEndFraction) * openWidthPct, 3),
          Math.max(openWidthPct - 2, 3),
        )
      }
      const closedFrac =
        (elapsedFrac - windowEndFraction) /
        Math.max(1 - windowEndFraction, 0.01)
      return Math.min(
        Math.max(openWidthPct + closedFrac * closedWidthPct, openWidthPct + 2),
        100 - openWidthPct - 2,
      )
    }
    return Math.min(Math.max(nowPercentWithinCycle / 2, 2), 48.5)
  })()

  // Center "Closed · X" over the grey closed segment.
  const firstClosedCenterPct = compact ? 50 : ((openFraction + 1) / 2) * 50
  const secondClosedCenterPct = ((openFraction + 3) / 2) * 50

  // Avoid visual collision between "Now" pill and the first "Closed · X" label when Now is inside the closed segment.
  const hideFirstClosedLabel =
    !timing.isOpen &&
    nowSec >= cycleStart &&
    Math.abs(nowLeftPct - firstClosedCenterPct) < (compact ? 22 : 11)

  const openLabel = t("marketDetails.shared.withdrawalSchedule.openDuration", {
    duration: windowCompact,
  })
  const closedLabel = t(
    "marketDetails.shared.withdrawalSchedule.closedDuration",
    { duration: closedCompact },
  )
  const isNowInOpen = timing.isOpen && nowSec >= cycleStart

  return (
    <Box
      sx={{
        width: "100%",
        boxSizing: "border-box",
        border: `1px solid ${COLORS.iron}`,
        borderRadius: "14px",
        padding: compact ? "12px" : "16px",
        backgroundColor: COLORS.white,
        display: "flex",
        flexDirection: "column",
        gap: "20px",
        isolation: "isolate",
      }}
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: "4px" }}>
        <Typography
          sx={{
            fontSize: "14px",
            lineHeight: compact ? "24px" : "20px",
            fontWeight: 500,
            color: COLORS.blackRock,
          }}
        >
          {t("marketDetails.shared.withdrawalSchedule.title")}
        </Typography>

        <Typography
          sx={{
            fontSize: compact ? "12px" : "13px",
            lineHeight: "20px",
            fontWeight: 500,
            color: COLORS.manate,
          }}
        >
          {t(summaryKey, {
            window: windowCompact,
            period: periodLabel,
          })}{" "}
          <Box
            component="span"
            sx={{ color: COLORS.ultramarineBlue, fontWeight: 500 }}
          >
            {summaryEventDate}.
          </Box>
        </Typography>
      </Box>

      {/* Track block: exact Figma Opt 3 geometry (282:79884 desktop, 282:79908 mobile) */}
      <Box
        sx={{
          position: "relative",
          width: "100%",
          height: compact ? "72px" : "80px",
        }}
      >
        {/* Closed segment labels above track */}
        {!hideFirstClosedLabel && (
          <Typography
            sx={{
              position: "absolute",
              left: `${firstClosedCenterPct}%`,
              transform: "translateX(-50%)",
              top: compact ? "11px" : "12px",
              fontSize: compact ? "10px" : "11px",
              lineHeight: "16px",
              fontWeight: 500,
              color: COLORS.manate,
              whiteSpace: "nowrap",
            }}
          >
            {closedLabel}
          </Typography>
        )}

        {cycleCount === 2 && (
          <Typography
            sx={{
              position: "absolute",
              left: `${secondClosedCenterPct}%`,
              transform: "translateX(-50%)",
              top: "12px",
              fontSize: "11px",
              lineHeight: "16px",
              fontWeight: 500,
              color: COLORS.manate,
              whiteSpace: "nowrap",
            }}
          >
            {closedLabel}
          </Typography>
        )}

        {/* 6px segmented pill track (y=34 desktop, y=30 mobile) */}
        <Box
          sx={{
            position: "absolute",
            left: 0,
            right: 0,
            top: compact ? "30px" : "34px",
            height: "6px",
            display: "flex",
            gap: "2px",
          }}
        >
          {compact ? (
            <>
              <Box
                sx={{
                  width: `${openWidthPct}%`,
                  height: "6px",
                  borderRadius: "3px",
                  backgroundColor: COLORS.ultramarineBlue,
                  flexShrink: 0,
                }}
              />
              <Box
                sx={{
                  flex: 1,
                  height: "6px",
                  borderRadius: "3px",
                  backgroundColor: COLORS.whiteLilac,
                }}
              />
              <Box
                sx={{
                  width: `${openWidthPct}%`,
                  height: "6px",
                  borderRadius: "3px",
                  backgroundColor: COLORS.ultramarineBlue,
                  flexShrink: 0,
                }}
              />
            </>
          ) : (
            [0, 1].map((cycle) => (
              <React.Fragment key={cycle}>
                <Box
                  sx={{
                    width: `${openWidthPct}%`,
                    height: "6px",
                    borderRadius: "3px",
                    backgroundColor: COLORS.ultramarineBlue,
                  }}
                />
                <Box
                  sx={{
                    width: `${closedWidthPct}%`,
                    height: "6px",
                    borderRadius: "3px",
                    backgroundColor: COLORS.whiteLilac,
                  }}
                />
              </React.Fragment>
            ))
          )}
        </Box>

        {/* Now indicator: exact Figma Opt 3 geometry (18px pill -> 10px stem -> 2px gap -> 7px/5px dot centered on 6px bar) */}
        {nowSec >= cycleStart && (
          <Box
            sx={{
              position: "absolute",
              left: `${nowLeftPct}%`,
              top: compact ? "0px" : "4px",
              transform: "translateX(-50%)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              pointerEvents: "none",
              zIndex: 2,
            }}
          >
            <Box
              sx={{
                height: "18px",
                boxSizing: "border-box",
                display: "flex",
                alignItems: "center",
                padding: "0 4px",
                borderRadius: "20px",
                backgroundColor: COLORS.white,
                border: `1px solid ${
                  isNowInOpen ? COLORS.cornflowerBlue : COLORS.santasGrey
                }`,
              }}
            >
              <Typography
                component="span"
                sx={{
                  fontSize: compact ? "10px" : "11px",
                  lineHeight: "16px",
                  fontWeight: 500,
                  color: isNowInOpen ? COLORS.ultramarineBlue : COLORS.manate,
                  whiteSpace: "nowrap",
                  display: "block",
                }}
              >
                {t("marketDetails.shared.withdrawalSchedule.now")}
              </Typography>
            </Box>
            <Box
              sx={{
                width: "1px",
                height: "10px",
                backgroundColor: isNowInOpen
                  ? COLORS.cornflowerBlue
                  : COLORS.santasGrey,
              }}
            />
            <Box
              sx={{
                width: "5px",
                height: "5px",
                boxSizing: "content-box",
                borderRadius: "50%",
                backgroundColor: COLORS.white,
                border: `1px solid ${
                  isNowInOpen ? COLORS.cornflowerBlue : COLORS.santasGrey
                }`,
                marginTop: "1.5px",
              }}
            />
          </Box>
        )}

        {/* Option 3 stacked Open + timestamp labels directly under each open segment (y=46 desktop, y=42 mobile) */}
        <Box
          sx={{
            position: "absolute",
            left: 0,
            top: compact ? "42px" : "46px",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <Typography
            sx={{
              fontSize: compact ? "10px" : "11px",
              lineHeight: "16px",
              fontWeight: 500,
              color: COLORS.ultramarineBlue,
              whiteSpace: "nowrap",
            }}
          >
            {openLabel}
          </Typography>
          <Typography
            sx={{
              fontSize: "9px",
              lineHeight: "12px",
              fontWeight: 500,
              color: COLORS.ultramarineBlue,
              whiteSpace: "nowrap",
            }}
          >
            {formatShortPeriodicWindowDate(cycleStart)}
          </Typography>
        </Box>

        <Box
          sx={{
            position: "absolute",
            ...(cycleCount === 2
              ? { left: "50%" }
              : { right: 0, textAlign: "right" }),
            top: compact ? "42px" : "46px",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <Typography
            sx={{
              fontSize: compact ? "10px" : "11px",
              lineHeight: "16px",
              fontWeight: 500,
              color: COLORS.ultramarineBlue,
              whiteSpace: "nowrap",
            }}
          >
            {openLabel}
          </Typography>
          <Typography
            sx={{
              fontSize: "9px",
              lineHeight: "12px",
              fontWeight: 500,
              color: COLORS.ultramarineBlue,
              whiteSpace: "nowrap",
            }}
          >
            {formatShortPeriodicWindowDate(secondCycleStart)}
          </Typography>
        </Box>

        {cycleCount === 2 && (
          <Box
            sx={{
              position: "absolute",
              right: 0,
              top: "46px",
              display: "flex",
              flexDirection: "column",
              textAlign: "right",
            }}
          >
            <Typography
              sx={{
                fontSize: "11px",
                lineHeight: "16px",
                fontWeight: 500,
                color: COLORS.ultramarineBlue,
                whiteSpace: "nowrap",
              }}
            >
              {openLabel}
            </Typography>
            <Typography
              sx={{
                fontSize: "9px",
                lineHeight: "12px",
                fontWeight: 500,
                color: COLORS.ultramarineBlue,
                whiteSpace: "nowrap",
              }}
            >
              {formatShortPeriodicWindowDate(thirdCycleStart)}
            </Typography>
          </Box>
        )}
      </Box>
    </Box>
  )
}
