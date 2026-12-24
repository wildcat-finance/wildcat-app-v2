import { Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import type { useHooksTransaction } from "@/hooks/useHooksTransaction"
import { COLORS } from "@/theme/colors"

export function AuthorityStatus({
  tx,
  showTransaction = true,
}: {
  tx: ReturnType<typeof useHooksTransaction>
  showTransaction?: boolean
}) {
  const { t } = useTranslation()
  const { authority, canWrite, send, errorMessage, sender, isKeeperRole } = tx
  if (showTransaction && errorMessage)
    return (
      <Typography variant="text3" color={COLORS.wildWatermelon} role="alert">
        {errorMessage}
      </Typography>
    )
  let message
  if (!sender)
    message = t(
      isKeeperRole ? "admin.registry.connectKeeper" : "common.kyc.connect",
    )
  else if (authority.isError)
    return (
      <Typography variant="text3" color={COLORS.wildWatermelon} role="alert">
        {t(
          isKeeperRole
            ? "admin.registry.keeperError"
            : "common.kyc.authorityError",
        )}
      </Typography>
    )
  else if (authority.isPending)
    message = t(
      isKeeperRole
        ? "admin.registry.checkingKeeper"
        : "common.kyc.checkingAuthority",
    )
  else if (!canWrite) {
    if (authority.data && sender.toLowerCase() === authority.data.toLowerCase())
      message = t("common.kyc.network")
    else
      message = isKeeperRole
        ? t("admin.registry.keeperOnly")
        : t("common.kyc.adminOnly", { address: authority.data })
  } else if (showTransaction && send.isPending)
    message = t("common.kyc.pending")
  else if (showTransaction && send.isSuccess)
    message = t("common.kyc.confirmed")
  return message ? (
    <Typography variant="text3" role="status" sx={{ overflowWrap: "anywhere" }}>
      {message}
    </Typography>
  ) : null
}
