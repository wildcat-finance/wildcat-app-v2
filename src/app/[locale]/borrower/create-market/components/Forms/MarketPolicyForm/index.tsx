import { useEffect } from "react"

import {
  Box,
  Button,
  Checkbox,
  Divider,
  FormControlLabel,
  Stack,
  SvgIcon,
  Switch,
  TextField,
  Typography,
} from "@mui/material"
import { DesktopDatePicker } from "@mui/x-date-pickers"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider"
import { useQuery } from "@tanstack/react-query"
import {
  getHooksFactoryAddress,
  SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"
import { getAddress, isAddress } from "viem"
import { useAccount } from "wagmi"

import { FormFooter } from "@/app/[locale]/borrower/create-market/components/FormFooter"
import {
  FormContainer,
  SectionGrid,
} from "@/app/[locale]/borrower/create-market/components/Forms/style"
import ArrowLeftIcon from "@/assets/icons/sharpArrow_icon.svg"
import { ExtendedSelect } from "@/components/@extended/ExtendedSelect"
import { HorizontalInputLabel } from "@/components/HorisontalInputLabel"
import { InputLabel } from "@/components/InputLabel"
import { KycHooksAuthorization } from "@/components/RoleProviders/KycMarketAuthorization"
import { useEthersProvider } from "@/hooks/useEthersSigner"
import { useKycMarketAuthorization } from "@/hooks/useKycMarketAuthorization"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import {
  readKycCapacity,
  sepoliaKycFactory,
} from "@/lib/kyc/marketAuthorization"
import {
  describeKycAudience,
  readAttachableKycPolicies,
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
  setIsDisabled,
  setIsValid,
} from "@/store/slices/createMarketSidebarSlice/createMarketSidebarSlice"
import { COLORS } from "@/theme/colors"
import { lh, pxToRem } from "@/theme/units"
import {
  pickerDateToUtcMaturity,
  utcMaturityToPickerDate,
  utcTodayAsPickerDate,
} from "@/utils/formatters"
import { marketImplementationOptions } from "@/utils/marketImplementation"

import { MarketPolicyFormProps } from "./interface"
import { PeriodicTermsSection } from "./PeriodicTermsSection"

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
  maxFixedTermDays,
}: MarketPolicyFormProps) => {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const router = useRouter()

  const today = utcTodayAsPickerDate()
  const tomorrow = today.add(1, "day")
  const maxDate = today.add(maxFixedTermDays, "days")

  const {
    setValue,
    register,
    formState: { errors },
    control,
    watch,
  } = form

  const policyWatch = watch("policy")
  const policyNameWatch = watch("policyName")
  const implementationTypeWatch = watch("implementationType")
  const marketTypeWatch = watch("marketType")
  const accessControlWatch = watch("accessControl")
  const selectedPolicies = watch("kycPolicies") ?? []
  const fixedTermEndTimeWatch = watch("fixedTermEndTime")
  const firstWithdrawalWindowStartWatch = watch("firstWithdrawalWindowStart")
  const periodDurationWatch = watch("periodDuration")
  const withdrawalWindowDurationWatch = watch("withdrawalWindowDuration")
  const allowClosureBeforeTermWatch = watch("allowClosureBeforeTerm")
  const allowTermReductionWatch = watch("allowTermReduction")

  const isFixedTerm = marketTypeWatch === "fixedTerm"
  const isPeriodicTerm = marketTypeWatch === "periodicTerm"

  const disableFields = !(
    policyWatch === "createNewPolicy" || policyWatch === ""
  )

  const { chainId } = useSelectedNetwork()
  const { address } = useAccount()
  const { publicClient } = useEthersProvider({ chainId })
  const hooksFactory =
    chainId === SupportedChainId.Sepolia
      ? getAddress(getHooksFactoryAddress(chainId, implementationTypeWatch))
      : undefined
  const existingTarget =
    hooksFactory && isAddress(policyWatch)
      ? { hooksFactory, hooks: getAddress(policyWatch) }
      : undefined
  const existing = useKycMarketAuthorization(existingTarget, true)
  const capacity = useQuery({
    queryKey: [
      "kycFactory",
      chainId,
      sepoliaKycFactory,
      "capacity",
      address,
      hooksFactory,
    ],
    enabled: !!address && !!publicClient && !!hooksFactory && !disableFields,
    queryFn: () => readKycCapacity(publicClient!, address!, hooksFactory!),
    refetchInterval: 30_000,
  })
  const hasKycAllowance = (capacity.data?.allowance ?? 0) > 0
  const canSelectPolicies =
    capacity.isSuccess &&
    capacity.data.factoryApproved &&
    capacity.data.available > 0
  const selectsKyc = !disableFields && accessControlWatch === "kycPolicies"
  const hasSelectedPolicies = selectedPolicies.length > 0
  const { unregister } = form
  useEffect(() => {
    if (!selectsKyc && hasSelectedPolicies) unregister("kycPolicies")
  }, [selectsKyc, hasSelectedPolicies, unregister])
  const catalog = useQuery({
    queryKey: ["kycFactory", chainId, sepoliaKycFactory, "attachablePolicies"],
    enabled: !!publicClient && !!hooksFactory && selectsKyc,
    queryFn: () => readAttachableKycPolicies(publicClient!, sepoliaKycFactory),
    refetchInterval: 30_000,
  })
  const policies = catalog.data ?? []
  const accessOptions = mockedAccessControlOptions.filter(
    (option) =>
      option.value !== "sharedKyc" ||
      (disableFields && accessControlWatch === "sharedKyc"),
  )
  if (!disableFields && (hasKycAllowance || selectsKyc)) {
    accessOptions.push({
      id: "kycPolicies",
      value: "kycPolicies",
      label: t("borrower.kyc.policies"),
    })
  }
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
    !!implementationTypeWatch &&
    implementationTypeWatch.trim() !== "" &&
    !!marketTypeWatch &&
    marketTypeWatch.trim() !== "" &&
    hasValidAccessControl &&
    !errors.fixedTermEndTime

  const isFixedFormValid =
    !!policyWatch &&
    policyWatch.trim() !== "" &&
    !!policyNameWatch &&
    policyNameWatch.trim() !== "" &&
    !!implementationTypeWatch &&
    implementationTypeWatch.trim() !== "" &&
    !!marketTypeWatch &&
    marketTypeWatch.trim() !== "" &&
    hasValidAccessControl &&
    !!fixedTermEndTimeWatch &&
    !errors.fixedTermEndTime

  const isPeriodicFormValid =
    !!policyWatch &&
    policyWatch.trim() !== "" &&
    !!policyNameWatch &&
    policyNameWatch.trim() !== "" &&
    !!marketTypeWatch &&
    marketTypeWatch.trim() !== "" &&
    hasValidAccessControl &&
    !!firstWithdrawalWindowStartWatch &&
    !!periodDurationWatch &&
    !!withdrawalWindowDurationWatch &&
    !errors.firstWithdrawalWindowStart &&
    !errors.periodDuration &&
    !errors.withdrawalWindowDuration

  const termsValid =
    (isFixedTerm && isFixedFormValid) ||
    (isPeriodicTerm && isPeriodicFormValid) ||
    (!isFixedTerm && !isPeriodicTerm && isStandardFormValid)
  const isFormValid =
    termsValid &&
    (!selectsKyc ||
      (canSelectPolicies &&
        catalog.isSuccess &&
        selectedPolicies.length > 0 &&
        selectedPolicies.every(({ address: selected }) =>
          policies.some((policy) => policy.address === selected),
        ))) &&
    (!existingTarget ||
      (existing.isSuccess && (!existing.data || existing.data.covered)))

  const handleNextClick = () => {
    dispatch(setCreatingStep(CreateMarketSteps.BASIC))
  }

  const handleBackClick = () => {
    router.push(ROUTES.borrower.root)
  }

  useEffect(() => {
    dispatch(setIsValid({ step: CreateMarketSteps.POLICY, valid: isFormValid }))

    if (isFormValid) {
      dispatch(
        setIsDisabled({ steps: [CreateMarketSteps.BASIC], disabled: false }),
      )
    }
  }, [dispatch, isFormValid])

  return (
    <Box sx={FormContainer}>
      <Box
        sx={{
          ...SectionGrid,
          gap: "38px 10px",
        }}
      >
        <InputLabel label={t("borrower.createMarket.policy.title")}>
          <ExtendedSelect
            control={control}
            name="policy"
            label={t("borrower.createMarket.policy.policy.placeholder")}
            options={policyOptions}
            optionSX={{ width: "360px" }}
          />
        </InputLabel>

        <InputLabel label={t("common.fields.policyName")}>
          <TextField
            placeholder={t("borrower.createMarket.policy.name.placeholder")}
            error={Boolean(errors.policyName)}
            helperText={errors.policyName?.message}
            {...register("policyName")}
            disabled={disableFields}
          />
        </InputLabel>

        <InputLabel
          label={t("borrower.createMarket.policy.implementation.label")}
        >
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
            name="implementationType"
            label={t("common.placeholders.pleaseSelect")}
            options={marketImplementationOptions}
            optionSX={{ width: "360px" }}
          />
        </InputLabel>

        <InputLabel label={t("common.fields.marketTerm")}>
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
            label={t("common.placeholders.pleaseSelect")}
            options={mockedMarketTypesOptions}
            optionSX={{ width: "360px" }}
            disabled={disableFields}
          />
        </InputLabel>

        <InputLabel label={t("borrower.createMarket.policy.access.label")}>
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
            inputProps={{
              "aria-label": t("borrower.createMarket.policy.access.label"),
            }}
            label={t("common.placeholders.pleaseSelect")}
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
          {canSelectPolicies && (
            <Typography component="legend" variant="text3">
              {t("borrower.kyc.selectPolicies")}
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
          {policies.map(({ address: policy, name, banks }) => (
            <FormControlLabel
              key={policy}
              disableTypography
              label={
                <Box
                  component="span"
                  sx={{
                    display: "flex",
                    alignItems: "baseline",
                    flexWrap: "wrap",
                    columnGap: 1.5,
                    minWidth: 0,
                    overflowWrap: "anywhere",
                  }}
                >
                  <Typography component="span" variant="text3">
                    {name || policy}
                  </Typography>
                  <Typography
                    id={`kyc-audience-${policy}`}
                    component="span"
                    variant="text3"
                    color={COLORS.blackRock07}
                  >
                    {describeKycAudience(banks, t)}
                  </Typography>
                </Box>
              }
              sx={{
                m: 0,
                gap: 1,
                minHeight: 32,
                "&.Mui-disabled .MuiTypography-root": {
                  color: COLORS.blackRock07,
                },
              }}
              control={
                <Checkbox
                  inputProps={{
                    "aria-label": name || policy,
                    "aria-describedby": `kyc-audience-${policy}`,
                  }}
                  disabled={!canSelectPolicies}
                  checked={selectedPolicies.some(
                    (item) => item.address === policy,
                  )}
                  onChange={(_, checked) =>
                    setValue(
                      "kycPolicies",
                      checked
                        ? [...selectedPolicies, { address: policy, name }]
                        : selectedPolicies.filter(
                            (item) => item.address !== policy,
                          ),
                      { shouldValidate: true, shouldDirty: true },
                    )
                  }
                />
              }
            />
          ))}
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
      {existingTarget && (
        <KycHooksAuthorization target={existingTarget} reserveNext />
      )}

      {isFixedTerm && (
        <>
          <Divider sx={{ margin: "28px 0" }} />

          <Typography variant="text3">
            {t("borrower.createMarket.policy.expiration.label")}
          </Typography>
          <Box
            sx={{
              ...SectionGrid,
              alignItems: "center",
              gap: "20px",
              marginTop: "8px",
            }}
          >
            <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <LocalizationProvider dateAdapter={AdapterDayjs}>
                <DesktopDatePicker
                  label={t("common.placeholders.dateExampleHint")}
                  format="DD/MM/YYYY"
                  value={
                    fixedTermEndTimeWatch
                      ? utcMaturityToPickerDate(fixedTermEndTimeWatch)
                      : null
                  }
                  onChange={(v) => {
                    if (v && v.isValid()) {
                      setValue("fixedTermEndTime", pickerDateToUtcMaturity(v), {
                        shouldTouch: true,
                        shouldValidate: true,
                      })
                    } else if (!v) {
                      setValue("fixedTermEndTime", undefined, {
                        shouldTouch: true,
                      })
                    }
                  }}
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
                        "&.MuiFormControl-root.MuiTextField-root": {
                          border: `1px solid ${COLORS.whiteLilac}`,
                          borderRadius: "12px",
                        },

                        "& .MuiInputBase-root.MuiFilledInput-root": {
                          fontFamily: "inherit",
                          fontSize: pxToRem(14),
                          lineHeight: lh(20, 14),
                          fontWeight: 500,
                          backgroundColor: "transparent",

                          "&:before, &:after": {
                            display: "none",
                          },
                        },

                        "& .MuiInputBase-input.MuiFilledInput-input": {
                          height: "20px",
                          padding: "16px",
                        },
                      },
                      helperText: errors.fixedTermEndTime?.message,
                      error: Boolean(errors.fixedTermEndTime),
                      FormHelperTextProps: {
                        sx: {
                          color: "wildWatermelon",
                          fontSize: pxToRem(11),
                          lineHeight: lh(16, 11),
                          letterSpacing: "normal",
                        },
                      },
                    },
                  }}
                  disablePast
                />
              </LocalizationProvider>
            </Box>

            <HorizontalInputLabel
              label={t("borrower.createMarket.policy.earlyClose.label")}
              explainer={t("borrower.createMarket.policy.earlyClose.explainer")}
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
                label={t("borrower.createMarket.policy.reduceExpiration.label")}
                explainer={t(
                  "borrower.createMarket.policy.reduceExpiration.explainer",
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

      {isPeriodicTerm && <PeriodicTermsSection form={form} />}

      <FormFooter
        backOnClick={handleBackClick}
        nextOnClick={handleNextClick}
        disableNext={!isFormValid}
      />
    </Box>
  )
}
