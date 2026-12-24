"use client"

import { useEffect, useState } from "react"

import { Box, Button, Skeleton, Typography } from "@mui/material"
import { useQuery } from "@tanstack/react-query"
import {
  // eslint-disable-next-line camelcase
  SubgraphMarket_OrderBy,
  SubgraphOrderDirection,
} from "@wildcatfi/wildcat-sdk"
import { useSearchParams } from "next/navigation"
import { getAddress, isAddress, type PublicClient, zeroAddress } from "viem"
import { useAccount, usePublicClient } from "wagmi"

import { useGetBorrowerHooksDataWithSubgraph } from "@/app/[locale]/borrower/hooks/useGetBorrowerHooksData"
import { useGetPolicy } from "@/app/[locale]/borrower/hooks/useGetPolicy"
import { MarketRoleProviders } from "@/components/RoleProviders/MarketRoleProviders"
import {
  isBorrowerGrant,
  readPolicyProviders,
} from "@/components/RoleProviders/providerData"
import { QueryKeys } from "@/config/query-keys"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useOptionalSafeAppsSDK } from "@/hooks/useOptionalSafeAppsSDK"
import { useAppDispatch, useAppSelector } from "@/store/hooks"
import {
  resetPolicyLendersState,
  setInitialPolicyLenders,
  setPolicyLenders,
} from "@/store/slices/policyLendersSlice/policyLendersSlice"
import { COLORS } from "@/theme/colors"
import { hasActivePullRoleProvider } from "@/utils/marketCapabilities"

import { PolicyDetails } from "./components/DetailsTab"
import { LendersTab } from "./components/LendersTab"
import { EditLenderFlowStatuses } from "./components/LendersTab/interface"
import { MarketsTab } from "./components/MarketsTab"
import { PolicySelect } from "./components/PolicySelect"
import { policyStyle } from "./style"

type PolicyData = NonNullable<ReturnType<typeof useGetPolicy>["data"]>
type Section = "Providers" | "Markets" | "Lenders"

function PolicyDirectory({ data, name }: { data: PolicyData; name: string }) {
  const { hooksInstance: policy, controller, markets, lenders } = data
  const contract = policy ?? controller!
  const hooks = getAddress(contract.address)
  const { chainId } = contract
  const client = usePublicClient({ chainId })
  const { address: wallet } = useAccount()
  const safe = useOptionalSafeAppsSDK()
  const sender = safe.connected ? safe.safe?.safeAddress : wallet
  const [section, setSection] = useState<Section>(
    policy ? "Providers" : "Markets",
  )
  const dispatch = useAppDispatch()
  const hasDraft = useAppSelector((state) =>
    state.policyLenders.lenders.some(
      (lender) => lender.status !== EditLenderFlowStatuses.OLD,
    ),
  )

  // Use both provider lists, including the borrower entry that indexed data can omit.
  const live = useQuery({
    queryKey: [
      ...QueryKeys.Kyc.GET_ROLE_PROVIDER_ATTACHMENT(chainId, hooks),
      "all",
    ],
    enabled: !!policy && !!client,
    queryFn: () => readPolicyProviders(client as PublicClient, hooks),
    refetchInterval: 15_000,
  })
  const providers =
    live.data ?? policy?.roleProviders.filter((p) => p.isApproved) ?? []
  const current = live.isSuccess && !!client
  const manual =
    policy && providers.some((p) => isBorrowerGrant(p, policy.borrower))
  const selfOnboard = hasActivePullRoleProvider(providers)
  const canEdit =
    sender?.toLowerCase() === contract.borrower.toLowerCase() &&
    (!!controller || (current && !!manual && !selfOnboard))

  useEffect(
    () => () => {
      dispatch(resetPolicyLendersState())
    },
    [dispatch],
  )
  useEffect(() => {
    if (hasDraft) return
    const rows = lenders.map((lender) => ({
      id: lender.address,
      address: lender.address,
      status: EditLenderFlowStatuses.OLD,
      isAuthorized: lender.credential
        ? !!lender.credential.lastProvider
        : !!lender.isAuthorizedOnController,
    }))
    dispatch(setInitialPolicyLenders(rows))
    dispatch(setPolicyLenders(rows))
  }, [lenders, dispatch, hasDraft])

  const counts = {
    Providers: providers.length,
    Markets: markets.length,
    Lenders: lenders.filter(
      (lender) =>
        lender.credential?.lastProvider || lender.isAuthorizedOnController,
    ).length,
  }
  const sections: Section[] = policy
    ? ["Providers", "Markets", "Lenders"]
    : ["Markets", "Lenders"]
  return (
    <>
      <PolicyDetails address={contract.address} kind={policy?.kind} />
      <div className="sheet">
        <div className="controls">
          <div className="filters" role="group" aria-label="Policy sections">
            {sections.map((key) => (
              <button
                type="button"
                key={key}
                aria-pressed={section === key}
                onClick={() => setSection(key)}
              >
                {key}{" "}
                <span>
                  {key === "Providers" && live.isLoading ? "…" : counts[key]}
                </span>
              </button>
            ))}
          </div>
        </div>
        {policy && !current && section !== "Markets" && (
          <div className="statusLine" role="status">
            {live.isLoading ? (
              "Checking attached providers…"
            ) : (
              <>
                Could not refresh the provider list. Showing{" "}
                {live.data ? "the last successful read" : "indexed data"}.{" "}
                <Button onClick={() => live.refetch()}>Retry</Button>
              </>
            )}
          </div>
        )}
        {section === "Providers" && policy && (
          <MarketRoleProviders
            policy={policy}
            providers={providers}
            markets={markets}
            current={current}
          />
        )}
        {section === "Markets" && (
          <MarketsTab markets={markets} isLoading={false} />
        )}
        {section === "Lenders" && (
          <LendersTab
            policy={policy}
            controller={controller}
            policyName={name}
            canEdit={canEdit}
            selfOnboard={selfOnboard}
          />
        )}
      </div>
    </>
  )
}

