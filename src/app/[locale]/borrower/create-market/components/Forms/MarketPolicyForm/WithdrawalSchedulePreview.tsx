import { Box, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import { COLORS } from "@/theme/colors"
import { dayjs } from "@/utils/dayjs"
import {
  formatCompactDuration,
  formatPeriodicWithdrawalWindowStart,
  formatShortPeriodicWindowDate,
  PeriodicSchedule,
} from "@/utils/periodicWithdrawalWindow"

import { formatDurationFromSeconds } from "../../../utils/units"

export const WithdrawalSchedulePreview = ({
  firstWithdrawalWindowStart,
  periodDuration,
  withdrawalWindowDuration,
  hasErrors,
}: Partial<PeriodicSchedule> & { hasErrors: boolean }) => {
  const { t } = useTranslation()

  const schedule =
    firstWithdrawalWindowStart &&
    periodDuration &&
    withdrawalWindowDuration &&
    withdrawalWindowDuration < periodDuration &&
    !hasErrors
      ? {
          start: firstWithdrawalWindowStart,
          secondStart: firstWithdrawalWindowStart + periodDuration,
          thirdStart: firstWithdrawalWindowStart + periodDuration * 2,
          windowEnd: firstWithdrawalWindowStart + withdrawalWindowDuration,
          windowCompact: formatCompactDuration(withdrawalWindowDuration, 1),
          closedCompact: formatCompactDuration(
            Math.max(0, periodDuration - withdrawalWindowDuration),
            1,
          ),
          windowLong: formatDurationFromSeconds(withdrawalWindowDuration),
          periodLong: formatDurationFromSeconds(periodDuration),
          openFraction: Math.min(
            Math.max(withdrawalWindowDuration / periodDuration, 0.06),
            0.94,
          ),
        }
      : null

  return (
    <Box
      component="figure"
      aria-label={
        schedule
          ? t("borrower.createMarket.policy.periodic.previewAccessible", {
              start: formatPeriodicWithdrawalWindowStart(schedule.start),
              end: formatPeriodicWithdrawalWindowStart(schedule.windowEnd),
              next: formatPeriodicWithdrawalWindowStart(schedule.secondStart),
              period: schedule.periodLong,
            })
          : t("borrower.createMarket.policy.periodic.previewIncomplete")
      }
      sx={{
        margin: "16px 0 0",
        padding: "20px 24px",
        backgroundColor: COLORS.hintOfRed,
        borderRadius: "14px",
        minHeight: "136px",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: "16px",
      }}
    >
      {schedule ? (
        <>
          <Box sx={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {/* Top segment labels */}
            <Box
              aria-hidden
              sx={{
                display: "grid",
                gridTemplateColumns: `minmax(max-content, ${
                  (schedule.openFraction * 100) / 2
                }%) minmax(max-content, ${
                  ((1 - schedule.openFraction) * 100) / 2
                }%) minmax(max-content, ${
                  (schedule.openFraction * 100) / 2
                }%) minmax(max-content, ${
                  ((1 - schedule.openFraction) * 100) / 2
                }%)`,
                columnGap: "6px",
                alignItems: "center",
              }}
            >
              <Typography
                sx={{
                  fontSize: "11px",
                  lineHeight: "14px",
                  fontWeight: 500,
                  color: COLORS.ultramarineBlue,
                  whiteSpace: "nowrap",
                }}
              >
                {t("borrower.createMarket.policy.periodic.windowSegment", {
                  duration: schedule.windowCompact,
                })}
              </Typography>
              <Typography
                sx={{
                  fontSize: "11px",
                  lineHeight: "14px",
                  fontWeight: 500,
                  color: COLORS.manate,
                  textAlign: "center",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {t("borrower.createMarket.policy.periodic.closedSegment", {
                  duration: schedule.closedCompact,
                })}
              </Typography>
              <Typography
                sx={{
                  fontSize: "11px",
                  lineHeight: "14px",
                  fontWeight: 500,
                  color: COLORS.ultramarineBlue,
                  whiteSpace: "nowrap",
                }}
              >
                {t("borrower.createMarket.policy.periodic.windowSegment", {
                  duration: schedule.windowCompact,
                })}
              </Typography>
              <Typography
                sx={{
                  fontSize: "11px",
                  lineHeight: "14px",
                  fontWeight: 500,
                  color: COLORS.manate,
                  textAlign: "center",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {t("borrower.createMarket.policy.periodic.closedSegment", {
                  duration: schedule.closedCompact,
                })}
              </Typography>
            </Box>

            {/* 2-cycle horizontal 6px track */}
            <Box
              aria-hidden
              sx={{
                display: "flex",
                width: "100%",
                height: "6px",
                gap: "2px",
              }}
            >
              {[0, 1].map((cycle) => (
                <Box
                  key={cycle}
                  sx={{
                    display: "flex",
                    width: "50%",
                    height: "6px",
                    gap: "2px",
                  }}
                >
                  <Box
                    sx={{
                      width: `${schedule.openFraction * 100}%`,
                      height: "6px",
                      borderRadius: "3px",
                      backgroundColor: COLORS.ultramarineBlue,
                    }}
                  />
                  <Box
                    sx={{
                      width: `${(1 - schedule.openFraction) * 100}%`,
                      height: "6px",
                      borderRadius: "3px",
                      backgroundColor: COLORS.whiteLilac,
                    }}
                  />
                </Box>
              ))}
            </Box>

            {/* 3 cycle start timestamps: each aligned under its segment start, middle centered */}
            <Box
              aria-hidden
              sx={{
                position: "relative",
                width: "100%",
                height: "20px",
              }}
            >
              <Typography
                sx={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  fontSize: "12px",
                  lineHeight: "20px",
                  fontWeight: 500,
                  color: COLORS.blackRock,
                  opacity: 0.8,
                  whiteSpace: "nowrap",
                }}
              >
                {formatShortPeriodicWindowDate(schedule.start)}
              </Typography>
              <Typography
                sx={{
                  position: "absolute",
                  left: "50%",
                  top: 0,
                  transform: "translateX(-50%)",
                  fontSize: "12px",
                  lineHeight: "20px",
                  fontWeight: 500,
                  color: COLORS.blackRock,
                  opacity: 0.8,
                  whiteSpace: "nowrap",
                }}
              >
                {formatShortPeriodicWindowDate(schedule.secondStart)}
              </Typography>
              <Typography
                sx={{
                  position: "absolute",
                  right: 0,
                  top: 0,
                  fontSize: "12px",
                  lineHeight: "20px",
                  fontWeight: 500,
                  color: COLORS.blackRock,
                  opacity: 0.8,
                  whiteSpace: "nowrap",
                }}
              >
                {formatShortPeriodicWindowDate(schedule.thirdStart)}
              </Typography>
            </Box>
          </Box>

          {/* Plain-English summary sentence */}
          <Typography
            sx={{
              fontSize: "12px",
              lineHeight: "20px",
              fontWeight: 500,
              color: COLORS.manate,
            }}
          >
            {t("borrower.createMarket.policy.periodic.summarySentence", {
              window: schedule.windowLong,
              period: schedule.periodLong,
              start: dayjs
                .unix(schedule.start)
                .utc()
                .format("D MMM YYYY, HH:mm [UTC]"),
            })}
          </Typography>
        </>
      ) : (
        <>
          <Box
            aria-hidden
            sx={{
              width: "100%",
              height: "6px",
              borderRadius: "3px",
              backgroundColor: COLORS.whiteLilac,
              marginTop: "20px",
            }}
          />
          <Typography
            sx={{
              fontSize: "11px",
              lineHeight: "16px",
              fontWeight: 500,
              color: COLORS.manate,
              marginTop: "24px",
            }}
          >
            {t(
              hasErrors
                ? "borrower.createMarket.policy.periodic.fixFieldsToPreview"
                : "borrower.createMarket.policy.periodic.fillFieldsToPreview",
            )}
          </Typography>
        </>
      )}
    </Box>
  )
}
