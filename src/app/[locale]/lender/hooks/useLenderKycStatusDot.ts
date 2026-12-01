import { useTranslation } from "react-i18next"

import { COLORS } from "@/theme/colors"

import {
  isLenderKycTermsOutdated,
  useLenderKycWalletStatus,
} from "./useLenderKyc"

/// The dot on the "Get Verified" sidebar entry: amber once the wallet has
/// signed the current terms (verification continues on SOMA.finance), blue
/// when the terms changed after its last signature. None before signing.
export const useLenderKycStatusDot = (
  address: string | undefined,
  chainId: number,
) => {
  const { t } = useTranslation()
  const { data: status } = useLenderKycWalletStatus(address, chainId)
  if (!status?.acceptedTerms) return null
  if (isLenderKycTermsOutdated(status)) {
    return {
      color: COLORS.ultramarineBlue,
      title: t("lender.kyc.sidebar.termsUpdated"),
    }
  }
  return { color: COLORS.galliano, title: t("lender.kyc.sidebar.signed") }
}
