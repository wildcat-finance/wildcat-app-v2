import { useQuery } from "@tanstack/react-query"
import { SupportedChainId } from "@wildcatfi/wildcat-sdk"

import { useEthersProvider } from "@/hooks/useEthersSigner"
import {
  type KycHooksTarget,
  readKycMarketAuthorization,
  sepoliaKycFactory,
} from "@/lib/kyc/marketAuthorization"

const chainId = SupportedChainId.Sepolia

export function useKycMarketAuthorization(
  target?: KycHooksTarget,
  reserveNext = false,
) {
  const { publicClient } = useEthersProvider({ chainId })
  return useQuery({
    queryKey: [
      "kycFactory",
      chainId,
      sepoliaKycFactory,
      "authorization",
      target?.hooksFactory,
      target?.hooks,
      reserveNext,
    ],
    enabled: !!target && !!publicClient,
    queryFn: () =>
      readKycMarketAuthorization(publicClient!, target!, reserveNext),
    refetchInterval: (query) => (query.state.data === null ? false : 30_000),
  })
}