export default function PolicyPage() {
  const input = useSearchParams().get("policy")
  const policyAddress =
    input && isAddress(input) && input !== zeroAddress
      ? input.toLowerCase()
      : undefined
  const { chainId, isWrongNetwork, networkName } = useCurrentNetwork()
  const { address } = useAccount()
  const query = useGetPolicy({
    policy: policyAddress,
    // eslint-disable-next-line camelcase
    orderMarkets: SubgraphMarket_OrderBy.IsClosed,
    directionMarkets: SubgraphOrderDirection.Asc,
  })
  const choices = useGetBorrowerHooksDataWithSubgraph()
  const policies = (choices.data?.hooksInstances ?? []).map((policy) => ({
    id: policy.address,
    name: policy.name || "Unnamed policy",
  }))
  if (choices.data?.controller)
    policies.push({ id: choices.data.controller.address, name: "V1 Markets" })
  const contract = query.data?.hooksInstance ?? query.data?.controller
  const matches =
    contract &&
    contract.chainId === chainId &&
    contract.address.toLowerCase() === policyAddress
  const name =
    policies.find((option) => option.id.toLowerCase() === policyAddress)
      ?.name ||
    (matches &&
      (query.data?.hooksInstance?.name ||
        (query.data?.controller && "V1 Markets"))) ||
    "Unnamed policy"

  const message = () => {
    if (!address) return "Connect your wallet to view a policy."
    if (isWrongNetwork)
      return `Switch your wallet to ${networkName} to view this policy.`
    if (!policyAddress)
      return input
        ? "Invalid policy address. Choose another policy."
        : "Choose a policy to view its markets and lenders."
    if (query.isError || (query.data && !matches))
      return `Unable to load this policy on ${networkName}. Check the network and address.`
    return null
  }
  const problem = message()
  return (
    <Box sx={policyStyle}>
      <div className="toolbar">
        <Typography component="h1" variant="title2">
          {matches && !problem ? name : "Borrower policy"}
        </Typography>
        <PolicySelect
          policies={policies}
          selected={policyAddress}
          loading={choices.isLoading}
        />
      </div>
      {choices.isError && (
        <div role="alert">
          Could not load your policies.{" "}
          <Button onClick={() => choices.refetch()}>Retry</Button>
        </div>
      )}
      {problem && (
        <div className="empty" role="status">
          {problem}
          {query.isError && (
            <Button onClick={() => query.refetch()}>Retry</Button>
          )}
        </div>
      )}
      {!problem && !matches && (
        <Skeleton
          aria-label="Loading policy"
          variant="rounded"
          height={160}
          sx={{ bgcolor: COLORS.athensGrey }}
        />
      )}
      {!problem && matches && query.data && (
        <PolicyDirectory
          key={`${chainId}-${policyAddress}-${address}`}
          data={query.data}
          name={name}
        />
      )}
    </Box>
  )
}
