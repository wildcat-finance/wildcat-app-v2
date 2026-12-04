import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  getDeploymentAddress,
  getSubgraphClient,
  getWrappedMarketsPage,
  GetWrappedMarketsPageOptions,
  hasDeploymentAddress,
  SupportedChainId,
  TokenAmount,
  TokenWrapper,
} from "@wildcatfi/wildcat-sdk"

import { QueryKeys } from "@/config/query-keys"
import { useEthersProvider } from "@/hooks/useEthersSigner"

/** Market-token value of a lender's wrapper shares, by lowercase market address. */
export type WrappedPositions = Record<string, TokenAmount>

const NO_POSITIONS: WrappedPositions = {}

const REFRESH_INTERVAL = 60_000

// Same floor as the market page: dust shares render as 0 and are not a position.
const DUST_AMOUNT = "0.00001"

export const useLenderWrappedPositions = (
  chainId: number | undefined,
  lender: string | undefined,
) => {
  const { provider } = useEthersProvider({ chainId })
  const queryClient = useQueryClient()
  const account = lender?.toLowerCase()
  const hasFactory =
    !!chainId &&
    hasDeploymentAddress(
      chainId as SupportedChainId,
      "Wildcat4626WrapperFactory",
    )

  const queryKey = QueryKeys.Wrapper.GET_LENDER_POSITIONS(chainId ?? 0, account)

  const query = useQuery({
    queryKey,
    enabled: hasFactory && !!account && !!provider,
    refetchInterval: REFRESH_INTERVAL,
    staleTime: REFRESH_INTERVAL,
    retry: 1,
    queryFn: async (): Promise<WrappedPositions> => {
      if (!chainId || !account || !provider) throw new Error("No lender")
      const supportedChainId = chainId as SupportedChainId
      const subgraphClient = getSubgraphClient(supportedChainId)
      const factory = getDeploymentAddress(
        supportedChainId,
        "Wildcat4626WrapperFactory",
      ).toLowerCase()

      const wrappers: { market: string; wrapper: TokenWrapper }[] = []
      let after: GetWrappedMarketsPageOptions["after"]
      do {
        // eslint-disable-next-line no-await-in-loop
        const page = await getWrappedMarketsPage(subgraphClient, { after })
        page.items.forEach(({ id, tokenWrapper }) => {
          // Only wrappers deployed by this chain's Wildcat factory count.
          if (tokenWrapper.factory.address.toLowerCase() !== factory) return
          const wrapper = (() => {
            try {
              return TokenWrapper.fromSubgraphData(
                supportedChainId,
                provider,
                tokenWrapper,
              )
            } catch {
              return undefined
            }
          })()
          if (wrapper) wrappers.push({ market: id.toLowerCase(), wrapper })
        })
        after = page.pageInfo.nextCursor
      } while (after)

      const previous = queryClient.getQueryData<WrappedPositions>(queryKey)

      const results = await Promise.allSettled(
        wrappers.map(async ({ wrapper }) => {
          const shares = wrapper.shareToken.getAmount(
            await wrapper.shareToken.contract.balanceOf(account),
          )
          if (shares.raw.isZero()) return undefined
          const assets = await wrapper.convertToAssets(shares)
          if (assets.lt(wrapper.marketToken.parseAmount(DUST_AMOUNT))) {
            return undefined
          }
          return assets
        }),
      )

      const positions: WrappedPositions = {}
      results.forEach((result, index) => {
        const { market } = wrappers[index]
        if (result.status === "fulfilled") {
          if (result.value) positions[market] = result.value
          return
        }
        const known = previous?.[market]
        if (known) positions[market] = known
      })
      return positions
    },
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  })

  return {
    positions: query.data ?? NO_POSITIONS,
    isLoading: query.isLoading,
  }
}
