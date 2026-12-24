import { useState } from "react"

import { Button, Stack, Typography } from "@mui/material"
import { kycRoleProviderFactoryAbi } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import { isAddressEqual } from "viem"

import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useHooksTransaction } from "@/hooks/useHooksTransaction"
import { useKycMarketAuthorization } from "@/hooks/useKycMarketAuthorization"
import { getKycFactoryAddress } from "@/lib/kyc/deployments"
import {
  buildAuthorizeHooksTx,
  type KycHooksTarget,
  readKycMarketAuthorization,
} from "@/lib/kyc/marketAuthorization"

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
  chainId,
  state,
  reserveNext,
  refresh,
}: {
  chainId: number
  state: Authorization
  reserveNext: boolean
  refresh: ReturnType<typeof useKycMarketAuthorization>["refetch"]
}) {
  const { t } = useTranslation()
  const { authority, canWrite, send, errorMessage, sender } =
    useHooksTransaction({
      chainId,
      hooks: state.hooks,
    })
  const { isWrongNetwork } = useCurrentNetwork()
  const isAuthority =
    !!sender &&
    !!authority.data &&
    sender.toLowerCase() === authority.data.toLowerCase()
  const [checking, setChecking] = useState(false)
  const [changed, setChanged] = useState(false)
  const pending = checking || send.isPending
  const action = reserveNext ? "borrower.kyc.reserve" : "borrower.kyc.authorize"

  const submit = async () => {
    const factory = getKycFactoryAddress(chainId)
    if (!factory) return
    send.reset()
    setChanged(false)
    setChecking(true)
    const fresh = await refresh().finally(() => setChecking(false))
    if (!fresh.isSuccess) return
    if (
      !fresh.data?.canAuthorize ||
      fresh.data.target !== state.target ||
      fresh.data.slotsNeeded !== state.slotsNeeded ||
      !authority.data ||
      !isAddressEqual(fresh.data.borrower, authority.data)
    ) {
      setChanged(true)
      return
    }
    send.mutate({
      ...buildAuthorizeHooksTx(
        factory,
        state.hooksFactory,
        state.hooks,
        state.target,
        fresh.data.claims,
      ),
      intent: ["kycAuthorize", state.hooks, String(state.target)],
      errorAbi: kycRoleProviderFactoryAbi,
    })
  }

  const failure = changed
    ? t("borrower.kyc.authorizationChanged")
    : errorMessage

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
          {t("borrower.kyc.reuseSlot", { count: state.reusable })}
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
      {authority.isSuccess && !canWrite && (
        <Typography variant="text3">
          {isAuthority && isWrongNetwork
            ? t("common.kyc.network")
            : t("borrower.kyc.connectBorrower", { address: state.borrower })}
        </Typography>
      )}
      {authority.isError && <ReadError retry={() => authority.refetch()} />}
      <Button
        variant="contained"
        onClick={submit}
        disabled={!canWrite || !state.canAuthorize || pending}
      >
        {pending ? t("common.kyc.pending") : t(action)}
      </Button>
      {failure && (
        <Typography role="alert" variant="text3">
          {failure}
        </Typography>
      )}
    </Stack>
  )
}

export function KycHooksAuthorization({
  chainId,
  target,
  reserveNext = false,
}: {
  chainId: number
  target: KycHooksTarget
  reserveNext?: boolean
}) {
  const { t } = useTranslation()
  const status = useKycMarketAuthorization(chainId, target, reserveNext)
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
      chainId={chainId}
      state={status.data}
      reserveNext={reserveNext}
      refresh={status.refetch}
    />
  )
}
