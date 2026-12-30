import { useEffect, useState } from "react"

import {
  Box,
  Button,
  Divider,
  Stack,
  SvgIcon,
  Switch,
  TextField,
  Typography,
  useTheme,
} from "@mui/material"
import { DesktopDatePicker } from "@mui/x-date-pickers"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider"
import { useQuery } from "@tanstack/react-query"
import type { Dayjs } from "dayjs"
import { useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"
import type { PublicClient } from "viem"
import { useAccount, usePublicClient } from "wagmi"

import { FormFooter } from "@/app/[locale]/borrower/create-market/components/FormFooter"
import {
  FormContainer,
  SectionGrid,
} from "@/app/[locale]/borrower/create-market/components/Forms/style"
import ArrowLeftIcon from "@/assets/icons/sharpArrow_icon.svg"
import { ExtendedSelect } from "@/components/@extended/ExtendedSelect"
import { HorizontalInputLabel } from "@/components/HorisontalInputLabel"
import { InputLabel } from "@/components/InputLabel"
import { KycHooksAuthorization } from "@/components/RoleProviders/KycHooksAuthorization"
import { getMaxFixedTermDays } from "@/config/market-duration"
import { QueryKeys } from "@/config/query-keys"
import { useKycMarketAuthorization } from "@/hooks/useKycMarketAuthorization"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import {
  getKycFactoryAddress,
  getV2HooksFactoryAddress,
} from "@/lib/kyc/deployments"
import { readKycCapacity } from "@/lib/kyc/marketAuthorization"
import {
  readAttachableKycPolicies,
  requiresVerified,
} from "@/lib/kyc/policyCatalog"
import {
  mockedAccessControlOptions,
  mockedMarketTypesOptions,
} from "@/mocks/mocks"
import { ROUTES } from "@/routes"
import { useAppDispatch } from "@/store/hooks"
import {
  CreateMarketSteps,
  setCreatingStep,
  setIsValid,
} from "@/store/slices/createMarketSidebarSlice/createMarketSidebarSlice"
import { COLORS } from "@/theme/colors"
import { lh, pxToRem } from "@/theme/units"
import {
  pickerDateToUtcMaturity,
  utcMaturityToPickerDate,
  utcTodayAsPickerDate,
} from "@/utils/formatters"

import { MarketPolicyFormProps } from "./interface"
import { KycPolicySelect } from "./KycPolicySelect"

const selectVerifiedPolicies = (
  policies: Awaited<ReturnType<typeof readAttachableKycPolicies>>,
) => policies.filter(({ banks }) => requiresVerified(banks))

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

export const MarketPolicyForm = ({
  form,
  policyOptions,
  isTestnet,
  existingKycTarget,
}: MarketPolicyFormProps) => {
  const { t } = useTranslation()
  const theme = useTheme()
  const dispatch = useAppDispatch()
  const router = useRouter()

  const today = utcTodayAsPickerDate()
  const tomorrow = today.add(1, "day")
  const maxDays = getMaxFixedTermDays(isTestnet)
  const maxDate = today.add(maxDays, "days")

  const {
    setValue,
    register,
    formState: { errors },
    control,
    watch,
    unregister,
    setError,
    clearErrors,
  } = form

  const [partialDate, setPartialDate] = useState<Dayjs | null>(null)

  const policyWatch = watch("policy")
  const policyNameWatch = watch("policyName")
  const marketTypeWatch = watch("marketType")
  const accessControlWatch = watch("accessControl")
  const selectedPolicies = watch("kycPolicies") ?? []
  const fixedTermEndTimeWatch = watch("fixedTermEndTime")
  const allowClosureBeforeTermWatch = watch("allowClosureBeforeTerm")
  const allowTermReductionWatch = watch("allowTermReduction")

  const isFixedTerm = marketTypeWatch === "fixedTerm"

  useEffect(() => {
    if (!isFixedTerm) setPartialDate(null)
  }, [isFixedTerm])

  const pickerDate = fixedTermEndTimeWatch
    ? utcMaturityToPickerDate(fixedTermEndTimeWatch)
    : partialDate

  const handleMaturityDateChange = (date: Dayjs | null) => {
    if (date?.isValid()) {
      setPartialDate(null)
      setValue("fixedTermEndTime", pickerDateToUtcMaturity(date), {
        shouldTouch: true,
        shouldValidate: true,
      })
      return
    }

    setPartialDate(date)
    setValue("fixedTermEndTime", undefined, { shouldTouch: true })
    clearErrors("fixedTermEndTime")
  }

  const handleMaturityDateBlur = () => {
    if (partialDate) {
      setError("fixedTermEndTime", {
        message: t("createNewMarket.policy.expiration.invalid"),
      })
    }
  }

  const disableFields = !(
    policyWatch === "createNewPolicy" || policyWatch === ""
  )

  const { chainId } = useSelectedNetwork()
  const { address } = useAccount()
  const publicClient = usePublicClient({ chainId })
  const kycFactory = getKycFactoryAddress(chainId)
  const hooksFactory = kycFactory
    ? getV2HooksFactoryAddress(chainId)
    : undefined
  const existing = useKycMarketAuthorization(chainId, existingKycTarget, true)
  const capacity = useQuery({
    queryKey: QueryKeys.Kyc.GET_KYC_CAPACITY(chainId, address),
    enabled:
      !!address &&
      !!publicClient &&
      !!kycFactory &&
      !!hooksFactory &&
      !disableFields,
    queryFn: () =>
      readKycCapacity(
        publicClient as PublicClient,
        kycFactory!,
        address!,
        hooksFactory!,
      ),
    refetchInterval: 30_000,
  })
  const hasKycAllowance = (capacity.data?.allowance ?? 0) > 0
  const canSelectPolicies =
    capacity.isSuccess &&
    capacity.data.factoryApproved &&
    capacity.data.available > 0
  const selectsKyc =
    !!kycFactory && !disableFields && accessControlWatch === "kycPolicies"
  const hasSelectedPolicies = selectedPolicies.length > 0
  useEffect(() => {
    if (!selectsKyc && hasSelectedPolicies) unregister("kycPolicies")
  }, [selectsKyc, hasSelectedPolicies, unregister])
  const catalog = useQuery({
    queryKey: QueryKeys.Kyc.GET_ATTACHABLE_KYC_POLICIES(chainId),
    enabled: !!publicClient && !!kycFactory && !!hooksFactory && selectsKyc,
    queryFn: () =>
      readAttachableKycPolicies(publicClient as PublicClient, kycFactory!),
    select: selectVerifiedPolicies,
    refetchInterval: 30_000,
  })
  const policies = catalog.data ?? []
  const showKycOption =
    !!kycFactory && !disableFields && (hasKycAllowance || selectsKyc)
  const accessOptions = mockedAccessControlOptions
    .filter(({ value }) => value !== "kycPolicies" || showKycOption)
    .map((option) =>
      option.value === "kycPolicies"
        ? { ...option, label: t(option.label) }
        : option,
    )
  if (disableFields && accessControlWatch === "existingKycPolicies") {
    accessOptions.push({
      id: "existingKycPolicies",
      value: "existingKycPolicies",
      label: t("borrower.kyc.policies"),
    })
  }
  const hasValidAccessControl = accessOptions.some(
    (option) => option.value === accessControlWatch,
  )

  const isStandardFormValid =
    !!policyWatch &&
    policyWatch.trim() !== "" &&
    !!policyNameWatch &&
    policyNameWatch.trim() !== "" &&
    !!marketTypeWatch &&
    marketTypeWatch.trim() !== "" &&
    hasValidAccessControl &&
    !errors.fixedTermEndTime

  const isFixedFormValid =
    !!policyWatch &&
    policyWatch.trim() !== "" &&
    !!policyNameWatch &&
    policyNameWatch.trim() !== "" &&
    !!marketTypeWatch &&
    marketTypeWatch.trim() !== "" &&
    hasValidAccessControl &&
    !!fixedTermEndTimeWatch &&
    !errors.fixedTermEndTime

  const termsValid = isFixedTerm ? isFixedFormValid : isStandardFormValid
  const isFormValid =
    termsValid &&
    (!selectsKyc ||
      (canSelectPolicies &&
        catalog.isSuccess &&
        selectedPolicies.length > 0 &&
        selectedPolicies.every(({ address: selected }) =>
          policies.some((policy) => policy.address === selected),
        ))) &&
    (!existingKycTarget ||
      (existing.isSuccess && (!existing.data || existing.data.covered)))

  const handleNextClick = () => {
    dispatch(setCreatingStep(CreateMarketSteps.BASIC))
  }

  const handleBackClick = () => {
    router.push(ROUTES.borrower.root)
  }

  useEffect(() => {
    dispatch(setIsValid({ step: CreateMarketSteps.POLICY, valid: isFormValid }))
  }, [isFormValid])

  return (
    <Box sx={FormContainer}>
      <Box
        sx={{
          ...SectionGrid,
          gap: "38px 10px",
        }}
      >
        <InputLabel label={t("createNewMarket.policy.policy.label")}>
          <ExtendedSelect
            control={control}
            name="policy"
            label={t("createNewMarket.policy.policy.placeholder")}
            options={policyOptions}
            optionSX={{ width: "360px" }}
          />
        </InputLabel>

        <InputLabel label={t("createNewMarket.policy.name.label")}>
          <TextField
            placeholder={t("createNewMarket.policy.name.placeholder")}
            error={Boolean(errors.policyName)}
            helperText={errors.policyName?.message}
            {...register("policyName")}
            disabled={disableFields}
          />
        </InputLabel>

        <InputLabel label={t("createNewMarket.policy.type.label")}>
          <ExtendedSelect
            selectSX={{
              "& .MuiSelect-icon": {
                "&.Mui-disabled": {
                  "& path": {
                    fill: COLORS.santasGrey,
                  },
                },
              },
            }}
            control={control}
            name="marketType"
            label={t("createNewMarket.policy.type.placeholder")}
            options={mockedMarketTypesOptions}
            optionSX={{ width: "360px" }}
            disabled={disableFields}
          />
        </InputLabel>

        <InputLabel label={t("createNewMarket.policy.access.label")}>
          <ExtendedSelect
            selectSX={{
              "& .MuiSelect-icon": {
                "&.Mui-disabled": {
                  "& path": {
                    fill: COLORS.santasGrey,
                  },
                },
              },
            }}
            control={control}
            name="accessControl"
            label={t("createNewMarket.policy.access.placeholder")}
            options={accessOptions}
            optionSX={{ width: "360px" }}
            disabled={disableFields}
          />
        </InputLabel>
      </Box>

      {selectsKyc && (
        <Stack
          component="fieldset"
          aria-label={t("borrower.kyc.policies")}
          spacing={1}
          sx={{ m: 0, mt: 2, p: 0, border: 0 }}
        >
          {policies.length > 0 && (
            <KycPolicySelect
              policies={policies}
              selected={selectedPolicies}
              canSelect={canSelectPolicies}
              onChange={(value) =>
                setValue("kycPolicies", value, {
                  shouldValidate: true,
                  shouldDirty: true,
                })
              }
            />
          )}
          <Typography variant="text3" color={COLORS.blackRock07}>
            {t("borrower.kyc.removeAccessNote")}
          </Typography>
          {canSelectPolicies && capacity.data && (
            <Typography variant="text3" color={COLORS.blackRock07}>
              {t(
                capacity.data.free > 0
                  ? "borrower.kyc.slotUse"
                  : "borrower.kyc.slotReuse",
                {
                  used: capacity.data.used,
                  allowance: capacity.data.allowance,
                },
              )}
            </Typography>
          )}
          {capacity.isSuccess && !capacity.data.factoryApproved && (
            <Typography role="status" variant="text3">
              {t("borrower.kyc.factoryUnavailable")}
            </Typography>
          )}
          {capacity.isSuccess &&
            capacity.data.factoryApproved &&
            !capacity.data.available && (
              <Typography role="status" variant="text3">
                {t("borrower.kyc.noSlot", {
                  used: capacity.data.used,
                  allowance: capacity.data.allowance,
                })}
              </Typography>
            )}
          {(capacity.isPending || catalog.isPending) && hooksFactory && (
            <Typography role="status" variant="text3">
              {t("common.kyc.checking")}
            </Typography>
          )}
          {(capacity.isError || catalog.isError) && (
            <Typography role="alert" variant="text3">
              {t("borrower.kyc.readError")}{" "}
              <Button
                onClick={() => {
                  if (capacity.isError) capacity.refetch()
                  if (catalog.isError) catalog.refetch()
                }}
              >
                {t("common.buttons.retry")}
              </Button>
            </Typography>
          )}
          {catalog.isSuccess && !policies.length && (
            <Typography variant="text3">
              {t("borrower.kyc.noPolicies")}
            </Typography>
          )}
          {selectedPolicies
            .filter(
              (item) =>
                catalog.isSuccess &&
                !policies.some((p) => p.address === item.address),
            )
            .map((item) => (
              <Button
                key={item.address}
                sx={{ alignSelf: "flex-start" }}
                onClick={() =>
                  setValue(
                    "kycPolicies",
                    selectedPolicies.filter((p) => p.address !== item.address),
                    { shouldValidate: true },
                  )
                }
              >
                {t("borrower.kyc.removeUnavailable", {
                  name: item.name || item.address,
                })}
              </Button>
            ))}
        </Stack>
      )}
      {existingKycTarget && (
        <Box sx={{ mt: 2 }}>
          {existing.isPending && (
            <Typography role="status" variant="text3">
              {t("common.kyc.checking")}
            </Typography>
          )}
          <KycHooksAuthorization
            chainId={chainId}
            target={existingKycTarget}
            reserveNext
          />
        </Box>
      )}

      {isFixedTerm && (
        <>
          <Divider sx={{ margin: "28px 0" }} />

          <Typography variant="text3">
            {t("createNewMarket.policy.expiration.label")}
          </Typography>
          <Box
            sx={{
              ...SectionGrid,
              alignItems: "center",
              gap: "20px",
              marginTop: "8px",
            }}
          >
            <Box
              onBlur={handleMaturityDateBlur}
              sx={{ display: "flex", flexDirection: "column", gap: "2px" }}
            >
              <LocalizationProvider dateAdapter={AdapterDayjs}>
                <DesktopDatePicker
                  label="e.g. 25/12/2024"
                  format="DD/MM/YYYY"
                  value={pickerDate}
                  onChange={handleMaturityDateChange}
                  minDate={tomorrow}
                  maxDate={maxDate}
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
                        minWidth: "342px",
                        "& .MuiInputBase-root.MuiFilledInput-root": {
                          fontFamily: "inherit",
                          fontSize: pxToRem(14),
                          lineHeight: lh(20, 14),
                          fontWeight: 500,
                          backgroundColor: "transparent",
                          border: `1px solid ${COLORS.whiteLilac}`,
                          borderRadius: "12px",

                          "&.Mui-error": {
                            borderColor: COLORS.wildWatermelon,
                          },

                          "&:before, &:after": {
                            display: "none",
                          },
                        },

                        "& .MuiInputBase-input.MuiFilledInput-input": {
                          height: "20px",
                          padding: "15px",
                        },

                        "& .MuiInputLabel-root": {
                          transform: "translate(16px, 16px) scale(1)",
                        },
                      },
                      helperText: errors.fixedTermEndTime?.message,
                      error: Boolean(errors.fixedTermEndTime),
                      FormHelperTextProps: {
                        sx: {
                          margin: "4px 0 0",
                          fontFamily: "inherit",
                          fontSize: pxToRem(11),
                          lineHeight: lh(16, 11),
                          fontWeight: 500,
                          letterSpacing: 0,

                          "&.Mui-error": {
                            color: COLORS.wildWatermelon,
                          },
                        },
                      },
                    },
                  }}
                  disablePast
                />
              </LocalizationProvider>
            </Box>

            <HorizontalInputLabel
              label={t("createNewMarket.policy.earlyClose.label")}
              explainer={t("createNewMarket.policy.earlyClose.explainer")}
            >
              <Switch
                checked={allowClosureBeforeTermWatch}
                onChange={(e) => {
                  setValue("allowClosureBeforeTerm", e.target.checked)
                }}
              />
            </HorizontalInputLabel>

            <Box sx={{ width: "100%", gridArea: "2/2/-2/-2" }}>
              <HorizontalInputLabel
                label={t("createNewMarket.policy.reduceExpiration.label")}
                explainer={t(
                  "createNewMarket.policy.reduceExpiration.explainer",
                )}
              >
                <Switch
                  checked={allowTermReductionWatch}
                  onChange={(e) => {
                    setValue("allowTermReduction", e.target.checked)
                  }}
                />
              </HorizontalInputLabel>
            </Box>
          </Box>
        </>
      )}

      <FormFooter
        backOnClick={handleBackClick}
        nextOnClick={handleNextClick}
        disableNext={!isFormValid}
      />
    </Box>
  )
}
