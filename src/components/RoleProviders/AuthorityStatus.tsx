import { Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import type { useRoleProviderAdmin } from "@/hooks/useRoleProviderAdmin"
import { COLORS } from "@/theme/colors"

export function AuthorityStatus({
  admin,
  showTransaction = true,
}: {
  admin: ReturnType<typeof useRoleProviderAdmin>
  /** False while another control reports the latest transaction itself. */
  showTransaction?: boolean
}) {
  const { t } = useTranslation()
  const {
    isKeeperRole,
    authority,
    actor,
    correctChain,
    canWrite,
    transaction,
    transactionError,
  } = admin
  if (showTransaction && transactionError)
    return (
      <Typography variant="text3" color={COLORS.wildWatermelon} role="alert">
        {transactionError}
      </Typography>
    )
  let message
  if (!actor)
    message = t(
      isKeeperRole ? "admin.registry.connectKeeper" : "common.kyc.connect",
    )
  else if (!correctChain) message = t("common.kyc.network")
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
  else if (!canWrite)
    message = isKeeperRole
      ? t("admin.registry.keeperOnly")
      : t("common.kyc.adminOnly", { address: authority.data })
  else if (showTransaction && transaction.isPending)
    message = t("common.kyc.pending")
  else if (showTransaction && transaction.isSuccess)
    message = t("common.kyc.confirmed")
  return message ? (
    <Typography variant="text3" role="status" sx={{ overflowWrap: "anywhere" }}>
      {message}
    </Typography>
  ) : null
}
