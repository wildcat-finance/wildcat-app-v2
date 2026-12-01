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
  describeKycMask,
  type FlagRules,
} from "@/lib/kyc/policyCatalog"
import { COLORS } from "@/theme/colors"

import { KycPolicyRuleGrid } from "./KycPolicyRuleGrid"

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
  const { bank, requiredMask, forbiddenMask } = banks[0]
  const hasRequired = requiredMask !== 0n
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
      PaperProps={{
        sx: {
          m: { xs: 1, sm: 2 },
          width: { xs: "calc(100% - 16px)", sm: "calc(100% - 32px)" },
          maxHeight: { xs: "calc(100% - 16px)", sm: "calc(100% - 32px)" },
          minWidth: "0 !important",
        },
      }}
    >
      <DialogTitle id="kyc-create-title" sx={{ px: 1.5, py: 1 }}>
        {t("admin.kyc.create")}
      </DialogTitle>
      <DialogContent dividers sx={{ px: 1.5, py: 1.25 }}>
        <Stack spacing={1.25}>
          <InputLabel htmlFor="kyc-name" label={t("admin.kyc.name")}>
            <TextField
              id="kyc-name"
              size="medium"
              autoFocus
              value={name}
              disabled={transaction.isPending}
              onChange={(event) => setName(event.target.value)}
            />
          </InputLabel>
          <Typography variant="text3">{t("admin.kyc.ruleHelp")}</Typography>
          <KycPolicyRuleGrid
            rules={rules}
            onChange={setRules}
            disabled={transaction.isPending}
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
          mx: 1.5,
          mt: 1,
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
        <AuthorityStatus admin={admin} />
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
