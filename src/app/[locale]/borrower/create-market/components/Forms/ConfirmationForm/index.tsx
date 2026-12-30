import { Box, Button, Divider, SxProps, Theme, Typography } from "@mui/material"
import SvgIcon from "@mui/material/SvgIcon"
import { Token } from "@wildcatfi/wildcat-sdk"
import { UseFormReturn } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { MlaModal } from "@/app/[locale]/borrower/components/MlaModal"
import { usePreviewMlaFromForm } from "@/app/[locale]/borrower/hooks/mla/usePreviewMla"
import { SignMlaFromFormInputs } from "@/app/[locale]/borrower/hooks/mla/useSignBorrowerMla"
import { BorrowerProfile } from "@/app/api/profiles/interface"
import BackArrow from "@/assets/icons/arrowLeft_icon.svg"
import Info from "@/assets/icons/info_icon.svg"
import ELFsByCountry from "@/config/elfs-by-country.json"
import JurisdictionsByCountry from "@/config/jurisdictions-by-country.json"
import Jurisdictions from "@/config/jurisdictions.json"
import {
  mockedAccessControlOptions,
  mockedMarketTypesOptions,
  mockedNaturesOptions,
} from "@/mocks/mocks"
import { useAppDispatch } from "@/store/hooks"
import {
  CreateMarketSteps,
  setCreatingStep,
} from "@/store/slices/createMarketSidebarSlice/createMarketSidebarSlice"
import { COLORS } from "@/theme/colors"
import { formatNumberWithCommas, formatUtcMaturity } from "@/utils/formatters"

import { ConfirmationFormProps } from "./interface"
import { AlertContainer, DividerStyle, SubtitleStyle } from "./style"
import { formatDurationFromHoursInput } from "../../../utils/units"
import { MarketValidationSchemaType } from "../../../validation/validationSchema"
import { ConfirmationFormItem } from "../../ConfirmationFormItem"
import { FooterBar, FooterContainer } from "../../FormFooter/style"
import { FormContainer, SectionGrid } from "../style"

const PreviewMlaModal = ({
  form,
  mlaTemplateId,
  timeSigned,
  borrowerProfile,
  asset,
  salt,
  onSign,
  isSigning,
  sx,
  disabled,
  modalButtonVariant,
  modalButtonSize,
  buttonText = "Sign",
  showSignButton = true,
  isClosed,
}: {
  form: UseFormReturn<MarketValidationSchemaType>
  mlaTemplateId: number
  timeSigned: number
  borrowerProfile: BorrowerProfile | undefined
  asset: Token | undefined
  salt: string
  onSign?: (args: SignMlaFromFormInputs) => void
  isSigning: boolean
  sx?: SxProps<Theme> | undefined
  disabled?: boolean
  modalButtonVariant?: "text" | "outlined" | "contained"
  modalButtonSize?: "small" | "medium" | "large"
  buttonText?: string
  showSignButton?: boolean
  isClosed?: boolean
}) => {
  const { data: mla, isLoading } = usePreviewMlaFromForm(
    form,
    mlaTemplateId,
    timeSigned,
    borrowerProfile,
    asset,
    salt,
  )
  return (
    <MlaModal
      mla={mla ? { html: mla.htmlWithPlaceholders } : mla}
      onSign={() => {
        onSign?.({
          form,
          timeSigned,
          borrowerProfile,
          asset,
        })
      }}
      disableModalButton={disabled}
      disableSignButton={disabled}
      isLoading={isLoading}
      showSignButton={showSignButton}
      isSigning={isSigning}
      buttonText={buttonText}
      sx={sx}
      modalButtonVariant={modalButtonVariant}
      modalButtonSize={modalButtonSize}
      isClosed={isClosed}
    />
  )
}

