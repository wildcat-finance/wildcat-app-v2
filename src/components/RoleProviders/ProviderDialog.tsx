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
import { type RoleProvider, typechain } from "@wildcatfi/wildcat-sdk"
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

import { dialogStyle } from "@/app/[locale]/admin/style"
import { InputLabel } from "@/components/InputLabel"
import { QueryKeys } from "@/config/query-keys"
import type { useHooksTransaction } from "@/hooks/useHooksTransaction"
import {
  describeKycAudience,
  readAttachableKycPolicies,
  requiresVerified,
} from "@/lib/kyc/policyCatalog"
import { COLORS } from "@/theme/colors"

import { AuthorityStatus } from "./AuthorityStatus"
import { PolicyAddress } from "./PolicyAddress"
import {
  credentialLifetime,
  decodeProvider,
  isBorrowerGrant,
  MAX_TTL,
} from "./providerData"

const providerAbi = parseAbi(["function isPullProvider() view returns (bool)"])
const hooksInterface = typechain.IOpenTermHooks__factory.createInterface()

type Props = {
  chainId: number
  hooks: Address
  factory: Address
  openAccess?: string
  borrower: string
  provider?: RoleProvider
  providers: RoleProvider[]
  tx: ReturnType<typeof useHooksTransaction>
  current: boolean
  close: () => void
}

