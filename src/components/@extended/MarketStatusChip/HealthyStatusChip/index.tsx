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
      margin: "0 !important",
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

const healthyPillSx = {
  backgroundColor: COLORS.glitter,
  color: COLORS.ultramarineBlue,
  borderRadius: "999px",
  height: "18px",
  padding: "1px 8px 1px 4px",
  columnGap: "4px",
  boxSizing: "border-box",
  "& .MuiChip-label": {
    padding: 0,
    top: 0,
  },
  "& .MuiChip-icon": {
    margin: 0,
  },
}

export const HealthyStatusChip = ({
  msLeft,
  withPeriod = true,
  headerPill = false,
}: HealthyStatusChipProps) => {
  const { t } = useTranslation()

  const daysLeft = Number(
    humanizeDuration(msLeft || 0, {
      round: false,
      units: ["d"],
    }).replace(/[^\d.]/g, ""),
  )

  const hasPeriod = Boolean(msLeft && msLeft > 0 && withPeriod)

  if (headerPill) {
    // MarketHeader healthy pill (>7 days left or no maturity): single unified pill "✓ Healthy · till DD/MM/YYYY"
    if (!hasPeriod || daysLeft > 7) {
      const label = hasPeriod
        ? `${t("common.labels.healthy")} · till ${remainingMillisecondsToDate(
            msLeft || 0,
          )}`
        : t("common.labels.healthy")

      return <Chip icon={<CheckIcon />} label={label} sx={healthyPillSx} />
    }

    // Urgent maturity (<7 days left): keep separate amber countdown chip.
    return (
      <Box sx={{ display: "flex", gap: "4px 2px", flexWrap: "wrap" }}>
        <Chip
          icon={<CheckIcon />}
          label={t("common.labels.healthy")}
          sx={healthyPillSx}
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

  let additionalChipConfig

  if (daysLeft > 7) {
    additionalChipConfig = {
      label: `Till ${remainingMillisecondsToDate(msLeft || 0)}`,
      backgroundColor: COLORS.whiteSmoke,
      color: COLORS.santasGrey,
    }
  } else {
    additionalChipConfig = {
      label: `${humanizeDuration(msLeft || 0, {
        round: true,
        largest: 1,
      })} left`,
      icon: <ClockIcon />,
      backgroundColor: COLORS.oasis,
      color: COLORS.butteredRum,
    }
  }

  return (
    <Box sx={{ display: "flex", gap: "4px 2px", flexWrap: "wrap" }}>
      <Chip
        label={t("common.labels.healthy")}
        sx={{
          backgroundColor: COLORS.glitter,
          color: COLORS.ultramarineBlue,
        }}
      />

      {hasPeriod && (
        <Chip
          label={additionalChipConfig.label}
          icon={additionalChipConfig.icon}
          sx={{
            backgroundColor: additionalChipConfig.backgroundColor,
            color: additionalChipConfig.color,
            columnGap: "4px",
          }}
        />
      )}
    </Box>
  )
}
