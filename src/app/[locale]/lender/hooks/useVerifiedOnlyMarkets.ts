import { useCallback, useMemo } from "react"

import { useQuery } from "@tanstack/react-query"
import {
  KycBanks,
  KycMasks,
  kycRoleProviderV2Abi,
  type Market,
  type MarketAccount,
  type SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { usePublicClient } from "wagmi"

import {
  getMarketKycPolicyAddresses,
  isVerifiedOnlyDepositMarket,
} from "@/utils/marketCapabilities"

export function useVerifiedOnlyMarkets(
  chainId: SupportedChainId,
  accounts: readonly MarketAccount[],
) {
  const client = usePublicClient({ chainId })
  const policies = useMemo(
    () =>
      [
        ...new Set(
          accounts.flatMap(({ market }) =>
            market.chainId === chainId
              ? getMarketKycPolicyAddresses(market)
              : [],
          ),
        ),
      ].sort(),
    [accounts, chainId],
  )
  const { data } = useQuery({
    queryKey: ["verifiedMarketPolicies", chainId, policies],
    enabled: !!client && policies.length > 0,
    staleTime: Infinity,
    queryFn: () =>
      client!.multicall({
        contracts: policies.map((address) => ({
          address,
          abi: kycRoleProviderV2Abi,
          functionName: "policies" as const,
        })),
      }),
    // Policy masks are immutable. Retry only when a provider read failed.
    refetchInterval: (query) =>
      query.state.status === "error" ||
      query.state.data?.some((r) => r.status === "failure")
        ? 30_000
        : false,
  })
  const verifiedPolicies = useMemo(
    () =>
      new Set(
        policies
          .filter(
            (_, index) =>
              data?.[index]?.result?.some(
                ({ bank, requiredMask }) =>
                  bank === KycBanks.core &&
                  (requiredMask & KycMasks.verified) !== 0n, // eslint-disable-line no-bitwise
              ),
          )
          .map((address) => address.toLowerCase()),
      ),
    [policies, data],
  )
  return useCallback(
    (market: Market) =>
      market.chainId === chainId &&
      isVerifiedOnlyDepositMarket(market, verifiedPolicies),
    [chainId, verifiedPolicies],
  )
}
