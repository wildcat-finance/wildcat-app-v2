import { ReactNode } from "react"

import { Box, SvgIcon, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import MediumWarning from "@/assets/icons/mediumWarning_icon.svg"
import { InputLabel } from "@/components/InputLabel"
import { NumberTextField } from "@/components/NumberTextfield"
import { TextfieldChip } from "@/components/TextfieldAdornments/TextfieldChip"
import { COLORS } from "@/theme/colors"

import { FinancialFormProps } from "./interface"
import { endDecorator } from "./style"

type FinancialFieldProps = Pick<FinancialFormProps, "form" | "onFieldHover">
type TokenFinancialFieldProps = Pick<
  FinancialFormProps,
  "form" | "tokenAsset" | "onFieldHover"
>

const FieldHoverWrapper = ({
  fieldId,
  onFieldHover,
  children,
}: {
  fieldId: string
  onFieldHover?: (fieldId: string | null) => void
  children: ReactNode
}) => (
  <Box
    onMouseEnter={onFieldHover ? () => onFieldHover(fieldId) : undefined}
    onMouseLeave={onFieldHover ? () => onFieldHover(null) : undefined}
  >
    {children}
  </Box>
)

export const CapacityField = ({
  form,
  tokenAsset,
  onFieldHover,
}: TokenFinancialFieldProps) => {
  const { t } = useTranslation()
  const {
    getValues,
    setValue,
    formState: { errors },
  } = form

  return (
    <FieldHoverWrapper fieldId="maxTotalSupply" onFieldHover={onFieldHover}>
      <InputLabel
        label={t("borrower.createMarket.financial.maxCapacity.label")}
      >
        <NumberTextField
          label={t("borrower.createMarket.financial.maxCapacity.placeholder")}
          value={getValues("maxTotalSupply")}
          decimalScale={tokenAsset?.decimals}
          // onBlur={(v) => {
          //   setValue(
          //     "maxTotalSupply",
          //     parseFloat(v.target.value.replaceAll(",", "")) as number,
          //   )
          // }}
          onValueChange={(v) => {
            setValue("maxTotalSupply", v.floatValue as number)
          }}
          error={Boolean(errors.maxTotalSupply)}
          helperText={errors.maxTotalSupply?.message}
          thousandSeparator
          endAdornment={
            <TextfieldChip
              size="regular"
              text={tokenAsset?.symbol || `${t("common.fields.tokenSymbol")}`}
            />
          }
        />
      </InputLabel>
    </FieldHoverWrapper>
  )
}

export const BaseAprField = ({
  form,
  label,
  onFieldHover,
}: FinancialFieldProps & { label: string }) => {
  const { t } = useTranslation()
  const {
    getValues,
    register,
    formState: { errors },
  } = form

  return (
    <FieldHoverWrapper fieldId="annualInterestBips" onFieldHover={onFieldHover}>
      <InputLabel label={label}>
        <NumberTextField
          min={0}
          max={100}
          decimalScale={2}
          label={t("common.placeholders.range0to100")}
          value={getValues("annualInterestBips")}
          error={Boolean(errors.annualInterestBips)}
          helperText={errors.annualInterestBips?.message}
          endAdornment={
            <Typography variant="text2" sx={endDecorator}>
              {t("common.units.percent")}
            </Typography>
          }
          {...register("annualInterestBips")}
        />
      </InputLabel>
    </FieldHoverWrapper>
  )
}

export const PenaltyAprField = ({
  form,
  onFieldHover,
}: FinancialFieldProps) => {
  const { t } = useTranslation()
  const {
    getValues,
    register,
    formState: { errors },
  } = form

  return (
    <FieldHoverWrapper fieldId="delinquencyFeeBips" onFieldHover={onFieldHover}>
      <InputLabel label={t("common.fields.penaltyApr")}>
        <NumberTextField
          min={0}
          max={100}
          decimalScale={2}
          label={t("common.placeholders.range0to100")}
          value={getValues("delinquencyFeeBips")}
          error={Boolean(errors.delinquencyFeeBips)}
          helperText={errors.delinquencyFeeBips?.message}
          endAdornment={
            <Typography variant="text2" sx={endDecorator}>
              {t("common.units.percent")}
            </Typography>
          }
          {...register("delinquencyFeeBips")}
        />
      </InputLabel>
    </FieldHoverWrapper>
  )
}

export const ReserveRatioField = ({
  form,
  onFieldHover,
}: FinancialFieldProps) => {
  const { t } = useTranslation()
  const {
    getValues,
    register,
    formState: { errors },
  } = form

  return (
    <FieldHoverWrapper fieldId="reserveRatioBips" onFieldHover={onFieldHover}>
      <InputLabel label={t("common.fields.reserveRatio")}>
        <NumberTextField
          label={t("common.placeholders.range0to100")}
          min={0}
          max={100}
          decimalScale={2}
          value={getValues("reserveRatioBips")}
          error={Boolean(errors.reserveRatioBips)}
          helperText={errors.reserveRatioBips?.message}
          endAdornment={
            <Typography variant="text2" sx={endDecorator}>
              {t("common.units.percent")}
            </Typography>
          }
          {...register("reserveRatioBips")}
        />
      </InputLabel>
    </FieldHoverWrapper>
  )
}

export const CommitmentFeeField = ({
  form,
  onFieldHover,
}: FinancialFieldProps) => {
  const { t } = useTranslation()
  const {
    getValues,
    setValue,
    formState: { errors },
  } = form

  return (
    <FieldHoverWrapper
      fieldId="commitmentFeePercent"
      onFieldHover={onFieldHover}
    >
      <InputLabel
        label={t("borrower.createMarket.financial.commitmentFee.label")}
      >
        <NumberTextField
          min={0}
          max={100}
          decimalScale={2}
          label={t("common.placeholders.range0to100")}
          value={getValues("commitmentFeePercent")}
          error={Boolean(errors.commitmentFeePercent)}
          helperText={errors.commitmentFeePercent?.message}
          endAdornment={
            <Typography variant="text2" sx={{ color: COLORS.santasGrey }}>
              {t("borrower.createMarket.financial.commitmentFee.chip")}
            </Typography>
          }
          onValueChange={(v) => {
            setValue("commitmentFeePercent", v.floatValue as number, {
              shouldTouch: true,
              shouldValidate: true,
            })
          }}
        />
      </InputLabel>
    </FieldHoverWrapper>
  )
}

export const GracePeriodField = ({
  form,
  onFieldHover,
}: FinancialFieldProps) => {
  const { t } = useTranslation()
  const {
    register,
    watch,
    formState: { errors },
  } = form
  const delinquencyGracePeriod = watch("delinquencyGracePeriod")

  return (
    <FieldHoverWrapper
      fieldId="delinquencyGracePeriod"
      onFieldHover={onFieldHover}
    >
      <InputLabel label={t("borrower.createMarket.periods.grace.label")}>
        <NumberTextField
          decimalScale={2}
          label={t("common.placeholders.range0to2160")}
          value={delinquencyGracePeriod}
          error={Boolean(errors.delinquencyGracePeriod)}
          helperText={errors.delinquencyGracePeriod?.message}
          endAdornment={
            <Typography variant="text2" sx={{ color: COLORS.santasGrey }}>
              {t("common.units.hours")}
            </Typography>
          }
          {...register("delinquencyGracePeriod")}
        />
      </InputLabel>
    </FieldHoverWrapper>
  )
}

export const WithdrawalCycleField = ({
  form,
  onFieldHover,
}: FinancialFieldProps) => {
  const { t } = useTranslation()
  const {
    register,
    watch,
    formState: { errors },
  } = form
  const withdrawalBatchDuration = watch("withdrawalBatchDuration")

  return (
    <FieldHoverWrapper
      fieldId="withdrawalBatchDuration"
      onFieldHover={onFieldHover}
    >
      <InputLabel label={t("common.fields.withdrawalCycleDuration")}>
        <NumberTextField
          decimalScale={2}
          label={t("common.placeholders.range0to2160")}
          value={withdrawalBatchDuration}
          error={Boolean(errors.withdrawalBatchDuration)}
          helperText={errors.withdrawalBatchDuration?.message}
          endAdornment={
            <Typography variant="text2" sx={{ color: COLORS.santasGrey }}>
              {t("common.units.hours")}
            </Typography>
          }
          {...register("withdrawalBatchDuration")}
        />
      </InputLabel>
    </FieldHoverWrapper>
  )
}

export const MinimumDepositField = ({
  form,
  tokenAsset,
  onFieldHover,
}: TokenFinancialFieldProps) => {
  const { t } = useTranslation()
  const {
    getValues,
    setValue,
    formState: { errors },
  } = form

  return (
    <FieldHoverWrapper fieldId="minimumDeposit" onFieldHover={onFieldHover}>
      <InputLabel label={t("common.fields.minimumDeposit")}>
        <NumberTextField
          label={t("borrower.createMarket.financial.minDeposit.placeholder")}
          max={getValues("maxTotalSupply")}
          value={getValues("minimumDeposit")}
          onValueChange={(v) => {
            setValue("minimumDeposit", (v.floatValue as number) ?? 0)
          }}
          error={Boolean(errors.minimumDeposit)}
          helperText={
            errors.minimumDeposit?.message ??
            t("borrower.createMarket.financial.minDeposit.explainer")
          }
          FormHelperTextProps={{
            sx: errors.minimumDeposit
              ? undefined
              : { color: COLORS.santasGrey },
          }}
          decimalScale={tokenAsset?.decimals}
          thousandSeparator
          endAdornment={
            <TextfieldChip
              size="regular"
              text={tokenAsset?.symbol || `${t("common.fields.tokenSymbol")}`}
            />
          }
        />
      </InputLabel>
    </FieldHoverWrapper>
  )
}

export const GraceVsWithdrawalWarning = ({ show }: { show: boolean }) => {
  const { t } = useTranslation()

  if (!show) return null

  return (
    <Box
      sx={{
        gridColumn: "1 / -1",
        display: "flex",
        alignItems: "flex-start",
        gap: "8px",
        borderRadius: "12px",
        padding: "12px",
        backgroundColor: COLORS.oasis,
      }}
    >
      <SvgIcon sx={{ fontSize: "16px", marginTop: "2px" }}>
        <MediumWarning />
      </SvgIcon>
      <Typography variant="text3" sx={{ color: COLORS.butteredRum }}>
        {t("borrower.createMarket.periods.graceVsWithdrawalWarning")}
      </Typography>
    </Box>
  )
}
