/* eslint-disable no-bitwise */
import { useState } from "react"

import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  Typography,
} from "@mui/material"
import { useQuery } from "@tanstack/react-query"
import {
  KycBanks,
  KycMasks,
  kycRegistryAbi,
  type SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import type { Address, PublicClient } from "viem"
import { usePublicClient } from "wagmi"

import { AuthorityStatus } from "@/components/RoleProviders/AuthorityStatus"
import { QueryKeys } from "@/config/query-keys"
import type { useHooksTransaction } from "@/hooks/useHooksTransaction"
import {
  buildSyncCoreFlagsTx,
  changeLenderFlag,
  EDITABLE_LENDER_MASK,
  FLAG_GROUPS,
  LENDER_FLAGS,
  lenderFlagUpdate,
  type LenderFlagEdits,
  readKycLenderBank,
} from "@/lib/kyc/lenderRegistry"

export function EditLenderFlagsDialog({
  chainId,
  account,
  registry,
  tx,
  onClose,
}: {
  chainId: SupportedChainId
  account: Address
  registry: Address
  tx: ReturnType<typeof useHooksTransaction>
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [edits, setEdits] = useState<LenderFlagEdits>({})
  const publicClient = usePublicClient({ chainId })
  const { send, canWrite } = tx
  const bank = useQuery({
    queryKey: QueryKeys.Kyc.GET_KYC_LENDER_BANK(chainId, registry, account),
    enabled: !!publicClient,
    queryFn: () =>
      readKycLenderBank(
        publicClient as PublicClient,
        registry,
        account,
        KycBanks.core,
      ),
    refetchInterval: 30_000,
  })
  const { flags, setMask, clearMask } = lenderFlagUpdate(
    bank.data?.flags ?? 0n,
    edits,
  )
  const otherFlags = flags & ~(EDITABLE_LENDER_MASK | KycMasks.sanctioned)
  const conflictingCountries =
    !!(flags & KycMasks.countryUS) && !!(flags & KycMasks.countryNonUS)
  const canSave =
    canWrite &&
    bank.isSuccess &&
    !!(setMask | clearMask) &&
    !conflictingCountries &&
    !send.isPending

  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      aria-labelledby="registry-flags-title"
      onClose={send.isPending ? undefined : onClose}
    >
      <DialogTitle id="registry-flags-title">
        {t("admin.registry.edit")}
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography
            variant="text3Highlighted"
            sx={{ overflowWrap: "anywhere" }}
          >
            {account}
          </Typography>
          {bank.isPending && (
            <Typography variant="text3" role="status">
              {t("common.kyc.checking")}
            </Typography>
          )}
          {bank.isError && (
            <Typography variant="text3" role="alert">
              {t("admin.registry.readError")}{" "}
              <Button
                variant="text"
                disabled={bank.isFetching}
                onClick={() => bank.refetch()}
              >
                {t("common.buttons.retry")}
              </Button>
            </Typography>
          )}
          {bank.data && (
            <>
              {!bank.data.registered && (
                <Typography variant="text3">
                  {t("admin.registry.firstFlag")}
                </Typography>
              )}
              <Typography variant="text3">
                {t(
                  bank.data.flags & KycMasks.sanctioned
                    ? "admin.registry.sanctionSet"
                    : "admin.registry.sanctionClear",
                )}
              </Typography>
              {FLAG_GROUPS.map(({ title, flags: group }) => (
                <Box
                  key={title}
                  component="fieldset"
                  sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}
                >
                  <Typography component="legend" variant="title3">
                    {t(title)}
                  </Typography>
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                      columnGap: 2,
                    }}
                  >
                    {group.map((flag) => {
                      const mask = KycMasks[flag]
                      const expiry = bank.data?.expiries.find(
                        ({ bit }) => 1n << BigInt(bit) === mask,
                      )
                      return (
                        <FormControlLabel
                          key={flag}
                          disabled={
                            !canWrite || !bank.isSuccess || send.isPending
                          }
                          sx={{ m: 0, gap: 1, minHeight: 36 }}
                          control={
                            <Checkbox
                              checked={!!(flags & mask)}
                              onChange={(_, enabled) =>
                                setEdits((previous) =>
                                  changeLenderFlag(previous, flag, enabled),
                                )
                              }
                            />
                          }
                          label={
                            <Stack>
                              <Typography variant="text3">
                                {t(LENDER_FLAGS[flag])}
                              </Typography>
                              {expiry && (
                                <Typography variant="text4">
                                  {t("admin.registry.expiry", {
                                    date: new Date(
                                      Number(expiry.expiresAt) * 1000,
                                    ).toUTCString(),
                                  })}
                                </Typography>
                              )}
                            </Stack>
                          }
                        />
                      )
                    })}
                  </Box>
                </Box>
              ))}
              {conflictingCountries && (
                <Typography variant="text3" role="alert">
                  {t("admin.registry.countryConflict")}
                </Typography>
              )}
              {otherFlags !== 0n && (
                <Typography variant="text3" sx={{ overflowWrap: "anywhere" }}>
                  {t("admin.registry.otherFlags", {
                    mask: `0x${otherFlags.toString(16)}`,
                  })}
                </Typography>
              )}
              <Typography variant="text3">
                {t("admin.registry.sourceHelp")}
              </Typography>
              {bank.data.expiries.length > 0 && (
                <Typography variant="text3">
                  {t("admin.registry.expiryHelp")}
                </Typography>
              )}
            </>
          )}
          <AuthorityStatus tx={tx} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="text" disabled={send.isPending} onClick={onClose}>
          {t("common.buttons.close")}
        </Button>
        <Button
          variant="contained"
          disabled={!canSave}
          onClick={() => {
            if (!canSave) return
            send.mutate(
              {
                ...buildSyncCoreFlagsTx(registry, account, setMask, clearMask),
                intent: ["kycSyncFlags", account],
                errorAbi: kycRegistryAbi,
              },
              { onSuccess: onClose },
            )
          }}
        >
          {t("admin.registry.save")}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
