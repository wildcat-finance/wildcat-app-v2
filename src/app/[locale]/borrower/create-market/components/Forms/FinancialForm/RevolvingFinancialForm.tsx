import { Box } from "@mui/material"
import { useTranslation } from "react-i18next"

import {
  BaseAprField,
  CapacityField,
  CommitmentFeeField,
  GracePeriodField,
  GraceVsWithdrawalWarning,
  MinimumDepositField,
  PenaltyAprField,
  ReserveRatioField,
  WithdrawalCycleField,
} from "./fields"
import { FinancialFormProps } from "./interface"
import { RepaymentTermsSection } from "./RepaymentTermsSection"
import { useFinancialFormState } from "./useFinancialFormState"
import { FormFooter } from "../../FormFooter"
import { FormContainer, SectionGrid } from "../style"

export const RevolvingFinancialForm = ({
  form,
  tokenAsset,
  repaymentChainId,
  repaymentConstraints,
  onFieldHover,
}: FinancialFormProps) => {
  const { t } = useTranslation()
  const commitmentFeePercent = form.watch("commitmentFeePercent")
  const hasCommitmentFeeValue =
    commitmentFeePercent !== undefined && !Number.isNaN(commitmentFeePercent)
  const {
    handleBackClick,
    handleNextClick,
    isFormValid,
    showGraceVsWithdrawalWarning,
  } = useFinancialFormState(
    form,
    [hasCommitmentFeeValue && !form.formState.errors.commitmentFeePercent],
    { repaymentChainId, repaymentConstraints },
  )

  return (
    <Box sx={FormContainer}>
      <Box
        sx={{
          ...SectionGrid,
          gap: "38px 10px",
        }}
      >
        <CapacityField
          form={form}
          tokenAsset={tokenAsset}
          onFieldHover={onFieldHover}
        />
        <BaseAprField
          form={form}
          label={t("common.fields.utilizationApr")}
          onFieldHover={onFieldHover}
        />
        <CommitmentFeeField form={form} onFieldHover={onFieldHover} />
        <PenaltyAprField form={form} onFieldHover={onFieldHover} />
        <ReserveRatioField form={form} onFieldHover={onFieldHover} />
        <WithdrawalCycleField form={form} onFieldHover={onFieldHover} />
        <GracePeriodField form={form} onFieldHover={onFieldHover} />
        <MinimumDepositField
          form={form}
          tokenAsset={tokenAsset}
          onFieldHover={onFieldHover}
        />
        <GraceVsWithdrawalWarning show={showGraceVsWithdrawalWarning} />
      </Box>

      <RepaymentTermsSection
        form={form}
        repaymentChainId={repaymentChainId}
        repaymentConstraints={repaymentConstraints}
      />

      <FormFooter
        backOnClick={handleBackClick}
        nextOnClick={handleNextClick}
        disableNext={!isFormValid}
      />
    </Box>
  )
}
