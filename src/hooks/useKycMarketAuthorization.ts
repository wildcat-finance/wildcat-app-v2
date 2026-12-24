import { useQuery } from "@tanstack/react-query"
import type { PublicClient } from "viem"
import { usePublicClient } from "wagmi"

import { QueryKeys } from "@/config/query-keys"
import { getKycFactoryAddress } from "@/lib/kyc/deployments"
import {
  type KycHooksTarget,
  readKycMarketAuthorization,
} from "@/lib/kyc/marketAuthorization"

export function useKycMarketAuthorization(
  chainId: number,
  target?: KycHooksTarget,
  reserveNext = false,
) {
  const client = usePublicClient({ chainId })
  const factory = getKycFactoryAddress(chainId)
  return useQuery({
    queryKey: QueryKeys.Kyc.GET_KYC_HOOKS_AUTHORIZATION(
      chainId,
      target?.hooks,
      reserveNext,
    ),
    enabled: !!factory && !!target && !!client,
    queryFn: () =>
      readKycMarketAuthorization(
        client as PublicClient,
        factory!,
        target!,
        reserveNext,
      ),
    refetchInterval: (query) => (query.state.data === null ? false : 30_000),
  })
}