export const ConfirmationForm = ({
  form,
  tokenAsset,
  borrowerProfile: borrowerData,
  handleDeploy,
  timeSigned,
  salt,
  onClickSign,
  onDiscardSignature,
  signatureRequested,
  paramsChangedSinceSigning,
  isSigning,
  isDeployReady,
  isDeployDialogOpen,
  mlaSignature,
}: ConfirmationFormProps) => {
  const { t } = useTranslation()

  const dispatch = useAppDispatch()

  const { getValues } = form

  const marketTypeValue = mockedMarketTypesOptions.find(
    (el) => el.value === getValues("marketType"),
  )?.label

  const accessControl = getValues("accessControl")
  const selectedKyc =
    accessControl === "kycPolicies" && getValues("policy") === "createNewPolicy"
  const accessControlValue =
    accessControl === "kycPolicies" || accessControl === "existingKycPolicies"
      ? t("borrower.kyc.policies")
      : mockedAccessControlOptions.find((el) => el.value === accessControl)
          ?.label
  const kycPolicyNames = selectedKyc
    ? (getValues("kycPolicies") ?? []).map((p) => p.name || p.address)
    : []

  const isFixedTerm = getValues("marketType") === "fixedTerm"
  const isNewPolicy = getValues("policy") === "createNewPolicy"
  const policyNameValue = getValues("policyName") || "Unnamed Policy"
  const depositRequiresAccess = "Yes" // getValues("depositRequiresAccess")
  const withdrawalRequiresAccess = getValues("withdrawalRequiresAccess")
  const transferRequiresAccess = getValues("transferRequiresAccess")
  const disableTransfers = getValues("disableTransfers")
  const allowForceBuyBack = getValues("allowForceBuyBack")

  const selectedMla = getValues("mla")
  const mlaTemplateId =
    selectedMla === "noMLA" ? undefined : Number(selectedMla)
  const isMLA = mlaTemplateId !== undefined
  const isReductionAllowed = getValues("allowTermReduction")

  const jurisdiction = borrowerData?.jurisdiction
    ? Jurisdictions[borrowerData.jurisdiction as keyof typeof Jurisdictions]
    : undefined
  const entityKind =
    borrowerData?.entityKind &&
    jurisdiction &&
    (
      ELFsByCountry[jurisdiction.countryCode as keyof typeof ELFsByCountry] ||
      []
    ).find((e) => e.elfCode === borrowerData.entityKind)?.name

  /// Note: The signature is handled at a higher level, but we need to ensure the
  /// signature was requested at this stage of the deployment process to prevent
  /// using a signature from a previous version of the market's parameters in case
  /// the user goes back and changes some settings.
  const signed =
    signatureRequested &&
    !isSigning &&
    !!mlaSignature &&
    !paramsChangedSinceSigning

  const actionsLocked = isDeployDialogOpen

  const handleBackClick = () => {
    if (onDiscardSignature()) {
      dispatch(setCreatingStep(CreateMarketSteps.MLA))
    }
  }

  const handleSign = () => {
    onClickSign({
      form,
      timeSigned,
      borrowerProfile: borrowerData,
      asset: tokenAsset,
    })
  }

  return (
    <Box sx={FormContainer}>
      <Typography variant="text4" sx={SubtitleStyle}>
        {t("createNewMarket.policy.title")}
      </Typography>

      <Box
        sx={{
          ...SectionGrid,
          gap: "20px 12px",
        }}
      >
        <ConfirmationFormItem
          label={t("createNewMarket.policy.policy.label")}
          value={isNewPolicy ? "NEW POLICY" : "EXISTING POLICY"}
        />

        <ConfirmationFormItem
          label={t("createNewMarket.policy.name.label")}
          value={policyNameValue}
        />
        <ConfirmationFormItem
          label={t("createNewMarket.policy.type.label")}
          value={marketTypeValue || ""}
        />

        <ConfirmationFormItem
          label={t("createNewMarket.policy.access.label")}
          value={accessControlValue ?? "-"}
        />
        {kycPolicyNames.length > 0 && (
          <Box sx={{ gridColumn: "1 / -1" }}>
            <ConfirmationFormItem
              label={t("borrower.kyc.qualifyAny")}
              value={kycPolicyNames.join(" · ")}
            />
          </Box>
        )}
      </Box>

      <Divider sx={DividerStyle} />

      <Typography variant="text4" sx={SubtitleStyle}>
        {t("createNewMarket.basic.title")}
      </Typography>

      <Box
        sx={{
          ...SectionGrid,
          gap: "20px 12px",
        }}
      >
        <ConfirmationFormItem
          label={t("createNewMarket.basic.asset.label")}
          value={tokenAsset?.name || ""}
        />

        <ConfirmationFormItem
          label={t("createNewMarket.basic.tokenName.label")}
          value={`${getValues("namePrefix")} ${tokenAsset?.name}`}
        />

        <ConfirmationFormItem
          label={t("createNewMarket.basic.tokenSymbol.label")}
          value={`${getValues("symbolPrefix")}${tokenAsset?.symbol}`}
        />
      </Box>

      <Divider sx={DividerStyle} />

      {isMLA && (
        <>
          <Box
            sx={{
              ...SectionGrid,
              gap: "20px 12px",
              gridTemplateRows: "repeat(1, 1fr)",
              alignItems: "center",
            }}
          >
            <Typography variant="text4" sx={{ textTransform: "uppercase" }}>
              {t("createNewMarket.mla.title")}
            </Typography>

            {/* <Button
              variant="contained"
              color="secondary"
              size="small"
              sx={{ width: "fit-content" }}
            >
              {t("createNewMarket.buttons.viewMLA")}
            </Button> */}
            <PreviewMlaModal
              form={form}
              mlaTemplateId={mlaTemplateId}
              timeSigned={timeSigned}
              borrowerProfile={borrowerData}
              asset={tokenAsset}
              salt={salt}
              isSigning={false}
              disabled={actionsLocked}
              sx={{ width: "fit-content" }}
              modalButtonVariant="contained"
              modalButtonSize="small"
              buttonText={t("createNewMarket.buttons.viewMLA")}
              showSignButton={false}
              isClosed={actionsLocked}
            />
          </Box>

          <Divider sx={DividerStyle} />
        </>
      )}

      {isFixedTerm && (
        <>
          <Typography variant="text4" sx={SubtitleStyle}>
            {t("createNewMarket.confirm.typeTerms")}
          </Typography>

          <Box
            sx={{
              ...SectionGrid,
              gap: "20px 12px",
            }}
          >
            <ConfirmationFormItem
              label={t("createNewMarket.policy.expiration.label")}
              value={formatUtcMaturity(Number(getValues("fixedTermEndTime")))}
            />

            <ConfirmationFormItem
              label={t("createNewMarket.policy.earlyClose.label")}
              value={getValues("allowClosureBeforeTerm") ? "Yes" : "No"}
            />

            <ConfirmationFormItem
              label={t("createNewMarket.policy.reduceExpiration.label")}
              value={getValues("allowTermReduction") ? "Yes" : "No"}
            />
          </Box>

          <Divider sx={DividerStyle} />
        </>
      )}

      <Typography variant="text4" sx={SubtitleStyle}>
        {t("createNewMarket.financial.title")}
      </Typography>

      <Box
        sx={{
          ...SectionGrid,
          gap: "20px 12px",
          gridTemplateRows: "repeat(3, 1fr)",
        }}
      >
        <ConfirmationFormItem
          label={t("createNewMarket.financial.maxCapacity.label")}
          value={`${formatNumberWithCommas(
            getValues("maxTotalSupply"),
            tokenAsset?.decimals,
          )} ${tokenAsset?.symbol}`}
        />

        <ConfirmationFormItem
          label={t("createNewMarket.financial.baseAPR.label")}
          value={`${formatNumberWithCommas(
            getValues("annualInterestBips"),
            2,
          )}%`}
        />

        <ConfirmationFormItem
          label={t("createNewMarket.financial.protocolFee.label")}
          /* dev: hardcoded for now, need to grab protocol fee from template */
          value={`${formatNumberWithCommas(
            (getValues("annualInterestBips") * 5) / 100,
            4,
          )}%`}
        />

        <ConfirmationFormItem
          label={t("createNewMarket.financial.penaltyAPR.label")}
          value={`${formatNumberWithCommas(
            getValues("delinquencyFeeBips"),
            2,
          )}%`}
        />

        <ConfirmationFormItem
          label={t("createNewMarket.financial.ratio.label")}
          value={`${formatNumberWithCommas(getValues("reserveRatioBips"), 2)}%`}
        />

        <ConfirmationFormItem
          label={t("createNewMarket.periods.grace.label")}
          value={formatDurationFromHoursInput(
            getValues("delinquencyGracePeriod"),
          )}
        />
        <ConfirmationFormItem
          label={t("createNewMarket.periods.wdCycle.label")}
          value={formatDurationFromHoursInput(
            getValues("withdrawalBatchDuration"),
          )}
        />

        <ConfirmationFormItem
          label={t("createNewMarket.financial.minDeposit.label")}
          value={`${formatNumberWithCommas(
            getValues("minimumDeposit"),
            tokenAsset?.decimals,
          )} ${tokenAsset?.symbol}`}
        />
      </Box>

      <Divider sx={DividerStyle} />

      <Box
        sx={{
          ...SectionGrid,
          gap: "20px 12px",
          gridTemplateRows: "repeat(1, 1fr)",
          alignItems: "center",
        }}
      >
        <Typography variant="text4" sx={{ textTransform: "uppercase" }}>
          {t("createNewMarket.wrapper.title")}
        </Typography>

        <Typography variant="text2" sx={{ height: "20px" }}>
          {getValues("deployWrapper") ? "Yes" : "No"}
        </Typography>
      </Box>

      <Divider sx={DividerStyle} />

      <Typography variant="text4" sx={SubtitleStyle}>
        {t("createNewMarket.lenderRestrictions.title")}
      </Typography>

      <Box
        sx={{
          ...SectionGrid,
          gap: "20px 12px",
        }}
      >
        <ConfirmationFormItem
          label={t(
            "createNewMarket.lenderRestrictions.restrictWithdrawals.label",
          )}
          value={withdrawalRequiresAccess ? "Yes" : "No"}
        />

        <ConfirmationFormItem
          label={t(
            "createNewMarket.lenderRestrictions.restrictTransfers.label",
          )}
          value={transferRequiresAccess ? "Yes" : "No"}
        />

        <ConfirmationFormItem
          label={t("createNewMarket.lenderRestrictions.disableTransfers.label")}
          value={disableTransfers ? "Yes" : "No"}
        />
      </Box>

      {isMLA && (
        <>
          <Divider sx={DividerStyle} />

          <Typography variant="text4" sx={SubtitleStyle}>
            {t("createNewMarket.confirm.legalInfo.title")}
          </Typography>

          <Box
            sx={{
              ...SectionGrid,
              gap: "20px 12px",
              gridTemplateRows: "repeat(3, 1fr)",
            }}
          >
            <ConfirmationFormItem
              label={t("createNewMarket.confirm.legalInfo.legalName")}
              value={borrowerData?.name || ""}
            />

            <ConfirmationFormItem
              label={t("createNewMarket.confirm.legalInfo.jurisdiction")}
              value={
                jurisdiction
                  ? jurisdiction.subDivisionName || jurisdiction.countryName
                  : ""
              }
            />

            <ConfirmationFormItem
              label={t("createNewMarket.confirm.legalInfo.entityKind")}
              value={entityKind || ""}
            />

            <ConfirmationFormItem
              label={t("createNewMarket.confirm.legalInfo.address")}
              value={borrowerData?.physicalAddress || ""}
            />

            <ConfirmationFormItem
              label={t("createNewMarket.confirm.legalInfo.email")}
              value={borrowerData?.email || ""}
            />
          </Box>
        </>
      )}

      <Box sx={AlertContainer}>
        <SvgIcon sx={{ fontSize: "18px", "& path": { fill: COLORS.greySuit } }}>
          <Info />
        </SvgIcon>

        <Typography variant="text3">
          {t("createNewMarket.confirm.alert")}
        </Typography>
      </Box>

      <Box sx={{ ...AlertContainer, marginTop: "12px" }}>
        <SvgIcon sx={{ fontSize: "18px", "& path": { fill: COLORS.greySuit } }}>
          <Info />
        </SvgIcon>

        <Typography variant="text3">
          {t("createNewMarket.confirm.alertFee")}
        </Typography>
      </Box>

      {isReductionAllowed && (
        <Box sx={{ ...AlertContainer, marginTop: "12px" }}>
          <SvgIcon
            sx={{ fontSize: "18px", "& path": { fill: COLORS.greySuit } }}
          >
            <Info />
          </SvgIcon>

          <Typography variant="text3">
            {t("createNewMarket.confirm.alertReduction")}
          </Typography>
        </Box>
      )}

      {signatureRequested && paramsChangedSinceSigning && (
        <Box sx={{ ...AlertContainer, marginTop: "12px" }}>
          <SvgIcon
            sx={{
              fontSize: "18px",
              "& path": { fill: COLORS.wildWatermelon },
            }}
          >
            <Info />
          </SvgIcon>

          <Typography variant="text3" color={COLORS.dullRed}>
            {t("createNewMarket.confirm.alertParamsChanged")}
          </Typography>
        </Box>
      )}

      <Box sx={FooterContainer}>
        <Box sx={{ ...FooterBar, flexWrap: "wrap", rowGap: "12px" }}>
          <Button
            size="large"
            variant="text"
            sx={{ justifyContent: "flex-start", borderRadius: "12px" }}
            onClick={handleBackClick}
            disabled={actionsLocked}
          >
            <SvgIcon
              fontSize="medium"
              sx={{
                marginRight: "4px",
                "& path": { fill: `${COLORS.bunker}` },
              }}
            >
              <BackArrow />
            </SvgIcon>
            {t("createNewMarket.buttons.back")}
          </Button>

          <Box
            sx={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "flex-end",
              gap: "4px",
              marginLeft: "auto",
            }}
          >
            {isMLA && (
              <PreviewMlaModal
                form={form}
                mlaTemplateId={mlaTemplateId}
                timeSigned={timeSigned}
                borrowerProfile={borrowerData}
                asset={tokenAsset}
                salt={salt}
                onSign={handleSign}
                isSigning={isSigning}
                disabled={signed || isSigning || actionsLocked}
                sx={{ width: "168px", borderRadius: "12px" }}
                modalButtonVariant="contained"
                modalButtonSize="large"
                isClosed={signed || actionsLocked}
              />
            )}
            {!isMLA && (
              <Button
                size="large"
                variant="contained"
                sx={{ width: "168px", borderRadius: "12px" }}
                disabled={signed || isSigning || actionsLocked}
                onClick={handleSign}
              >
                {t("createNewMarket.buttons.signMlaRefusal")}
              </Button>
            )}

            <Button
              size="large"
              variant="contained"
              sx={{ width: "168px", borderRadius: "12px" }}
              disabled={!signed || !isDeployReady || actionsLocked}
              onClick={handleDeploy}
            >
              {t("createNewMarket.buttons.deploy")}
            </Button>
          </Box>
        </Box>
      </Box>
    </Box>
  )
}
