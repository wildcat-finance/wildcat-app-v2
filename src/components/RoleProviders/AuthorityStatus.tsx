import { Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import type { useHooksTransaction } from "@/hooks/useHooksTransaction"
import { COLORS } from "@/theme/colors"

export function AuthorityStatus({
  tx,
}: {
  tx: ReturnType<typeof useHooksTransaction>
}) {
  const { t } = useTranslation()
  const { authority, canWrite, send, errorMessage, sender } = tx
  if (errorMessage)
    return (
      <Typography variant="text3" color={COLORS.wildWatermelon} role="alert">
        {errorMessage}
      </Typography>
    )
  let message
  if (!sender) message = t("common.kyc.connect")
  else if (authority.isError)
    return (
      <Typography variant="text3" color={COLORS.wildWatermelon} role="alert">
        {t("common.kyc.authorityError")}
      </Typography>
    )
  else if (authority.isPending) message = t("common.kyc.checkingAuthority")
  else if (!canWrite)
    message =
      sender.toLowerCase() === authority.data.toLowerCase()
        ? t("common.kyc.network")
        : t("common.kyc.adminOnly", { address: authority.data })
  else if (send.isPending) message = t("common.kyc.pending")
  else if (send.isSuccess) message = t("common.kyc.confirmed")
  return message ? (
    <Typography variant="text3" role="status" sx={{ overflowWrap: "anywhere" }}>
      {message}
    </Typography>
  ) : null
}
