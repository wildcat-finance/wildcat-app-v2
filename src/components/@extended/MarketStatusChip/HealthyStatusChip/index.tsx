import { Box, Chip } from "@mui/material"
import SvgIcon from "@mui/material/SvgIcon"
import humanizeDuration from "humanize-duration"
import { useTranslation } from "react-i18next"

import Clock from "@/assets/icons/clock_icon.svg"
import { COLORS } from "@/theme/colors"
import { remainingMillisecondsToDate } from "@/utils/formatters"

import { HealthyStatusChipProps } from "./interface"

const ClockIcon = () => (
  <SvgIcon fontSize="tiny" sx={{ "& path": { fill: COLORS.galliano } }}>
    <Clock />
  </SvgIcon>
)

const CheckIcon = () => (
  <SvgIcon
    viewBox="0 0 12 12"
    aria-hidden
    sx={{
      fontSize: "12px",
      color: COLORS.ultramarineBlue,
      marginLeft: "4px !important",
      marginRight: "-4px !important",
    }}
  >
    <path
      d="M2.25 6.25L4.75 8.75L9.75 3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </SvgIcon>
)

export const HealthyStatusChip = ({
  msLeft,
  withPeriod = true,
}: HealthyStatusChipProps) => {
  const { t } = useTranslation()

  const daysLeft = Number(
    humanizeDuration(msLeft || 0, {
      round: false,
      units: ["d"],
    }).replace(/[^\d.]/g, ""),
  )

  const hasPeriod = Boolean(msLeft && msLeft > 0 && withPeriod)

  // Standard healthy state (>7 days left or no maturity): single unified pill "✓ Healthy · till DD/MM/YYYY"
  if (!hasPeriod || daysLeft > 7) {
    const label = hasPeriod
      ? `${t("common.labels.healthy")} · till ${remainingMillisecondsToDate(
          msLeft || 0,
        )}`
      : t("common.labels.healthy")

    return (
      <Chip
        icon={<CheckIcon />}
        label={label}
        sx={{
          backgroundColor: COLORS.glitter,
          color: COLORS.ultramarineBlue,
          borderRadius: "999px",
          "& .MuiChip-label": {
            paddingLeft: "6px",
            paddingRight: "8px",
          },
        }}
      />
    )
  }

  // Urgent maturity (<7 days left): keep separate amber countdown chip.
  return (
    <Box sx={{ display: "flex", gap: "4px 2px", flexWrap: "wrap" }}>
      <Chip
        icon={<CheckIcon />}
        label={t("common.labels.healthy")}
        sx={{
          backgroundColor: COLORS.glitter,
          color: COLORS.ultramarineBlue,
          borderRadius: "999px",
          "& .MuiChip-label": {
            paddingLeft: "6px",
            paddingRight: "8px",
          },
        }}
      />

      <Chip
        label={`${humanizeDuration(msLeft || 0, {
          round: true,
          largest: 1,
        })} left`}
        icon={<ClockIcon />}
        sx={{
          backgroundColor: COLORS.oasis,
          color: COLORS.butteredRum,
          columnGap: "4px",
        }}
      />
    </Box>
  )
}
