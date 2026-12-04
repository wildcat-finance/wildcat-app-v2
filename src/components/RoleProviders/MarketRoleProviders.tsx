import { useState } from "react"

import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import { useQuery } from "@tanstack/react-query"
import {
  getDeploymentAddress,
  hasDeploymentAddress,
  type HooksInstance,
  type RoleProvider,
  typechain,
} from "@wildcatfi/wildcat-sdk"
import humanizeDuration from "humanize-duration"
import { useTranslation } from "react-i18next"
import {
  type Address,
  getAddress,
  type Hex,
  isAddress,
  parseAbi,
  type PublicClient,
  zeroAddress,
} from "viem"
import { usePublicClient } from "wagmi"

import { InputLabel } from "@/components/InputLabel"
import { QueryKeys } from "@/config/query-keys"
import { useHooksTransaction } from "@/hooks/useHooksTransaction"
import { getKycFactoryAddress } from "@/lib/kyc/deployments"
import { readKycRoleProviders } from "@/lib/kyc/policyClassification"
import { COLORS } from "@/theme/colors"
import { trimAddress } from "@/utils/formatters"
import { hasActivePullRoleProvider } from "@/utils/marketCapabilities"

import { AuthorityStatus } from "./AuthorityStatus"

const providerAbi = parseAbi(["function isPullProvider() view returns (bool)"])
const hooksInterface = typechain.IOpenTermHooks__factory.createInterface()
const UINT24 = 2n ** 24n
type Policy = Pick<HooksInstance, "chainId" | "address" | "roleProviders">

