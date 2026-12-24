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

import { dialogStyle } from "@/app/[locale]/admin/style"
import { AuthorityStatus } from "@/components/RoleProviders/AuthorityStatus"
import { NETWORKS_BY_ID } from "@/config/network"
import { QueryKeys } from "@/config/query-keys"
import type { useHooksTransaction } from "@/hooks/useHooksTransaction"
import {
  buildSyncCoreFlagsTx,
  canUpdateCoreFlags,
  changeLenderFlag,
  EDITABLE_LENDER_MASK,
  FLAG_GROUPS,
  LENDER_FLAGS,
  lenderFlagUpdate,
  type LenderFlagEdits,
  readKycLenderBank,
} from "@/lib/kyc/lenderRegistry"
import { COLORS } from "@/theme/colors"
import { dayjs } from "@/utils/dayjs"

import { Wallet } from "./Directory"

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
  const network = NETWORKS_BY_ID[chainId]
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
  const changedLabels = (mask: bigint) => {
    const labels = FLAG_GROUPS.flatMap((group) =>
      group.flags
        .filter((flag) => !!(mask & KycMasks[flag]))
        .map((flag) => t(LENDER_FLAGS[flag])),
    )
    if (mask & KycMasks.sanctioned) labels.push("Sanctioned")
    return labels.join(", ")
  }
  const added = changedLabels(setMask)
  const removed = changedLabels(clearMask & (bank.data?.flags ?? 0n))
  const otherFlags = flags & ~(EDITABLE_LENDER_MASK | KycMasks.sanctioned)
  const conflictingCountries =
    !!(flags & KycMasks.countryUS) && !!(flags & KycMasks.countryNonUS)
  const canSave =
    canWrite &&
    bank.isSuccess &&
    !!(setMask | clearMask) &&
    canUpdateCoreFlags(chainId, setMask | clearMask) &&
    !conflictingCountries &&
    !send.isPending

  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      sx={dialogStyle}
      data-hj-suppress
      aria-labelledby="registry-flags-title"
      onClose={send.isPending ? undefined : onClose}
    >
      <DialogTitle
        id="registry-flags-title"
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
        }}
      >
        {t("admin.registry.edit")}
        <Typography variant="text3" color={COLORS.blackRock07}>
          {network.name}
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.5}>
          <Wallet address={account} />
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
              {network.isTestnet ? (
                <FormControlLabel
                  disabled={!canWrite || !bank.isSuccess || send.isPending}
                  sx={{ m: 0, gap: "6px", "& .MuiCheckbox-root": { p: "3px" } }}
                  control={
                    <Checkbox
                      checked={!!(flags & KycMasks.sanctioned)}
                      onChange={(_, enabled) =>
                        setEdits((previous) =>
                          changeLenderFlag(previous, "sanctioned", enabled),
                        )
                      }
                      inputProps={{ "aria-label": "Sanctioned" }}
                    />
                  }
                  label={
                    <Typography variant="text3Highlighted">
                      Sanctioned
                      <Typography variant="text3" color={COLORS.blackRock07}>
                        {" "}
                        · Testnet registry only
                      </Typography>
                    </Typography>
                  }
                />
              ) : (
                <Typography
                  variant="text3"
                  color={
                    bank.data.flags & KycMasks.sanctioned
                      ? COLORS.dullRed
                      : COLORS.blackRock07
                  }
                >
                  {t(
                    bank.data.flags & KycMasks.sanctioned
                      ? "admin.registry.sanctionSet"
                      : "admin.registry.sanctionClear",
                  )}
                </Typography>
              )}
              {FLAG_GROUPS.map(({ title, flags: group }) => (
                <Box
                  key={title}
                  component="fieldset"
                  sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}
                >
                  <Typography
                    component="legend"
                    variant="text2Highlighted"
                    sx={{ mb: "6px" }}
                  >
                    {t(title)}
                    {title === "admin.registry.provenance" &&
                      !network.isTestnet && (
                        <Typography variant="text3" color={COLORS.blackRock07}>
                          {" "}
                          · Managed by the keeper
                        </Typography>
                      )}
                  </Typography>
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                      gap: "6px",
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
                            send.isPending ||
                            !canUpdateCoreFlags(chainId, mask)
                          }
                          sx={{
                            m: 0,
                            gap: "6px",
                            minHeight: 36,
                            p: "5px 8px",
                            borderRadius: "8px",
                            border: "1px solid",
                            borderColor: COLORS.whiteLilac,
                            bgcolor:
                              flags & mask ? COLORS.zircon : COLORS.white,
                            "& .MuiCheckbox-root": { p: "3px" },
                            "& .Mui-checked": { color: COLORS.ultramarineBlue },
                            "&:focus-within": {
                              borderColor: COLORS.ultramarineBlue,
                            },
                          }}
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
                              {expiry &&
                                !!(
                                  bank.data?.flags && bank.data.flags & mask
                                ) && (
                                  <Typography
                                    variant="text4"
                                    color={COLORS.blackRock07}
                                  >
                                    {t("admin.registry.expiry", {
                                      date: dayjs
                                        .unix(Number(expiry.expiresAt))
                                        .utc()
                                        .format("MMM D, YYYY HH:mm:ss [UTC]"),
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
              {network.isTestnet && (
                <Typography variant="text3" color={COLORS.blackRock07}>
                  Editing other flags leaves the selected data sources
                  unchanged.
                </Typography>
              )}
              {!!(bank.data.expiringMask & bank.data.flags) && (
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
        {(added || removed) && (
          <Box role="status" sx={{ flex: "1 1 100%" }}>
            {added && (
              <Typography variant="text3" component="p">
                <strong>Set</strong> · {added}
              </Typography>
            )}
            {removed && (
              <Typography variant="text3" component="p" color={COLORS.dullRed}>
                <strong>Clear</strong> · {removed}
              </Typography>
            )}
          </Box>
        )}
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
                ...buildSyncCoreFlagsTx(
                  chainId,
                  registry,
                  account,
                  setMask,
                  clearMask,
                ),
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
