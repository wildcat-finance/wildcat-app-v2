import { useState } from "react"

import {
  Box,
  Divider,
  MenuItem,
  Select,
  SvgIcon,
  TextField,
  Typography,
} from "@mui/material"
import { DesktopDateTimePicker } from "@mui/x-date-pickers"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider"
import { useTranslation } from "react-i18next"

import DownArrowIcon from "@/assets/icons/downArrow_icon.svg"
import ArrowLeftIcon from "@/assets/icons/sharpArrow_icon.svg"
import { InputLabel } from "@/components/InputLabel"
import { NumberTextField } from "@/components/NumberTextfield"
import { COLORS } from "@/theme/colors"
import { lh, pxToRem } from "@/theme/units"
import { dayjs } from "@/utils/dayjs"

import { MarketPolicyFormProps } from "./interface"
import { WithdrawalSchedulePreview } from "./WithdrawalSchedulePreview"
import {
  PERIODIC_DURATION_UNIT_SECONDS,
  PERIODIC_DURATION_UNITS,
  PeriodicDurationUnit,
} from "../../../utils/units"

const DURATION_DECIMAL_SCALE = 2
const durationUnitLabels: Record<PeriodicDurationUnit, string> = {
  Weeks: "common.units.weeks",
  Days: "common.units.days",
  Hours: "common.units.hours",
  Minutes: "common.units.minutes",
}

const durationInputToSeconds = (
  value: number | undefined,
  unitSeconds: number,
) => (value === undefined ? undefined : Math.round(value * unitSeconds))

const secondsToDurationInput = (
  seconds: number | undefined,
  unitSeconds: number,
) =>
  seconds === undefined
    ? ""
    : Number((seconds / unitSeconds).toFixed(DURATION_DECIMAL_SCALE))

const DateCalendarArrowLeft = () => (
  <SvgIcon
    sx={{
      "& path": { fill: `${COLORS.greySuit}` },
    }}
  >
    <ArrowLeftIcon />
  </SvgIcon>
)

const DateCalendarArrowRight = () => (
  <SvgIcon
    sx={{
      "& path": { fill: `${COLORS.greySuit}` },
    }}
    style={{ rotate: "180deg" }}
  >
    <ArrowLeftIcon />
  </SvgIcon>
)

const UnitSelectArrow = (props: { className?: string }) => (
  <SvgIcon
    {...props}
    sx={{
      fontSize: "14px",
      pointerEvents: "none",
      "& path": { fill: COLORS.manate },
    }}
  >
    <DownArrowIcon />
  </SvgIcon>
)

const inlineUnitSelectSx = {
  fontSize: pxToRem(14),
  lineHeight: lh(20, 14),
  fontWeight: 500,
  color: COLORS.blackRock,
  borderRadius: "8px",
  "&.MuiInputBase-root": {
    border: "none !important",
    backgroundColor: "transparent",
    paddingRight: "0 !important",
    "&:hover": {
      border: "none !important",
      backgroundColor: COLORS.whiteSmoke,
    },
    "&.Mui-focused": {
      border: "none !important",
      backgroundColor: COLORS.whiteSmoke,
    },
  },
  "& .MuiSelect-select": {
    padding: "4px 22px 4px 8px !important",
    minHeight: "unset",
    cursor: "pointer",
  },
  "& .MuiOutlinedInput-notchedOutline": {
    border: "none !important",
  },
  "& .MuiSelect-icon": {
    color: COLORS.manate,
    right: "4px",
  },
}

