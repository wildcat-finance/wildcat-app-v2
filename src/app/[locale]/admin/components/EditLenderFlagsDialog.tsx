/* eslint-disable no-bitwise -- The registry stores flags in uint256 banks. */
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
  getKycLenderBank,
  KycBanks,
  KycMasks,
  KycSources,
  prepareSyncKycFlags,
  SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import type { Address } from "viem"

import { AuthorityStatus } from "@/components/RoleProviders/AuthorityStatus"
import type { useRoleProviderAdmin } from "@/hooks/useRoleProviderAdmin"
import {
  changeLenderFlag,
  EDITABLE_LENDER_MASK,
  FLAG_GROUPS,
  LENDER_FLAGS,
  lenderFlagUpdate,
  type LenderFlagEdits,
} from "@/lib/kyc/lenderRegistry"

export function EditLenderFlagsDialog({
  account,
  registry,
  admin,
  onClose,
}: {
  account: Address
  registry: Address
  admin: ReturnType<typeof useRoleProviderAdmin>
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [edits, setEdits] = useState<LenderFlagEdits>({})
  const { provider, transaction, canWrite } = admin
  const bank = useQuery({
    queryKey: [
      "kycRegistry",
      SupportedChainId.Sepolia,
      registry,
      "coreFlags",
      account,
    ],
    enabled: !!provider,
    queryFn: () =>
      getKycLenderBank(provider!, registry, account, KycBanks.core),
    refetchInterval: 30_000,
  })
  const { flags, setMask, clearMask } = lenderFlagUpdate(
    bank.data?.flags ?? 0n,
    edits,
  )
  const otherFlags = flags & ~EDITABLE_LENDER_MASK
  const conflictingCountries =
    !!(flags & KycMasks.countryUS) && !!(flags & KycMasks.countryNonUS)
  const canSave =
    canWrite &&
    bank.isSuccess &&
    !!(setMask | clearMask) &&
    !conflictingCountries &&
    !transaction.isPending

  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      aria-labelledby="registry-flags-title"
      onClose={transaction.isPending ? undefined : onClose}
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
                            !canWrite ||
                            !bank.isSuccess ||
                            transaction.isPending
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
          <AuthorityStatus admin={admin} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button
          variant="text"
          disabled={transaction.isPending}
          onClick={onClose}
        >
          {t("common.buttons.close")}
        </Button>
        <Button
          variant="contained"
          disabled={!canSave}
          onClick={() => {
            if (!canSave) return
            transaction.mutate(
              prepareSyncKycFlags(registry, {
                updates: [
                  {
                    account,
                    bank: KycBanks.core,
                    setMask,
                    clearMask,
                    sourceId: KycSources.wildcat,
                  },
                ],
              }),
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
