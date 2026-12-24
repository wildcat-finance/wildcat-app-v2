import { useState } from "react"

import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import { useQuery } from "@tanstack/react-query"
import {
  kycRoleProviderFactoryAbi,
  type SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import type { Address, PublicClient } from "viem"
import { usePublicClient } from "wagmi"

import { dialogStyle } from "@/app/[locale]/admin/style"
import { InputLabel } from "@/components/InputLabel"
import { AuthorityStatus } from "@/components/RoleProviders/AuthorityStatus"
import { NETWORKS_BY_ID } from "@/config/network"
import { QueryKeys } from "@/config/query-keys"
import type { useHooksTransaction } from "@/hooks/useHooksTransaction"
import {
  buildSetBorrowerAllowanceTx,
  readKycBorrowerAllowance,
} from "@/lib/kyc/borrowerAllowance"
import { COLORS } from "@/theme/colors"

import { QueryError, Wallet } from "./Directory"

export function AllowanceDialog({
  chainId,
  factory,
  borrower,
  name,
  tx,
  onClose,
}: {
  chainId: SupportedChainId
  factory: Address
  borrower: Address
  name?: string
  tx: ReturnType<typeof useHooksTransaction>
  onClose: () => void
}) {
  const { t } = useTranslation()
  const publicClient = usePublicClient({ chainId })
  const [draft, setDraft] = useState<string>()
  const { send } = tx
  const lookup = useQuery({
    queryKey: QueryKeys.Kyc.GET_KYC_BORROWER_ALLOWANCE(
      chainId,
      factory,
      borrower,
    ),
    enabled: !!publicClient,
    queryFn: () =>
      readKycBorrowerAllowance(publicClient as PublicClient, factory, borrower),
    refetchInterval: 30_000,
  })
  const current = lookup.data
  const input = draft ?? String(current?.allowance ?? "")
  const newTotal = Number(input)
  const validTotal = /^\d+$/.test(input) && newTotal <= 0xffffffff
  const canSave =
    tx.canWrite &&
    lookup.isSuccess &&
    validTotal &&
    newTotal !== current?.allowance &&
    !send.isPending

  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      data-hj-suppress
      aria-labelledby="allowance-title"
      sx={dialogStyle}
      onClose={send.isPending ? undefined : onClose}
    >
      <DialogTitle id="allowance-title">Borrower allowance</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          <Typography variant="text2Highlighted">
            {name || "Borrower"} · {NETWORKS_BY_ID[chainId].name}
          </Typography>
          <Wallet address={borrower} />
          {lookup.isPending && (
            <Typography variant="text3" role="status">
              {t("common.kyc.checking")}
            </Typography>
          )}
          {lookup.isError && (
            <QueryError
              message={t("admin.allowances.lookupError")}
              retry={lookup.refetch}
            />
          )}
          {current && lookup.isSuccess && (
            <>
              <Box
                component="dl"
                sx={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3,1fr)",
                  gap: 1,
                  p: "14px",
                  borderRadius: "10px",
                  bgcolor: COLORS.whiteSmoke,
                }}
              >
                {[
                  ["Granted", current.allowance],
                  ["Used", current.usedSlots],
                  [
                    "Available",
                    Math.max(0, current.allowance - current.usedSlots),
                  ],
                ].map(([label, value]) => (
                  <div key={label}>
                    <Typography
                      component="dt"
                      variant="text3"
                      color={COLORS.blackRock07}
                    >
                      {label}
                    </Typography>
                    <Typography component="dd" variant="title3" sx={{ m: 0 }}>
                      {value}
                    </Typography>
                  </div>
                ))}
              </Box>
              {tx.canWrite && (
                <Box
                  component="form"
                  id="allowance-form"
                  onSubmit={(event) => {
                    event.preventDefault()
                    if (!canSave) return
                    send.mutate(
                      {
                        ...buildSetBorrowerAllowanceTx(
                          factory,
                          borrower,
                          newTotal,
                        ),
                        intent: [
                          "kycSetBorrowerAllowance",
                          borrower,
                          String(newTotal),
                        ],
                        errorAbi: kycRoleProviderFactoryAbi,
                      },
                      {
                        onSuccess: onClose,
                      },
                    )
                  }}
                >
                  <InputLabel label={t("admin.allowances.newTotal")}>
                    <TextField
                      id="kyc-allowance"
                      inputProps={{
                        inputMode: "numeric",
                        "aria-label": t("admin.allowances.newTotal"),
                      }}
                      disabled={send.isPending}
                      value={input}
                      error={!!input && !validTotal}
                      helperText={
                        input &&
                        !validTotal &&
                        t("admin.allowances.invalidTotal")
                      }
                      onChange={(event) => {
                        setDraft(event.target.value)
                        send.reset()
                      }}
                      sx={{ height: "auto" }}
                    />
                  </InputLabel>
                  {validTotal && newTotal !== current.allowance && (
                    <Typography
                      component="p"
                      variant="text3"
                      role="status"
                      mt="8px"
                      color={
                        newTotal < current.usedSlots
                          ? COLORS.amberText
                          : COLORS.blackRock07
                      }
                    >
                      {newTotal < current.usedSlots
                        ? t("admin.allowances.belowUsage")
                        : `Available slots after this change · ${
                            newTotal - current.usedSlots
                          }`}
                    </Typography>
                  )}
                </Box>
              )}
            </>
          )}
          <AuthorityStatus tx={tx} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={send.isPending}>
          {t("common.buttons.close")}
        </Button>
        {tx.canWrite && (
          <Button
            type="submit"
            form="allowance-form"
            variant="contained"
            disabled={!canSave}
          >
            {t("admin.allowances.save")}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}
