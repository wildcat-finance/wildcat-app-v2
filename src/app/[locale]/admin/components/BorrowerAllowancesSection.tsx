import { useState } from "react"

import { Box, Button, Stack, TextField, Typography } from "@mui/material"
import { useQuery } from "@tanstack/react-query"
import {
  getDeploymentAddress,
  getKycBorrowerAllowance,
  hasDeploymentAddress,
  prepareSetKycBorrowerAllowance,
  type SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import { type Address, getAddress, isAddress, zeroAddress } from "viem"

import { InputLabel } from "@/components/InputLabel"
import { AuthorityStatus } from "@/components/RoleProviders/AuthorityStatus"
import { useRoleProviderAdmin } from "@/hooks/useRoleProviderAdmin"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"

function AllowanceForm({
  chainId,
  factory,
}: {
  chainId: SupportedChainId
  factory: Address
}) {
  const { t } = useTranslation()
  const [addressInput, setAddressInput] = useState("")
  const [draft, setDraft] = useState<string>()
  const borrower =
    isAddress(addressInput) && addressInput !== zeroAddress
      ? getAddress(addressInput)
      : undefined
  const admin = useRoleProviderAdmin(chainId, factory, "kycFactory")
  const { provider, transaction } = admin
  const lookup = useQuery({
    queryKey: ["kycFactory", chainId, factory, "borrowerAllowance", borrower],
    enabled: !!provider && !!borrower,
    queryFn: () => getKycBorrowerAllowance(provider!, factory, borrower!),
    refetchInterval: 30_000,
  })
  const current = lookup.data
  const input = draft ?? String(current?.allowance ?? "")
  const newTotal = Number(input)
  const validTotal = /^\d+$/.test(input) && newTotal <= 0xffffffff
  const canSave =
    admin.canWrite &&
    lookup.isSuccess &&
    validTotal &&
    newTotal !== current?.allowance &&
    !transaction.isPending

  return (
    <Stack spacing={2}>
      <InputLabel htmlFor="kyc-borrower" label={t("admin.allowances.address")}>
        <TextField
          id="kyc-borrower"
          placeholder={t("common.kyc.addressPlaceholder")}
          autoComplete="off"
          inputProps={{ spellCheck: false, autoCapitalize: "none" }}
          value={addressInput}
          disabled={transaction.isPending}
          error={!!addressInput && !borrower}
          helperText={
            addressInput && !borrower && t("common.kyc.invalidAddress")
          }
          onChange={(event) => {
            setAddressInput(event.target.value.trim())
            setDraft(undefined)
            transaction.reset()
          }}
          sx={{ height: "auto" }}
        />
      </InputLabel>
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
              transaction.mutate(
                prepareSetKycBorrowerAllowance(factory, borrower, newTotal),
                {
                  onSuccess: () => setDraft(undefined),
                },
              )
            }}
          >
            <InputLabel
              htmlFor="kyc-allowance"
              label={t("admin.allowances.newTotal")}
            >
              <TextField
                id="kyc-allowance"
                inputProps={{ inputMode: "numeric" }}
                disabled={!admin.canWrite || transaction.isPending}
                value={input}
                error={!!input && !validTotal}
                helperText={
                  input && !validTotal && t("admin.allowances.invalidTotal")
                }
                onChange={(event) => {
                  setDraft(event.target.value)
                  transaction.reset()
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
      <AuthorityStatus admin={admin} />
    </Stack>
  )
}

export function BorrowerAllowancesSection() {
  const { t } = useTranslation()
  const { chainId } = useSelectedNetwork()
  return (
    <Stack spacing={2} sx={{ maxWidth: 520, py: 3 }}>
      <Typography component="h1" variant="title2">
        {t("admin.allowances.title")}
      </Typography>
      {hasDeploymentAddress(chainId, "KYCRoleProviderFactory") ? (
        <>
          <Typography variant="text3">
            {t("admin.allowances.description")}
          </Typography>
          <AllowanceForm
            key={chainId}
            chainId={chainId}
            factory={getAddress(
              getDeploymentAddress(chainId, "KYCRoleProviderFactory"),
            )}
          />
        </>
      ) : (
        <Typography variant="text3">{t("admin.kyc.unsupported")}</Typography>
      )}
    </Stack>
  )
}