export function MarketRoleProviders({ policy }: { policy: Policy }) {
  const { t } = useTranslation()
  const { chainId } = policy
  const hooks = getAddress(policy.address)
  const publicClient = usePublicClient({ chainId })
  const kycFactory = getKycFactoryAddress(chainId)
  const openAccess = hasDeploymentAddress(chainId, "OpenAccessRoleProvider")
    ? getAddress(getDeploymentAddress(chainId, "OpenAccessRoleProvider"))
    : undefined
  const attachedProviders = policy.roleProviders.filter(
    (provider) => provider.isApproved,
  )
  const attachedAddresses = attachedProviders.map(({ providerAddress }) =>
    getAddress(providerAddress),
  )
  const choices = Array.from(
    new Set([...(openAccess ? [openAccess] : []), ...attachedAddresses]),
  )
  const kycProviders = useQuery({
    queryKey: QueryKeys.Kyc.GET_KYC_ROLE_PROVIDERS(chainId, attachedAddresses),
    enabled: !!publicClient && !!kycFactory && attachedAddresses.length > 0,
    queryFn: () =>
      readKycRoleProviders(
        publicClient as PublicClient,
        kycFactory as Address,
        attachedAddresses,
      ),
  })
  const labelKey = (address: string) => {
    const lower = address.toLowerCase()
    if (openAccess && lower === openAccess.toLowerCase())
      return "common.kyc.openAccess"
    if (kycProviders.data?.get(lower))
      return "marketParameters.roleProviders.kycPolicy"
    const provider = attachedProviders.find(
      (item) => item.providerAddress.toLowerCase() === lower,
    )
    if (provider && !hasActivePullRoleProvider([provider]))
      return "common.kyc.allowlist"
    return undefined
  }
  const label = (address: string) => {
    const key = labelKey(address)
    return key ? `${t(key)} (${trimAddress(address)})` : address
  }
  const lifetime = (ttl: number, pull: boolean) =>
    ttl === 0 && pull
      ? t("common.kyc.checkedOnUse")
      : humanizeDuration(ttl * 1000, {
          largest: 2,
          round: true,
          units: ["y", "d", "h", "m", "s"],
        })
  const listItem = (provider: RoleProvider) =>
    [
      label(provider.providerAddress),
      lifetime(provider.timeToLive, hasActivePullRoleProvider([provider])),
    ].join(" · ")
  const [choice, setChoice] = useState<string>(choices[0] ?? "custom")
  const [input, setInput] = useState("")
  const [ttlDraft, setTtlDraft] = useState<string>()
  const [confirmRemoval, setConfirmRemoval] = useState(false)
  const address = choice === "custom" ? input : choice
  const selected =
    isAddress(address) && address !== zeroAddress
      ? getAddress(address)
      : undefined
  const tx = useHooksTransaction({ chainId, hooks })
  const { canWrite, send } = tx
  const attachment = useQuery({
    queryKey: QueryKeys.Kyc.GET_ROLE_PROVIDER_ATTACHMENT(
      chainId,
      hooks,
      selected,
    ),
    enabled: canWrite && !!publicClient && !!selected,
    queryFn: async (): Promise<{
      ttl: number | null
      kind: "pull" | "push" | "no-code"
    }> => {
      const client = publicClient as PublicClient
      const provider = selected as Address
      const word = await client.readContract({
        address: hooks,
        abi: typechain.IOpenTermHooks__factory.abi,
        functionName: "getRoleProvider",
        args: [provider],
      })
      if (word !== 0n) {
        const pullIndex = (word / 2n ** 40n) % UINT24
        return {
          ttl: Number(word / 2n ** 224n),
          kind: pullIndex !== UINT24 - 1n ? "pull" : "push",
        }
      }
      const code = await client.getBytecode({ address: provider })
      if (!code || code === "0x") return { ttl: null, kind: "no-code" }
      const pull = await client.readContract({
        address: provider,
        abi: providerAbi,
        functionName: "isPullProvider",
        account: hooks,
      })
      return { ttl: null, kind: pull ? "pull" : "push" }
    },
    refetchInterval: 15_000,
  })
  const current = attachment.data
  const attached = current?.ttl != null
  const ttl =
    ttlDraft ?? String(current?.ttl ?? (current?.kind === "push" ? "" : 0))
  const validTtl = /^\d+$/.test(ttl) && Number(ttl) <= 0xffffffff
  const ready =
    canWrite &&
    selected &&
    attachment.isSuccess &&
    current?.kind !== "no-code" &&
    !send.isPending
  let status = t("common.kyc.checking")
  if (current?.ttl != null)
    status = t("borrower.kyc.attached", {
      lifetime: lifetime(current.ttl, current.kind === "pull"),
    })
  else if (attachment.isSuccess) status = t("borrower.kyc.detached")
  const reset = () => {
    setTtlDraft(undefined)
    setConfirmRemoval(false)
    send.reset()
  }

  return (
    <Stack spacing={2} sx={{ maxWidth: 640, py: 3, overflowWrap: "anywhere" }}>
      <Typography component="h2" variant="title2">
        {t("borrower.kyc.providers")}
      </Typography>
      <Typography variant="text2">{t("borrower.kyc.policyScope")}</Typography>
      <Typography variant="text3">
        {t("borrower.kyc.policyAddress", { address: hooks })}
      </Typography>
      <AuthorityStatus tx={tx} />
      <Typography component="h3" variant="title3">
        {t("borrower.kyc.current")}
      </Typography>
      {attachedProviders.length ? (
        <Stack component="ul" spacing={0.5} sx={{ pl: 2 }}>
          {attachedProviders.map((provider) => (
            <Typography
              component="li"
              variant="text3"
              key={provider.providerAddress}
              title={provider.providerAddress}
            >
              {listItem(provider)}
            </Typography>
          ))}
        </Stack>
      ) : (
        <Typography variant="text3">{t("borrower.kyc.noneIndexed")}</Typography>
      )}
      {canWrite && (
        <>
          <InputLabel label={t("borrower.kyc.selectProvider")}>
            <Select
              value={choice}
              disabled={send.isPending}
              onChange={(event) => {
                setChoice(event.target.value)
                reset()
              }}
            >
              {choices.map((item) => (
                <MenuItem key={item} value={item}>
                  {label(item)}
                </MenuItem>
              ))}
              {choice !== "custom" &&
                !choices.some((item) => item === choice) && (
                  <MenuItem value={choice}>{label(choice)}</MenuItem>
                )}
              <MenuItem value="custom">{t("borrower.kyc.custom")}</MenuItem>
            </Select>
          </InputLabel>
          {choice === "custom" && (
            <InputLabel label={t("borrower.kyc.provider")}>
              <TextField
                sx={{ height: "auto" }}
                placeholder={t("common.kyc.addressPlaceholder")}
                value={input}
                disabled={send.isPending}
                error={!!input && !selected}
                helperText={
                  input && !selected
                    ? t("common.kyc.invalidAddress")
                    : t("borrower.kyc.customHelp")
                }
                onChange={(event) => {
                  setInput(event.target.value.trim())
                  reset()
                }}
              />
            </InputLabel>
          )}
          {selected &&
            (attachment.isError || current?.kind === "no-code" ? (
              <Typography
                variant="text3"
                color={COLORS.wildWatermelon}
                role="alert"
              >
                {attachment.isError
                  ? t("borrower.kyc.attachmentError")
                  : t("borrower.kyc.noCode")}
              </Typography>
            ) : (
              <Typography variant="text3" role="status">
                {status}
              </Typography>
            ))}
          {current?.kind === "pull" && choice === "custom" && (
            <Typography variant="text3">
              {t("borrower.kyc.pullNotice")}
            </Typography>
          )}
          {current?.kind === "push" && (
            <Typography variant="text3">
              {t("borrower.kyc.pushNotice")}
            </Typography>
          )}
          <InputLabel label={t("borrower.kyc.ttl")}>
            <TextField
              sx={{ height: "auto" }}
              placeholder={t("borrower.kyc.ttlPlaceholder")}
              value={ttl}
              disabled={send.isPending}
              inputProps={{ inputMode: "numeric" }}
              error={!!ttl && !validTtl}
              helperText={
                ttl && !validTtl
                  ? t("borrower.kyc.invalidTtl")
                  : t("borrower.kyc.ttlHelp")
              }
              onChange={(event) => setTtlDraft(event.target.value)}
            />
          </InputLabel>
          <Stack direction="row" spacing={1}>
            <Button
              variant="contained"
              disabled={!ready || !validTtl || Number(ttl) === current?.ttl}
              onClick={() =>
                ready &&
                send.mutate({
                  to: hooks,
                  data: hooksInterface.encodeFunctionData("addRoleProvider", [
                    selected,
                    Number(ttl),
                  ]) as Hex,
                  intent: [
                    "addRoleProvider",
                    hooks,
                    selected,
                    String(Number(ttl)),
                  ],
                  errorAbi: hooksInterface,
                })
              }
            >
              {attached
                ? t("borrower.kyc.updateTtl")
                : t("borrower.kyc.attach")}
            </Button>
            {attached && (
              <Button
                variant="outlined"
                disabled={!ready}
                onClick={() => setConfirmRemoval(true)}
              >
                {t("borrower.kyc.detach")}
              </Button>
            )}
          </Stack>
          <Dialog
            open={confirmRemoval && attached}
            onClose={() => setConfirmRemoval(false)}
            aria-labelledby="remove-provider-title"
            sx={{ "& .MuiDialog-paper": { minWidth: "0 !important" } }}
          >
            <DialogTitle id="remove-provider-title" variant="title3">
              {t("borrower.kyc.detach")}
            </DialogTitle>
            <DialogContent>
              <Typography variant="text2" sx={{ overflowWrap: "anywhere" }}>
                {t("borrower.kyc.confirmRemove", {
                  provider: selected,
                  policy: hooks,
                })}
              </Typography>
            </DialogContent>
            <DialogActions>
              <Button autoFocus onClick={() => setConfirmRemoval(false)}>
                {t("common.buttons.cancel")}
              </Button>
              <Button
                variant="contained"
                disabled={!ready || !attached}
                onClick={() => {
                  if (!ready || !attached) return
                  setConfirmRemoval(false)
                  send.mutate({
                    to: hooks,
                    data: hooksInterface.encodeFunctionData(
                      "removeRoleProvider",
                      [selected],
                    ) as Hex,
                    intent: ["removeRoleProvider", hooks, selected],
                    errorAbi: hooksInterface,
                  })
                }}
              >
                {t("common.buttons.confirm")}
              </Button>
            </DialogActions>
          </Dialog>
        </>
      )}
    </Stack>
  )
}
