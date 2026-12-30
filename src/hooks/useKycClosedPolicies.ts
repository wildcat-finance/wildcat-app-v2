import { useCallback } from "react"

import { useQuery } from "@tanstack/react-query"
import { type RoleProvider } from "@wildcatfi/wildcat-sdk"
import { type Address, getAddress, type PublicClient } from "viem"
import { usePublicClient } from "wagmi"

import { QueryKeys } from "@/config/query-keys"
import { getKycFactoryAddress } from "@/lib/kyc/deployments"
import { readKycRoleProviders } from "@/lib/kyc/policyClassification"
import {
  getOpenAccessProviderAddress,
  hasActivePullRoleProvider,
} from "@/utils/marketCapabilities"

const getActivePullProviders = (roleProviders: readonly RoleProvider[]) =>
  roleProviders
    .filter((provider) => hasActivePullRoleProvider([provider]))
    .map(({ providerAddress }) => providerAddress.toLowerCase())

export function useKycClosedPolicies(
  chainId: number,
  policies: readonly { roleProviders: readonly RoleProvider[] }[],
): (roleProviders: readonly RoleProvider[]) => boolean {
  const client = usePublicClient({ chainId })
  const factory = getKycFactoryAddress(chainId)
  const openAccess = factory ? getOpenAccessProviderAddress(chainId) : undefined
  const providers = [
    ...new Set(
      policies.flatMap(({ roleProviders }) =>
        getActivePullProviders(roleProviders),
      ),
    ),
  ]
    .filter((provider) => provider !== openAccess)
    .sort()
  const { data } = useQuery({
    queryKey: QueryKeys.Kyc.GET_KYC_ROLE_PROVIDERS(chainId, providers),
    enabled: !!factory && !!client && providers.length > 0,
    staleTime: Infinity,
    gcTime: Infinity,
    queryFn: () =>
      readKycRoleProviders(
        client as PublicClient,
        factory as Address,
        providers.map((provider) => getAddress(provider)),
      ),
    refetchInterval: (query) => {
      const result = query.state.data
      return !result || [...result.values()].includes(null) ? 30_000 : false
    },
  })
  return useCallback(
    (roleProviders: readonly RoleProvider[]) => {
      if (!factory || !data) return false
      const addresses = getActivePullProviders(roleProviders)
      return (
        addresses.length > 0 &&
        addresses.every((address) => data.get(address) === true)
      )
    },
    [factory, data],
  )
}
