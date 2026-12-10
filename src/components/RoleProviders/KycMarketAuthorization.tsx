import { Button, Stack, Typography } from "@mui/material"
import {
  prepareAuthorizeKycHooks,
  SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import { isAddressEqual } from "viem"

import { useKycMarketAuthorization } from "@/hooks/useKycMarketAuthorization"
import { useRoleProviderAdmin } from "@/hooks/useRoleProviderAdmin"
import {
  type KycHooksTarget,
  readKycMarketAuthorization,
  sepoliaKycFactory,
} from "@/lib/kyc/marketAuthorization"

const chainId = SupportedChainId.Sepolia

type Authorization = NonNullable<
  Awaited<ReturnType<typeof readKycMarketAuthorization>>
>

function ReadError({ retry }: { retry: () => void }) {
  const { t } = useTranslation()
  return (
    <Typography variant="text3" role="alert">
      {t("borrower.kyc.readError")}{" "}
      <Button onClick={retry}>{t("common.buttons.retry")}</Button>
    </Typography>
  )
}

function AuthorizeButton({
  state,
  reserveNext,
  refresh,
}: {
  state: Authorization
  reserveNext: boolean
  refresh: ReturnType<typeof useKycMarketAuthorization>["refetch"]
}) {
  const { t } = useTranslation()
  const admin = useRoleProviderAdmin(chainId, state.hooks, "kycAuthorization")
  const action = reserveNext ? "borrower.kyc.reserve" : "borrower.kyc.authorize"
  const submit = () =>
    admin.transaction.mutate(async () => {
      const fresh = await refresh({ throwOnError: true })
      if (
        !fresh.data?.canAuthorize ||
        fresh.data.target !== state.target ||
        fresh.data.slotsNeeded !== state.slotsNeeded ||
        !admin.actor ||
        !isAddressEqual(fresh.data.borrower, admin.actor)
      )
        throw Error(t("borrower.kyc.authorizationChanged"))
      return prepareAuthorizeKycHooks(
        sepoliaKycFactory,
        state.hooksFactory,
        state.hooks,
        state.target,
        fresh.data.claims,
      )
    })
  return (
    <Stack spacing={1} alignItems="flex-start">
      <Typography variant="text3">
        {t(
          reserveNext
            ? "borrower.kyc.reserveHelp"
            : "borrower.kyc.authorizeHelp",
          { count: state.slotsNeeded },
        )}
      </Typography>
      {state.canAuthorize && state.reusable > 0 && (
        <Typography variant="text3">
          {t("borrower.kyc.reuseSlot", { count: state.claims.length })}
        </Typography>
      )}
      {!state.canAuthorize && (
        <Typography variant="text3" role="status">
          {t(
            !state.enoughSlots
              ? "borrower.kyc.insufficientSlots"
              : "borrower.kyc.unavailableAuthorization",
            { count: state.available },
          )}
        </Typography>
      )}
      {admin.authority.isSuccess && !admin.canWrite && (
        <Typography variant="text3">
          {t("borrower.kyc.connectBorrower", { address: state.borrower })}
        </Typography>
      )}
      {admin.authority.isError && (
        <ReadError retry={() => admin.authority.refetch()} />
      )}
      <Button
        variant="contained"
        onClick={submit}
        disabled={
          !admin.canWrite || !state.canAuthorize || admin.transaction.isPending
        }
      >
        {admin.transaction.isPending ? t("common.kyc.pending") : t(action)}
      </Button>
      {admin.transactionError && (
        <Typography role="alert" variant="text3">
          {admin.transactionError}
        </Typography>
      )}
    </Stack>
  )
}

export function KycHooksAuthorization({
  target,
  reserveNext = false,
}: {
  target: KycHooksTarget
  reserveNext?: boolean
}) {
  const { t } = useTranslation()
  const status = useKycMarketAuthorization(target, reserveNext)
  if (status.isError) return <ReadError retry={() => status.refetch()} />
  if (!status.data) return null
  if (status.data.covered)
    return reserveNext ? (
      <Typography variant="text3" role="status">
        {t("borrower.kyc.reserved")}
      </Typography>
    ) : null
  return (
    <AuthorizeButton
      state={status.data}
      reserveNext={reserveNext}
      refresh={status.refetch}
    />
  )
}
