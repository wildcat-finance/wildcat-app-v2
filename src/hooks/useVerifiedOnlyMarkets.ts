import { useCallback, useMemo } from "react"

import { useQuery } from "@tanstack/react-query"
import {
  getDeploymentAddress,
  hasDeploymentAddress,
  isSupportedChainId,
  type Market,
  type SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import type { Address, PublicClient } from "viem"
import { usePublicClient } from "wagmi"

import { QueryKeys } from "@/config/query-keys"
import { readVerifiedKycPolicies } from "@/lib/kyc/policyClassification"
import {
  getActivePullProviderAddresses,
  isKycMarket,
  isVerifiedOnlyMarket,
} from "@/utils/marketCapabilities"

const EMPTY_POLICIES: ReadonlyMap<string, boolean | null> = new Map()

function useVerifiedPolicies(
  chainId: SupportedChainId,
  markets: readonly Market[],
) {
  const client = usePublicClient({ chainId })
  const hasFactory =
    isSupportedChainId(chainId) &&
    hasDeploymentAddress(chainId, "KYCRoleProviderFactory")
  const addresses = useMemo(
    () =>
      [
        ...new Set(
          markets.flatMap((market) =>
            market.chainId === chainId
              ? getActivePullProviderAddresses(market)
              : [],
          ),
        ),
      ].sort(),
    [markets, chainId],
  )
  const { data } = useQuery({
    queryKey: QueryKeys.LenderKyc.GET_VERIFIED_POLICIES(chainId, addresses),
    enabled: hasFactory && addresses.length > 0 && !!client,
    staleTime: Infinity,
    gcTime: Infinity,
    queryFn: () =>
      readVerifiedKycPolicies(
        client as PublicClient,
        getDeploymentAddress(chainId, "KYCRoleProviderFactory") as Address,
        addresses as Address[],
      ),
    refetchInterval: (query) => {
      const policies = query.state.data
      return !policies || [...policies.values()].includes(null) ? 30_000 : false
    },
  })
  return data ?? EMPTY_POLICIES
}

export function useKycMarkets(
  chainId: SupportedChainId,
  markets: readonly Market[],
) {
  const verifiedPolicies = useVerifiedPolicies(chainId, markets)
  return useCallback(
    (market: Market) =>
      market.chainId === chainId && isKycMarket(market, verifiedPolicies),
    [chainId, verifiedPolicies],
  )
}

export function useVerifiedOnlyMarkets(
  chainId: SupportedChainId,
  markets: readonly Market[],
) {
  const verifiedPolicies = useVerifiedPolicies(chainId, markets)
  return useCallback(
    (market: Market) =>
      market.chainId === chainId &&
      isVerifiedOnlyMarket(market, verifiedPolicies),
    [chainId, verifiedPolicies],
  )
}
