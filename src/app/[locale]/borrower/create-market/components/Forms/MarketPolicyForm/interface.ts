import { UseFormReturn } from "react-hook-form"

import { MarketValidationSchemaType } from "@/app/[locale]/borrower/create-market/validation/validationSchema"
import { ExtendedSelectOptionItem } from "@/components/@extended/ExtendedSelect/type"
import type { KycHooksTarget } from "@/lib/kyc/marketAuthorization"

export type MarketPolicyFormProps = {
  form: UseFormReturn<MarketValidationSchemaType>
  policyOptions: ExtendedSelectOptionItem[]
  isTestnet: boolean
  existingKycTarget?: KycHooksTarget
}
