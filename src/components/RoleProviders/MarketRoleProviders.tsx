import { useState } from "react"

import { Button, Typography } from "@mui/material"
import { useQuery } from "@tanstack/react-query"
import {
  type HooksInstance,
  type Market,
  kycRoleProviderV2Abi,
  kycRoleProviderFactoryAbi,
  type KycBankPolicy,
  type RoleProvider,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import { getAddress, type PublicClient } from "viem"
import { usePublicClient } from "wagmi"

import { QueryKeys } from "@/config/query-keys"
import { useHooksTransaction } from "@/hooks/useHooksTransaction"
import { getKycFactoryAddress } from "@/lib/kyc/deployments"
import { describeKycMask } from "@/lib/kyc/policyCatalog"
import { readKycRoleProviders } from "@/lib/kyc/policyClassification"
import {
  getOpenAccessProviderAddress,
  hasActivePullRoleProvider,
} from "@/utils/marketCapabilities"

import { AuthorityStatus } from "./AuthorityStatus"
import { PolicyAddress } from "./PolicyAddress"
import {
  credentialLifetime,
  isBorrowerGrant,
  isMaxLifetime,
  requiresDepositCredential,
} from "./providerData"
import { ProviderDialog } from "./ProviderDialog"

type Policy = Pick<HooksInstance, "chainId" | "address" | "borrower">

function KycRules({ banks }: { banks: readonly KycBankPolicy[] }) {
  const { t } = useTranslation()
  const describe = (key: "requiredMask" | "forbiddenMask") =>
    banks
      .flatMap((bank) => describeKycMask(bank.bank, bank[key], t))
      .join(", ") || t("admin.kyc.none")
  return (
    <>
      <p>
        <strong>{t("admin.kyc.requireAll")}</strong> ·{" "}
        {describe("requiredMask")}
      </p>
      <p>
        <strong>{t("admin.kyc.excludeAny")}</strong> ·{" "}
        {describe("forbiddenMask")}
      </p>
    </>
  )
}

function depositSummary(markets: Market[]) {
  if (!markets.length) return "No markets use this policy yet."
  const checks = markets.map(requiresDepositCredential)
  if (checks.includes(undefined))
    return "Some deposit requirements are unavailable."
  if (markets.length === 1) {
    return checks[0]
      ? `${markets[0].name} requires a deposit credential.`
      : `${markets[0].name} does not require a deposit credential.`
  }
  return `${checks.filter(Boolean).length} of ${
    markets.length
  } markets require a deposit credential.`
}

export function MarketRoleProviders({
  policy,
  markets,
  providers,
  current,
}: {
  policy: Policy
  markets: Market[]
  providers: RoleProvider[]
  current: boolean
}) {
  const { chainId } = policy
  const hooks = getAddress(policy.address)
  const client = usePublicClient({ chainId })
  const factory = getKycFactoryAddress(chainId)
  const openAccess = getOpenAccessProviderAddress(chainId)
  const tx = useHooksTransaction({ chainId, hooks })
  const [editor, setEditor] = useState<RoleProvider | "new">()
  const candidates = providers
    .filter(
      (p) =>
        hasActivePullRoleProvider([p]) &&
        p.providerAddress.toLowerCase() !== openAccess,
    )
    .map((p) => getAddress(p.providerAddress))
  const kyc = useQuery({
    queryKey: QueryKeys.Kyc.GET_KYC_ROLE_PROVIDERS(chainId, candidates),
    enabled: !!client && !!factory && candidates.length > 0,
    queryFn: () =>
      readKycRoleProviders(client as PublicClient, factory!, candidates),
    refetchInterval: (q) =>
      !q.state.data || [...q.state.data.values()].includes(null)
        ? 30_000
        : false,
  })

  // An attached policy can outlive its listing in the new-market catalog.
  const verified = candidates.filter(
    (address) => kyc.data?.get(address.toLowerCase()),
  )
  const rules = useQuery({
    queryKey: ["kyc", "providerRules", chainId, ...verified],
    enabled: !!client && verified.length > 0,
    staleTime: Infinity,
    queryFn: async () => {
      const contracts = verified.map((address) => ({
        address,
        abi: kycRoleProviderV2Abi,
      }))
      const reader = client as PublicClient
      const [names, banks] = await Promise.all([
        reader.multicall({
          allowFailure: true,
          contracts: contracts.map((c) => ({
            ...c,
            functionName: "name" as const,
          })),
        }),
        reader.multicall({
          allowFailure: true,
          contracts: contracts.map((c) => ({
            ...c,
            functionName: "policies" as const,
          })),
        }),
      ])
      return new Map(
        verified.map((address, i) => [
          address,
          { name: names[i].result, banks: banks[i].result },
        ]),
      )
    },
  })
  const authorization = useQuery({
    queryKey: [
      ...QueryKeys.Kyc.GET_KYC_HOOKS_AUTHORIZATION(chainId, hooks),
      "isHooksAuthorized",
      factory,
    ],
    enabled: !!client && !!factory && verified.length > 0,
    refetchInterval: 30_000,
    queryFn: () =>
      (client as PublicClient).readContract({
        address: factory!,
        abi: kycRoleProviderFactoryAbi,
        functionName: "isHooksAuthorized",
        args: [hooks],
      }),
  })

  function describe(p: RoleProvider) {
    const key = p.providerAddress.toLowerCase()
    if (isBorrowerGrant(p, policy.borrower))
      return {
        name: "Borrower access list",
        method: "Manual approval",
        detail:
          "This is the borrower’s built-in permission to approve wallets on these hooks. A valid manual grant can satisfy the access check without KYC.",
      }
    if (!hasActivePullRoleProvider([p]))
      return {
        name: "Push provider",
        method: "Provider grants access",
        detail:
          "This provider grants credentials directly to individual wallets.",
      }
    if (key === openAccess)
      return {
        name: "Open access",
        method: "Self-onboarding",
        detail:
          "Any wallet can obtain a credential from this provider. Other market restrictions still apply.",
      }
    if (kyc.data?.get(key))
      return {
        name: "KYC policy",
        method: rules.data?.get(getAddress(key))?.name || "Registry checks",
        kyc: true,
        detail:
          "The wallet must pass the provider’s rules and the hooks must be authorized by its KYC factory.",
      }
    if (factory && kyc.data?.get(key) == null)
      return {
        name: "Pull provider",
        method: kyc.isLoading ? "Checking provider…" : "KYC status unavailable",
        detail:
          "The hooks ask this provider for a credential. Its KYC status could not be confirmed.",
      }
    return {
      name: "Pull provider",
      method: "Contract checks",
      detail:
        "The hooks ask this provider for a credential when they check access.",
    }
  }

  const edit = (value: RoleProvider | "new") => {
    tx.send.reset()
    setEditor(value)
  }
  return (
    <>
      <div className="sectionTools">
        <div style={{ flex: "1 1 390px", overflowWrap: "anywhere" }}>
          {depositSummary(markets)}{" "}
          {providers.length > 1 &&
            "A valid credential from any one provider is enough."}
        </div>
        {factory && tx.canWrite && (
          <Button
            variant="contained"
            size="small"
            disabled={!current || tx.send.isPending}
            onClick={() => edit("new")}
          >
            Attach provider
          </Button>
        )}
      </div>
      {factory && !editor && (
        <div className="statusLine">
          <AuthorityStatus tx={tx} />
        </div>
      )}
      {verified.length > 0 && authorization.data === false && (
        <div className="statusLine" role="alert">
          The KYC factory has not authorized these hooks. Check KYC
          authorization on the market page.
        </div>
      )}
      {verified.length > 0 && authorization.isError && (
        <div className="statusLine" role="alert">
          Could not check KYC authorization.{" "}
          <Button onClick={() => authorization.refetch()}>Retry</Button>
        </div>
      )}
      {providers.length ? (
        <div role="list" aria-label="Attached providers">
          <div className="providerHead" aria-hidden="true">
            <span>Provider</span>
            <span>Address</span>
            <span>Credential lifetime</span>
          </div>
          {providers.map((provider) => {
            const address = getAddress(provider.providerAddress)
            const pull = hasActivePullRoleProvider([provider])
            const { name, method, detail, kyc: isKyc } = describe(provider)
            const lifetime = credentialLifetime(provider.timeToLive, pull)
            const banks = rules.data?.get(address)?.banks
            return (
              <div key={address} role="listitem" className="providerRow">
                <div>
                  <div className="method">
                    <Typography variant="text2Highlighted">{name}</Typography>
                    <span className={isKyc ? "badge kyc" : "badge"}>
                      {pull ? "Pull" : "Push"}
                    </span>
                  </div>
                  <div className="sub">{method}</div>
                </div>
                <div className="address">
                  <PolicyAddress address={address} label={name} />
                </div>
                <div className="lifetime">
                  <span className="lifetimeLabel">Credential lifetime · </span>
                  {lifetime}
                </div>
                {factory && tx.canWrite && (
                  <Button
                    className="manage"
                    aria-label={`Manage ${name} ${address}`}
                    variant="outlined"
                    size="small"
                    disabled={!current || tx.send.isPending}
                    onClick={() => edit(provider)}
                  >
                    Manage
                  </Button>
                )}
                <details className="explanation">
                  <summary>
                    {isKyc ? "View KYC rules" : "How access works"}
                  </summary>
                  <p>{detail}</p>
                  {isKyc && !authorization.isError && authorization.data && (
                    <p>These hooks are authorized by the KYC factory.</p>
                  )}
                  {isKyc && banks && <KycRules banks={banks} />}
                  {isKyc &&
                    !banks &&
                    (rules.isLoading ? (
                      <p>Loading KYC rules…</p>
                    ) : (
                      <p>
                        Could not load KYC rules.{" "}
                        <Button onClick={() => rules.refetch()}>Retry</Button>
                      </p>
                    ))}
                  {pull && provider.timeToLive === 0 && (
                    <p>
                      Checks can reuse a credential at the same block timestamp.
                    </p>
                  )}
                  {isMaxLifetime(provider.timeToLive) && (
                    <p>
                      The maximum expiry is 7 February 2106 UTC. Credentials can
                      still be revoked.
                    </p>
                  )}
                </details>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="empty">
          {current
            ? "No providers are attached."
            : "No provider records available."}
        </div>
      )}
      {editor && factory && (
        <ProviderDialog
          chainId={chainId}
          hooks={hooks}
          factory={factory}
          openAccess={openAccess}
          providers={providers}
          current={current}
          provider={editor === "new" ? undefined : editor}
          borrower={policy.borrower}
          tx={tx}
          close={() => setEditor(undefined)}
        />
      )}
    </>
  )
}