export const PeriodicTermsSection = ({
  form,
}: Pick<MarketPolicyFormProps, "form">) => {
  const { t } = useTranslation()

  const {
    setValue,
    formState: { errors },
    watch,
  } = form

  const firstWithdrawalWindowStartWatch = watch("firstWithdrawalWindowStart")
  const periodDurationWatch = watch("periodDuration")
  const withdrawalWindowDurationWatch = watch("withdrawalWindowDuration")

  // Each duration field manages its own display unit independently, both defaulting to days.
  const [periodUnit, setPeriodUnit] = useState<PeriodicDurationUnit>("Days")
  const [windowUnit, setWindowUnit] = useState<PeriodicDurationUnit>("Days")

  const periodUnitSeconds = PERIODIC_DURATION_UNIT_SECONDS[periodUnit]
  const windowUnitSeconds = PERIODIC_DURATION_UNIT_SECONDS[windowUnit]

  const hasScheduleErrors = Boolean(
    errors.firstWithdrawalWindowStart ||
      errors.periodDuration ||
      errors.withdrawalWindowDuration,
  )

  return (
    <Box sx={{ containerType: "inline-size", containerName: "schedule" }}>
      <Divider sx={{ margin: "28px 0" }} />

      <Typography variant="text2" component="div" color={COLORS.blackRock}>
        {t("borrower.createMarket.policy.periodic.sectionTitle")}
      </Typography>

      <WithdrawalSchedulePreview
        firstWithdrawalWindowStart={firstWithdrawalWindowStartWatch}
        periodDuration={periodDurationWatch}
        withdrawalWindowDuration={withdrawalWindowDurationWatch}
        hasErrors={hasScheduleErrors}
      />

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "1fr",
          alignItems: "start",
          gap: "20px 12px",
          marginTop: "20px",
          "& > *": { minWidth: 0 },
          "@container schedule (min-width: 480px)": {
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            "& > :first-of-type": { gridColumn: "1 / -1" },
          },
          "@container schedule (min-width: 640px)": {
            gridTemplateColumns: "minmax(0, 1.25fr) repeat(2, minmax(0, 1fr))",
            "& > :first-of-type": { gridColumn: "auto" },
          },
        }}
      >
        <InputLabel
          label={t("borrower.createMarket.policy.periodic.firstOpeningUtc")}
          tooltipText={t(
            "marketParameters.periodicTerm.firstWindowStartTooltip",
          )}
        >
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <DesktopDateTimePicker
              label={t(
                "borrower.createMarket.policy.periodic.firstWindowStart.placeholder",
              )}
              format="D MMM YYYY, HH:mm"
              value={
                firstWithdrawalWindowStartWatch
                  ? dayjs.unix(firstWithdrawalWindowStartWatch).utc()
                  : null
              }
              onChange={(v) => {
                if (v && v.isValid()) {
                  setValue("firstWithdrawalWindowStart", v.unix(), {
                    shouldTouch: true,
                    shouldValidate: true,
                  })
                } else if (!v) {
                  setValue("firstWithdrawalWindowStart", undefined, {
                    shouldTouch: true,
                    shouldValidate: true,
                  })
                }
              }}
              timezone="UTC"
              ampm={false}
              timeSteps={{ minutes: 1 }}
              slots={{
                leftArrowIcon: DateCalendarArrowLeft,
                rightArrowIcon: DateCalendarArrowRight,
                textField: TextField,
              }}
              slotProps={{
                layout: {
                  sx: {
                    "& .MuiYearCalendar-root": {
                      padding: "12px",
                    },
                  },
                },
                popper: {
                  sx: {
                    "& .MuiYearCalendar-root": {
                      padding: "12px",
                    },
                    "& .MuiPaper-root": {
                      padding: "10px",
                    },
                  },
                },
                textField: {
                  sx: {
                    width: "100%",
                    "&.MuiFormControl-root.MuiTextField-root": {
                      border: `1px solid ${
                        errors.firstWithdrawalWindowStart
                          ? COLORS.wildWatermelon
                          : COLORS.whiteLilac
                      }`,
                      borderRadius: "12px",
                    },

                    "& .MuiInputBase-root.MuiFilledInput-root": {
                      fontFamily: "inherit",
                      fontSize: pxToRem(14),
                      lineHeight: lh(20, 14),
                      fontWeight: 500,
                      backgroundColor: "transparent",
                      border: "none",

                      "&:before, &:after": {
                        display: "none",
                      },
                    },

                    "& .MuiInputBase-input.MuiFilledInput-input": {
                      height: "20px",
                      padding: "16px",
                    },
                  },
                  helperText: errors.firstWithdrawalWindowStart?.message,
                  error: Boolean(errors.firstWithdrawalWindowStart),
                  inputProps: {
                    "aria-label": t(
                      "borrower.createMarket.policy.periodic.firstOpeningUtc",
                    ),
                  },
                  FormHelperTextProps: {
                    sx: {
                      color: COLORS.wildWatermelon,
                      fontSize: pxToRem(11),
                      lineHeight: lh(16, 11),
                      letterSpacing: "normal",
                      marginLeft: 0,
                    },
                  },
                },
              }}
            />
          </LocalizationProvider>
        </InputLabel>

        <InputLabel
          label={t("borrower.createMarket.policy.periodic.everyPeriod")}
          tooltipText={t(
            "borrower.createMarket.policy.periodic.periodDuration.glossary",
          )}
        >
          <NumberTextField
            sx={{ width: "100%" }}
            label={t("borrower.createMarket.policy.periodic.everyPeriod")}
            value={secondsToDurationInput(
              periodDurationWatch,
              periodUnitSeconds,
            )}
            error={Boolean(errors.periodDuration)}
            helperText={errors.periodDuration?.message}
            decimalScale={DURATION_DECIMAL_SCALE}
            endAdornment={
              <Select
                variant="standard"
                disableUnderline
                size="small"
                IconComponent={UnitSelectArrow}
                value={periodUnit}
                onChange={(e) =>
                  setPeriodUnit(e.target.value as PeriodicDurationUnit)
                }
                aria-label={t(
                  "borrower.createMarket.policy.periodic.periodUnitLabel",
                )}
                sx={inlineUnitSelectSx}
              >
                {PERIODIC_DURATION_UNITS.map((unit) => (
                  <MenuItem key={unit} value={unit}>
                    {t(durationUnitLabels[unit]).toLowerCase()}
                  </MenuItem>
                ))}
              </Select>
            }
            onValueChange={(values) => {
              setValue(
                "periodDuration",
                durationInputToSeconds(values.floatValue, periodUnitSeconds),
                {
                  shouldTouch: true,
                  shouldValidate: true,
                },
              )
            }}
          />
        </InputLabel>

        <InputLabel
          label={t("borrower.createMarket.policy.periodic.requestWindow")}
          tooltipText={t(
            "borrower.createMarket.policy.periodic.withdrawalWindowDuration.glossary",
          )}
        >
          <NumberTextField
            sx={{ width: "100%" }}
            label={t("borrower.createMarket.policy.periodic.requestWindow")}
            value={secondsToDurationInput(
              withdrawalWindowDurationWatch,
              windowUnitSeconds,
            )}
            error={Boolean(errors.withdrawalWindowDuration)}
            helperText={errors.withdrawalWindowDuration?.message}
            decimalScale={DURATION_DECIMAL_SCALE}
            endAdornment={
              <Select
                variant="standard"
                disableUnderline
                size="small"
                IconComponent={UnitSelectArrow}
                value={windowUnit}
                onChange={(e) =>
                  setWindowUnit(e.target.value as PeriodicDurationUnit)
                }
                aria-label={t(
                  "borrower.createMarket.policy.periodic.windowUnitLabel",
                )}
                sx={inlineUnitSelectSx}
              >
                {PERIODIC_DURATION_UNITS.map((unit) => (
                  <MenuItem key={unit} value={unit}>
                    {t(durationUnitLabels[unit]).toLowerCase()}
                  </MenuItem>
                ))}
              </Select>
            }
            onValueChange={(values) => {
              setValue(
                "withdrawalWindowDuration",
                durationInputToSeconds(values.floatValue, windowUnitSeconds),
                {
                  shouldTouch: true,
                  shouldValidate: true,
                },
              )
            }}
          />
        </InputLabel>
      </Box>
    </Box>
  )
}
