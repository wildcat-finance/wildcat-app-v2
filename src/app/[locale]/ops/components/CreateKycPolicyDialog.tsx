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
  type SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import { type Address, type PublicClient, zeroAddress } from "viem"
import { usePublicClient } from "wagmi"

import { dialogStyle } from "@/app/[locale]/admin/style"
import { InputLabel } from "@/components/InputLabel"
import { AuthorityStatus } from "@/components/RoleProviders/AuthorityStatus"
import { NETWORKS_BY_ID } from "@/config/network"
import { QueryKeys } from "@/config/query-keys"
import type { useHooksTransaction } from "@/hooks/useHooksTransaction"
import {
  buildDeployKycPolicyTx,
  buildKycPolicy,
  describeKycMask,
  type FlagRules,
  requiresVerified,
} from "@/lib/kyc/policyCatalog"
import { COLORS } from "@/theme/colors"

import { KycPolicyRuleGrid } from "./KycPolicyRuleGrid"

export function CreateKycPolicyDialog({
  tx,
  chainId,
  factory,
  onClose,
  onDeployed,
}: {
  tx: ReturnType<typeof useHooksTransaction>
  chainId: SupportedChainId
  factory: Address
  onClose: () => void
  onDeployed: () => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState("")
  const [rules, setRules] = useState<FlagRules>({})
  const publicClient = usePublicClient({ chainId })
  const { canWrite, send } = tx
  const network = NETWORKS_BY_ID[chainId]
  const banks = buildKycPolicy(rules)
  const { bank, requiredMask, forbiddenMask } = banks[0]
  const hasRequired = requiredMask !== 0n
  const hash = getKycPolicyHash(banks)
  const match = useQuery({
    queryKey: QueryKeys.Kyc.GET_KYC_POLICY_PROVIDER(chainId, factory, hash),
    enabled: !!publicClient && hasRequired,
    queryFn: () =>
      (publicClient as PublicClient).readContract({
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
    !send.isPending

  return (
    <Dialog
      open
      onClose={onClose}
      sx={dialogStyle}
      data-hj-suppress
      fullWidth
      maxWidth="sm"
      aria-labelledby="kyc-create-title"
    >
      <DialogTitle
        id="kyc-create-title"
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
        }}
      >
        {t("admin.kyc.create")}
        <Typography variant="text3" color={COLORS.blackRock07}>
          {network.name}
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.25}>
          <InputLabel label={t("admin.kyc.name")}>
            <TextField
              id="kyc-name"
              size="medium"
              autoFocus
              value={name}
              disabled={send.isPending}
              inputProps={{ "aria-label": t("admin.kyc.name") }}
              onChange={(event) => setName(event.target.value)}
            />
          </InputLabel>
          <Typography variant="text3" color={COLORS.blackRock07}>
            Lenders must have every required flag. Any excluded flag blocks
            access. Restrictions always apply. Rules are permanent.
          </Typography>
          <KycPolicyRuleGrid
            rules={rules}
            onChange={setRules}
            disabled={send.isPending}
          />
        </Stack>
      </DialogContent>
      <Box
        component="section"
        aria-labelledby="kyc-preview"
        sx={{
          bgcolor: COLORS.whiteSmoke,
          borderRadius: "8px",
          px: 1.5,
          py: 1,
          mx: 3,
          my: 1.5,
          maxHeight: "28dvh",
          overflow: "auto",
        }}
      >
        <Typography id="kyc-preview" component="h3" variant="text3Highlighted">
          {t("admin.kyc.preview")}
        </Typography>
        <Box
          component="dl"
          aria-live="polite"
          aria-atomic="true"
          sx={{
            display: "grid",
            gridTemplateColumns: "max-content minmax(0, 1fr)",
            columnGap: 1.5,
            m: 0,
            mt: 0.25,
            typography: "text3",
            "& dt": { color: COLORS.blackRock07 },
            "& dd": { m: 0 },
          }}
        >
          <dt>{t("admin.kyc.requireAll")}</dt>
          <dd>
            {hasRequired
              ? describeKycMask(bank, requiredMask, t).join(", ")
              : t("admin.kyc.chooseRequired")}
          </dd>
          <dt>{t("admin.kyc.excludeAny")}</dt>
          <dd>{describeKycMask(bank, forbiddenMask, t).join(", ")}</dd>
        </Box>
        {hasRequired && !requiresVerified(banks) && !existing && (
          <Typography
            component="p"
            variant="text3"
            role="status"
            color={COLORS.amberText}
            sx={{ mt: 0.75 }}
          >
            This policy won’t appear in the borrower list unless you require
            Verified.
          </Typography>
        )}
        {existing && (
          <Typography
            component="p"
            variant="text3"
            role="status"
            sx={{ mt: 0.75 }}
          >
            {t("admin.kyc.existing")}{" "}
            <Link
              href={`${NETWORKS_BY_ID[chainId].blockExplorerUrl}/address/${existing}`}
              title={existing}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("admin.kyc.viewExisting")}
            </Link>
          </Typography>
        )}
        {match.isError && (
          <Typography component="p" variant="text3" role="alert">
            {t("admin.kyc.lookupError")}{" "}
            <Button
              variant="text"
              size="small"
              disabled={match.isFetching}
              onClick={() => match.refetch()}
            >
              {t("common.buttons.retry")}
            </Button>
          </Typography>
        )}
        <AuthorityStatus tx={tx} />
      </Box>
      <DialogActions>
        <Button variant="text" onClick={onClose}>
          {t("common.buttons.close")}
        </Button>
        <Button
          variant="contained"
          disabled={!canDeploy}
          onClick={() => {
            if (!canDeploy) return
            const policyName = name.trim()
            send.mutate(
              {
                ...buildDeployKycPolicyTx(factory, policyName, banks),
                intent: ["kycDeployPolicy", policyName],
                errorAbi: kycRoleProviderFactoryAbi,
              },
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
