import { useState } from "react"

import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import { useQuery } from "@tanstack/react-query"
import {
  getKycPolicyHash,
  kycRoleProviderFactoryAbi,
  prepareDeployKycPolicy,
  type SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import { type Address, zeroAddress } from "viem"

import { InputLabel } from "@/components/InputLabel"
import { AuthorityStatus } from "@/components/RoleProviders/AuthorityStatus"
import { NETWORKS_BY_ID } from "@/config/network"
import type { useRoleProviderAdmin } from "@/hooks/useRoleProviderAdmin"
import {
  buildKycPolicy,
  type FlagRule,
  type FlagRules,
  policyFlags,
  POLICY_FLAGS,
} from "@/lib/kyc/policyCatalog"

export function CreateKycPolicyDialog({
  admin,
  chainId,
  factory,
  onClose,
  onDeployed,
}: {
  admin: ReturnType<typeof useRoleProviderAdmin>
  chainId: SupportedChainId
  factory: Address
  onClose: () => void
  onDeployed: () => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState("")
  const [rules, setRules] = useState<FlagRules>({})
  const { canWrite, publicClient, transaction } = admin
  const banks = buildKycPolicy(rules)
  const hasRequired = banks[0].requiredMask !== 0n
  const hash = getKycPolicyHash(banks)
  const match = useQuery({
    queryKey: ["kycFactory", chainId, factory, "policyHash", hash],
    enabled: !!publicClient && hasRequired,
    queryFn: () =>
      publicClient!.readContract({
        address: factory,
        abi: kycRoleProviderFactoryAbi,
        functionName: "policyProvider",
        args: [hash],
      }),
  })
  const existing =
    match.data && match.data !== zeroAddress ? match.data : undefined
  const canDeploy =
    canWrite &&
    !!name.trim() &&
    hasRequired &&
    match.isSuccess &&
    match.data === zeroAddress &&
    !transaction.isPending

  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="kyc-create-title"
    >
      <DialogTitle id="kyc-create-title">{t("admin.kyc.create")}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <InputLabel htmlFor="kyc-name" label={t("admin.kyc.name")}>
            <TextField
              id="kyc-name"
              autoFocus
              value={name}
              disabled={transaction.isPending}
              onChange={(event) => setName(event.target.value)}
            />
          </InputLabel>
          <Typography variant="text3">{t("admin.kyc.ruleHelp")}</Typography>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
              gap: 2,
            }}
          >
            {policyFlags.map((flag) => (
              <InputLabel
                key={flag}
                htmlFor={`kyc-${flag}`}
                label={t(POLICY_FLAGS[flag])}
              >
                <TextField
                  id={`kyc-${flag}`}
                  select
                  SelectProps={{ native: true }}
                  value={rules[flag] ?? "ignored"}
                  disabled={transaction.isPending}
                  onChange={(event) =>
                    setRules({
                      ...rules,
                      [flag]: event.target.value as FlagRule,
                    })
                  }
                >
                  <option value="ignored">{t("admin.kyc.ignore")}</option>
                  <option value="required">{t("admin.kyc.require")}</option>
                  <option value="forbidden">{t("admin.kyc.forbid")}</option>
                </TextField>
              </InputLabel>
            ))}
          </Box>
          <Typography variant="text3">
            {t("admin.kyc.restrictionHelp")}
          </Typography>
          {existing && (
            <Typography
              variant="text3"
              role="status"
              sx={{ overflowWrap: "anywhere" }}
            >
              {t("admin.kyc.existing")}{" "}
              <Link
                href={`${NETWORKS_BY_ID[chainId].blockExplorerUrl}/address/${existing}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {existing}
              </Link>
            </Typography>
          )}
          {match.isError && (
            <Typography variant="text3" role="alert">
              {t("admin.kyc.lookupError")}{" "}
              <Button
                variant="text"
                disabled={match.isFetching}
                onClick={() => match.refetch()}
              >
                {t("common.buttons.retry")}
              </Button>
            </Typography>
          )}
          <AuthorityStatus admin={admin} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="text" onClick={onClose}>
          {t("common.buttons.close")}
        </Button>
        <Button
          variant="contained"
          disabled={!canDeploy}
          onClick={() => {
            if (!canDeploy) return
            transaction.mutate(
              prepareDeployKycPolicy(factory, name.trim(), banks),
              {
                onSuccess: onDeployed,
                onError: () => {
                  match.refetch()
                },
              },
            )
          }}
        >
          {t(
            hasRequired && match.isLoading
              ? "admin.kyc.checkingRules"
              : "admin.kyc.deploy",
          )}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