export function ProviderDialog({
  chainId,
  hooks,
  factory,
  openAccess,
  borrower,
  provider,
  providers,
  tx,
  current,
  close,
}: Props) {
  const { t } = useTranslation()
  const publicClient = usePublicClient({ chainId })
  const [choice, setChoice] = useState(provider?.providerAddress ?? "")
  const [input, setInput] = useState("")
  const [draft, setDraft] = useState<string>()
  const [remove, setRemove] = useState(false)
  const { canWrite, send } = tx
  const address = choice === "custom" ? input : choice
  const selected =
    isAddress(address) && address !== zeroAddress
      ? getAddress(address)
      : undefined
  const catalog = useQuery({
    queryKey: QueryKeys.Kyc.GET_ATTACHABLE_KYC_POLICIES(chainId),
    enabled: !provider && !!publicClient,
    queryFn: () =>
      readAttachableKycPolicies(publicClient as PublicClient, factory),
    select: (policies) =>
      policies.filter(({ banks }) => requiresVerified(banks)),
    refetchInterval: 30_000,
  })
  const listed = catalog.data?.find((item) => item.address === choice)
  const alreadyAttached = (value: string) =>
    providers.some(
      (item) => item.providerAddress.toLowerCase() === value.toLowerCase(),
    )
  const attachment = useQuery({
    queryKey: QueryKeys.Kyc.GET_ROLE_PROVIDER_ATTACHMENT(
      chainId,
      hooks,
      selected,
    ),
    enabled: canWrite && !!publicClient && !!selected,
    queryFn: async () => {
      const client = publicClient as PublicClient
      const target = selected!
      const word = await client.readContract({
        address: hooks,
        abi: typechain.IOpenTermHooks__factory.abi,
        functionName: "getRoleProvider",
        args: [target],
      })
      if (word !== 0n) {
        const item = decodeProvider(word)
        return { ttl: item.timeToLive, pull: item.isPullProvider }
      }
      const code = await client.getBytecode({ address: target })
      if (!code || code === "0x") return null
      const pull = await client.readContract({
        address: target,
        abi: providerAbi,
        functionName: "isPullProvider",
        account: hooks,
      })
      return { ttl: null, pull }
    },
    refetchInterval: 15_000,
  })
  const { data } = attachment
  const ttl = draft ?? String(data?.ttl ?? (data?.pull ? 0 : ""))
  const valid = /^\d+$/.test(ttl) && Number(ttl) <= MAX_TTL
  const borrowerGrant = provider && isBorrowerGrant(provider, borrower)
  const changed = provider
    ? data?.ttl !== provider.timeToLive
    : data?.ttl != null
  const available =
    provider ||
    choice === "custom" ||
    choice === openAccess ||
    (listed && !catalog.isError)
  const ready =
    current &&
    canWrite &&
    selected &&
    available &&
    attachment.isSuccess &&
    !attachment.isFetching &&
    !!data &&
    !changed &&
    !send.isPending

  const reset = () => {
    setDraft(undefined)
    send.reset()
  }
  const submit = () => {
    if (
      !ready ||
      !selected ||
      (remove && !provider) ||
      (!remove && (!valid || Number(ttl) === data?.ttl))
    )
      return
    const action = remove ? "removeRoleProvider" : "addRoleProvider"
    send.mutate(
      {
        to: hooks,
        data: (remove
          ? hooksInterface.encodeFunctionData("removeRoleProvider", [selected])
          : hooksInterface.encodeFunctionData("addRoleProvider", [
              selected,
              Number(ttl),
            ])) as Hex,
        intent: remove
          ? [action, hooks, selected]
          : [action, hooks, selected, String(Number(ttl))],
        errorAbi: hooksInterface,
      },
      { onSuccess: close },
    )
  }
  const title = provider ? "Manage provider" : t("borrower.kyc.attach")
  return (
    <Dialog
      open
      onClose={send.isPending ? undefined : close}
      maxWidth="sm"
      aria-labelledby="provider-title"
      sx={dialogStyle}
    >
      <DialogTitle id="provider-title">
        {remove ? t("borrower.kyc.detach") : title}
      </DialogTitle>
      <DialogContent>
        <Stack
          spacing={1.5}
          sx={{ pt: "4px", "& .MuiFormControl-root": { height: "auto" } }}
        >
          <Typography variant="text3" color={COLORS.blackRock07}>
            Applies to every market using this policy.
          </Typography>
          {!provider && (
            <>
              <InputLabel label={t("borrower.kyc.selectProvider")}>
                <Select
                  value={choice}
                  fullWidth
                  displayEmpty
                  inputProps={{ "aria-label": "Choose a provider" }}
                  disabled={send.isPending}
                  onChange={(event) => {
                    setChoice(event.target.value)
                    reset()
                  }}
                >
                  <MenuItem value="" disabled>
                    Select a provider
                  </MenuItem>
                  {catalog.data?.map((item) => (
                    <MenuItem
                      key={item.address}
                      value={item.address}
                      disabled={alreadyAttached(item.address)}
                    >
                      {item.name || "KYC policy"} · {item.address.slice(0, 6)}…
                      {item.address.slice(-4)}
                      {alreadyAttached(item.address) && " (attached)"}
                    </MenuItem>
                  ))}
                  {openAccess && (
                    <MenuItem
                      value={openAccess}
                      disabled={alreadyAttached(openAccess)}
                    >
                      {t("common.kyc.openAccess")}
                      {alreadyAttached(openAccess) && " (attached)"}
                    </MenuItem>
                  )}
                  <MenuItem value="custom">{t("borrower.kyc.custom")}</MenuItem>
                </Select>
              </InputLabel>
              {catalog.isError && (
                <Typography variant="text3" role="alert">
                  KYC catalog unavailable.{" "}
                  <Button onClick={() => catalog.refetch()}>Retry</Button>
                </Typography>
              )}
              {listed && (
                <Typography variant="text3">
                  {describeKycAudience(listed.banks, t)}. KYC also requires
                  factory authorization for these hooks. Check authorization on
                  the market page.
                </Typography>
              )}
              {choice && choice === openAccess && (
                <Typography variant="text3" color={COLORS.amberText}>
                  Any wallet can get a credential through open access, even if
                  it fails KYC.
                </Typography>
              )}
              {choice === "custom" && (
                <TextField
                  placeholder={t("common.kyc.addressPlaceholder")}
                  inputProps={{ "aria-label": t("borrower.kyc.provider") }}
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
              )}
            </>
          )}
          {selected && <PolicyAddress address={selected} label="provider" />}
          {selected && !data && (
            <Typography variant="text3" role="status">
              {attachment.isError && t("borrower.kyc.attachmentError")}
              {attachment.isSuccess && t("borrower.kyc.noCode")}
              {attachment.isPending && t("common.kyc.checking")}
            </Typography>
          )}
          {data && changed && (
            <Typography variant="text3" role="alert">
              {provider
                ? "This attachment has changed. Reopen it to review the latest settings."
                : "Already attached. Use Manage to change its lifetime."}
            </Typography>
          )}
          {data && !changed && !remove && (
            <>
              {data.ttl != null && (
                <Typography variant="text3">
                  Current lifetime · {credentialLifetime(data.ttl, data.pull)}
                </Typography>
              )}
              <InputLabel label={t("borrower.kyc.ttl")}>
                <TextField
                  inputProps={{
                    inputMode: "numeric",
                    "aria-label": t("borrower.kyc.ttl"),
                  }}
                  fullWidth
                  value={ttl}
                  disabled={send.isPending}
                  placeholder={t("borrower.kyc.ttlPlaceholder")}
                  onChange={(event) => {
                    setDraft(event.target.value)
                    send.reset()
                  }}
                  error={!!ttl && !valid}
                  helperText={
                    ttl && !valid
                      ? t("borrower.kyc.invalidTtl")
                      : t(
                          data.pull
                            ? "borrower.kyc.ttlHelp"
                            : "borrower.kyc.pushNotice",
                        )
                  }
                />
              </InputLabel>
            </>
          )}
          {remove && selected && (
            <Typography variant="text2">
              {t("borrower.kyc.confirmRemove", {
                provider: selected,
                policy: hooks,
              })}
            </Typography>
          )}
          {remove && borrowerGrant && (
            <Typography variant="text3" color={COLORS.dullRed}>
              This removes the borrower’s manual approval rights. A wallet
              without a provider contract cannot be reattached.
            </Typography>
          )}
          {!current && (
            <Typography variant="text3" role="alert">
              Provider data is unavailable. Changes are paused.
            </Typography>
          )}
          <AuthorityStatus tx={tx} />
        </Stack>
      </DialogContent>
      <DialogActions>
        {provider && !remove && (
          <Button
            sx={{ mr: "auto", color: COLORS.dullRed }}
            disabled={!ready}
            onClick={() => {
              send.reset()
              setRemove(true)
            }}
          >
            {t("borrower.kyc.detach")}
          </Button>
        )}
        <Button
          disabled={send.isPending}
          onClick={remove ? () => setRemove(false) : close}
        >
          {remove ? "Back" : t("common.buttons.cancel")}
        </Button>
        <Button
          variant="contained"
          color={remove ? "error" : "primary"}
          disabled={
            !ready || (!remove && (!valid || Number(ttl) === data?.ttl))
          }
          onClick={submit}
        >
          {remove && "Confirm removal"}
          {!remove &&
            t(provider ? "borrower.kyc.updateTtl" : "borrower.kyc.attach")}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
