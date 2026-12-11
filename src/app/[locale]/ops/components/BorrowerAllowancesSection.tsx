"use client"

import { useState } from "react"

import { Box, Button, Stack, TextField, Typography } from "@mui/material"
import { useQuery } from "@tanstack/react-query"
import {
  kycRoleProviderFactoryAbi,
  type SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import type { Address, PublicClient } from "viem"
import { usePublicClient } from "wagmi"

import { InputLabel } from "@/components/InputLabel"
import { AuthorityStatus } from "@/components/RoleProviders/AuthorityStatus"
import { QueryKeys } from "@/config/query-keys"
import { useHooksTransaction } from "@/hooks/useHooksTransaction"
import {
  buildSetBorrowerAllowanceTx,
  readKycBorrowerAllowance,
} from "@/lib/kyc/borrowerAllowance"

import { BorrowerAllowancePicker } from "./BorrowerAllowancePicker"

function AllowanceForm({
  chainId,
  factory,
}: {
  chainId: SupportedChainId
  factory: Address
}) {
  const { t } = useTranslation()
  const [borrower, setBorrower] = useState<Address>()
  const [draft, setDraft] = useState<string>()
  const publicClient = usePublicClient({ chainId }) as PublicClient | undefined
  const tx = useHooksTransaction({
    chainId,
    admin: { kind: "kycFactory", contract: factory },
  })
  const { send } = tx
  const lookup = useQuery({
    queryKey: QueryKeys.Kyc.GET_KYC_BORROWER_ALLOWANCE(
      chainId,
      factory,
      borrower,
    ),
    enabled: !!publicClient && !!borrower,
    queryFn: () =>
      readKycBorrowerAllowance(
        publicClient as PublicClient,
        factory,
        borrower as Address,
      ),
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
    <Stack spacing={2}>
      <BorrowerAllowancePicker
        chainId={chainId}
        publicClient={publicClient}
        selected={borrower}
        disabled={send.isPending}
        onSelect={(address) => {
          if (address === borrower || send.isPending) return
          setBorrower(address)
          setDraft(undefined)
          send.reset()
        }}
      />
      {borrower && lookup.isPending && (
        <Typography role="status" variant="text3">
          {t("common.kyc.checking")}
        </Typography>
      )}
      {lookup.isError && (
        <Typography role="alert" variant="text3">
          {t("admin.allowances.lookupError")}{" "}
          <Button
            variant="text"
            disabled={lookup.isFetching}
            onClick={() => lookup.refetch()}
          >
            {t("common.buttons.retry")}
          </Button>
        </Typography>
      )}
      {borrower && current && (
        <>
          <Box
            component="dl"
            sx={{ display: "flex", flexWrap: "wrap", gap: 3, m: 0 }}
          >
            {[
              [t("admin.allowances.current"), current.allowance],
              [t("admin.allowances.used"), current.usedSlots],
              [
                t("admin.allowances.available"),
                Math.max(0, current.allowance - current.usedSlots),
              ],
            ].map(([label, value]) => (
              <Box key={label}>
                <Typography component="dt" variant="text3">
                  {label}
                </Typography>
                <Typography component="dd" variant="title3" sx={{ m: 0 }}>
                  {value}
                </Typography>
              </Box>
            ))}
          </Box>
          <Stack
            component="form"
            spacing={2}
            alignItems="flex-start"
            onSubmit={(event) => {
              event.preventDefault()
              if (!canSave) return
              send.mutate(
                {
                  ...buildSetBorrowerAllowanceTx(factory, borrower, newTotal),
                  intent: [
                    "kycSetBorrowerAllowance",
                    borrower,
                    String(newTotal),
                  ],
                  errorAbi: kycRoleProviderFactoryAbi,
                },
                {
                  onSuccess: () => setDraft(undefined),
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
                disabled={!tx.canWrite || send.isPending}
                value={input}
                error={!!input && !validTotal}
                helperText={
                  input && !validTotal && t("admin.allowances.invalidTotal")
                }
                onChange={(event) => {
                  setDraft(event.target.value)
                  send.reset()
                }}
                sx={{ height: "auto" }}
              />
            </InputLabel>
            {validTotal && newTotal < current.usedSlots && (
              <Typography variant="text3">
                {t("admin.allowances.belowUsage")}
              </Typography>
            )}
            <Button type="submit" variant="contained" disabled={!canSave}>
              {t("admin.allowances.save")}
            </Button>
          </Stack>
        </>
      )}
      <AuthorityStatus tx={tx} />
    </Stack>
  )
}

export function BorrowerAllowancesSection({
  chainId,
  factory,
}: {
  chainId: SupportedChainId
  factory: Address
}) {
  const { t } = useTranslation()
  return (
    <Stack spacing={2} sx={{ maxWidth: 520, py: 3 }}>
      <Typography component="h1" variant="title2">
        {t("admin.allowances.title")}
      </Typography>
      <Typography variant="text3">
        {t("admin.allowances.description")}
      </Typography>
      <AllowanceForm key={chainId} chainId={chainId} factory={factory} />
    </Stack>
  )
}
