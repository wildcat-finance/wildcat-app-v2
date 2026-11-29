import { useEffect } from "react"

import { useQuery } from "@tanstack/react-query"
import {
  hasDeploymentAddress,
  SupportedChainId,
  Market,
  TokenWrapper,
} from "@wildcatfi/wildcat-sdk"

import { QueryKeys } from "@/config/query-keys"
import { useEthersProvider } from "@/hooks/useEthersSigner"
import {
  getWrapperDiscoveryAttentionRefetch,
  getWrapperDiscoveryRefetchInterval,
} from "@/hooks/wrapper/wrapperDiscoveryPolicy"
import { getAppSubgraphClient } from "@/lib/gateway/client"

type UseWrapperForMarketResult = {
  wrapper: TokenWrapper | undefined
  wrapperAddress: string | undefined
  hasWrapper: boolean
  hasFactory: boolean
  isLoading: boolean
  isError: boolean
  error: Error | null
  refetch: () => void
}

export const useWrapperForMarket = (
  market: Market | undefined,
): UseWrapperForMarketResult => {
  const { provider, signer } = useEthersProvider({ chainId: market?.chainId })
  const signerOrProvider = signer ?? provider

  const chainId = market?.chainId as SupportedChainId | undefined
  const hasFactory =
    !!chainId && hasDeploymentAddress(chainId, "Wildcat4626WrapperFactory")

  const query = useQuery({
    queryKey: QueryKeys.Wrapper.GET_WRAPPER_FOR_MARKET(
      chainId ?? 0,
      market?.address,
    ),
    enabled: !!market && !!signerOrProvider && hasFactory,
    refetchInterval: (currentQuery) =>
      getWrapperDiscoveryRefetchInterval(!!currentQuery.state.data),
    queryFn: async () => {
      if (!market || !signerOrProvider || !chainId) throw new Error("No market")
      const discovered = await TokenWrapper.fromMarketWithSubgraph(
        getAppSubgraphClient(chainId),
        {
          chainId,
          signerOrProvider,
          market: market.address,
          fetchPolicy: "network-only",
          fallbackToFactory: true,
        },
      )
      return discovered ?? null
    },
    refetchOnMount: false,
    refetchOnWindowFocus: (currentQuery) =>
      getWrapperDiscoveryAttentionRefetch(!!currentQuery.state.data),
    refetchOnReconnect: (currentQuery) =>
      getWrapperDiscoveryAttentionRefetch(!!currentQuery.state.data),
  })

  const wrapper =
    hasFactory && signerOrProvider ? query.data ?? undefined : undefined
  useEffect(() => {
    if (wrapper && signerOrProvider && wrapper.provider !== signerOrProvider)
      wrapper.provider = signerOrProvider
  }, [wrapper, signerOrProvider])
  const wrapperAddress = wrapper?.address
  const hasWrapper = !!wrapper

  return {
    wrapper,
    wrapperAddress,
    hasWrapper,
    hasFactory,
    isLoading: query.isLoading,
    isError: query.isError,
    error: (query.error as Error) ?? null,
    refetch: query.refetch,
  }
}
