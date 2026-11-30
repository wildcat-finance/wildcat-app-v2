import { useEffect, useMemo } from "react"

import { zodResolver } from "@hookform/resolvers/zod"
import {
  DefaultV2ParameterConstraints,
  MarketParameterConstraints,
} from "@wildcatfi/wildcat-sdk"
import {
  FieldError,
  FieldErrors,
  Resolver,
  useForm,
  UseFormReturn,
} from "react-hook-form"
import { useTranslation } from "react-i18next"

import {
  MarketValidationSchemaType,
  createBaseMarketSchemaObject,
  getPeriodicTermIssues,
  marketRefinementCallback,
} from "@/app/[locale]/borrower/create-market/validation/validationSchema"
import {
  formatConstrainToNumber,
  RequiredMarketConstraint,
} from "@/utils/formatters"

import {
  CORE_REPAYMENT_CONSTRAINTS,
  getRepaymentTermIssues,
} from "../validation/repaymentTerms"

export const defaultMarketForm: Partial<MarketValidationSchemaType> = {
  implementationType: "standard",
  marketType: "",
  maxTotalSupply: undefined,
  annualInterestBips: undefined,
  delinquencyFeeBips: undefined,
  reserveRatioBips: undefined,
  commitmentFeePercent: undefined,
  minimumDeposit: undefined,
  delinquencyGracePeriod: undefined,
  withdrawalBatchDuration: undefined,
  fixedTermEndTime: undefined,
  scheduleRepayment: false,
  repaymentDate: undefined,
  repaymentPeriod: 0,
  firstWithdrawalWindowStart: undefined,
  periodDuration: undefined,
  withdrawalWindowDuration: undefined,
  periodicDurationUnit: "Days",
  allowClosureBeforeTerm: false,
  allowTermReduction: false,
  policy: "",
  policyName: "",
  accessControl: "",
  mla: "noMLA",
  marketName: "aa",
  asset: "0x",
  namePrefix: "",
  symbolPrefix: "",
  disableTransfers: false,
  transferRequiresAccess: false,
  depositRequiresAccess: true,
  withdrawalRequiresAccess: false,
  deployWrapper: false,
}

function getValidationSchema(
  constraints: MarketParameterConstraints,
  maxFixedTermDays: number,
  maxLabel: string,
) {
  const getFormattedConstrain = (key: RequiredMarketConstraint) =>
    formatConstrainToNumber(constraints, key)

  const baseObjectSchema = createBaseMarketSchemaObject(
    maxFixedTermDays,
    maxLabel,
  )

  return baseObjectSchema
    .extend({
      delinquencyGracePeriod: baseObjectSchema.shape.delinquencyGracePeriod
        .min(getFormattedConstrain("minimumDelinquencyGracePeriod"))
        .max(getFormattedConstrain("maximumDelinquencyGracePeriod")),
      reserveRatioBips: baseObjectSchema.shape.reserveRatioBips
        .min(getFormattedConstrain("minimumReserveRatioBips"))
        .max(getFormattedConstrain("maximumReserveRatioBips")),
      delinquencyFeeBips: baseObjectSchema.shape.delinquencyFeeBips
        .min(getFormattedConstrain("minimumDelinquencyFeeBips"))
        .max(getFormattedConstrain("maximumDelinquencyFeeBips")),
      withdrawalBatchDuration: baseObjectSchema.shape.withdrawalBatchDuration
        .min(getFormattedConstrain("minimumWithdrawalBatchDuration"))
        .max(getFormattedConstrain("maximumWithdrawalBatchDuration")),
      annualInterestBips: baseObjectSchema.shape.annualInterestBips
        .min(getFormattedConstrain("minimumAnnualInterestBips"))
        .max(getFormattedConstrain("maximumAnnualInterestBips")),
    })
    .superRefine(marketRefinementCallback)
}

export type NewMarketFormType = UseFormReturn<MarketValidationSchemaType>

const withTermIssues =
  (
    resolver: Resolver<MarketValidationSchemaType>,
  ): Resolver<MarketValidationSchemaType> =>
  async (values, context, options) => {
    const result = await resolver(values, context, options)
    const issues = [
      ...getPeriodicTermIssues(values),
      ...getRepaymentTermIssues(values, CORE_REPAYMENT_CONSTRAINTS),
    ]

    if (issues.length === 0) return result

    const errors: FieldErrors<MarketValidationSchemaType> = { ...result.errors }
    issues.forEach(({ path, message }) => {
      if (!errors[path]) {
        errors[path] = { type: "custom", message } as FieldError
      }
    })

    return { values: {}, errors }
  }

export const useNewMarketForm = (
  maxFixedTermDays: number,
): NewMarketFormType => {
  const { t } = useTranslation()
  const maxLabel =
    maxFixedTermDays === 365
      ? t("common.states.time.oneYear")
      : t("common.states.time.twoYears")

  const validationSchemaAsync = useMemo(
    () =>
      getValidationSchema(
        DefaultV2ParameterConstraints,
        maxFixedTermDays,
        maxLabel,
      ),
    [maxFixedTermDays, maxLabel],
  )

  const form = useForm<MarketValidationSchemaType>({
    defaultValues: defaultMarketForm,
    resolver: withTermIssues(zodResolver(validationSchemaAsync)),
    mode: "onBlur",
  })

  const { getValues, trigger, watch } = form
  const [marketType, periodDuration, withdrawalWindowDuration] = watch([
    "marketType",
    "periodDuration",
    "withdrawalWindowDuration",
  ])

  useEffect(() => {
    trigger(["periodDuration", "withdrawalWindowDuration"])
  }, [marketType, periodDuration, trigger, withdrawalWindowDuration])

  useEffect(() => {
    if (
      marketType === "fixedTerm" &&
      getValues("fixedTermEndTime") !== undefined
    ) {
      trigger("fixedTermEndTime")
    }
  }, [getValues, marketType, maxFixedTermDays, trigger])

  return form
}
