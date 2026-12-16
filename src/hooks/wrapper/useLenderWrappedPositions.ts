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
  WrappedMarket,
} from "@wildcatfi/wildcat-sdk"

import { QueryKeys } from "@/config/query-keys"
import { useEthersProvider } from "@/hooks/useEthersSigner"

/** Indexed wrapper balances by market. Null means the balance has never been read. */
export type WrappedPositions = Partial<Record<string, TokenAmount | null>>

const NO_POSITIONS: WrappedPositions = {}

const REFRESH_INTERVAL = 60_000

const WRAPPER_READ_CONCURRENCY = 6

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
  const needsBalances = hasFactory && !!account

  const query = useQuery({
    queryKey,
    enabled: needsBalances && !!provider,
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

      const wrappers: WrappedMarket[] = []
      let after: GetWrappedMarketsPageOptions["after"]
      do {
        // eslint-disable-next-line no-await-in-loop
        const page = await getWrappedMarketsPage(subgraphClient, { after })
        // Only wrappers deployed by this chain's Wildcat factory count.
        wrappers.push(
          ...page.items.filter(
            ({ tokenWrapper }) =>
              tokenWrapper.factory.address.toLowerCase() === factory,
          ),
        )
        after = page.pageInfo.nextCursor
      } while (after)

      const previous = queryClient.getQueryData<WrappedPositions>(queryKey)
      const positions: WrappedPositions = {}
      for (let i = 0; i < wrappers.length; i += WRAPPER_READ_CONCURRENCY) {
        const batch = wrappers.slice(i, i + WRAPPER_READ_CONCURRENCY)
        // eslint-disable-next-line no-await-in-loop
        await Promise.all(
          batch.map(async ({ id, tokenWrapper }) => {
            const market = id.toLowerCase()
            try {
              positions[market] = await queryClient.fetchQuery({
                queryKey: [...queryKey, tokenWrapper.address.toLowerCase()],
                staleTime: 0,
                retry: 1,
                queryFn: async () => {
                  const wrapper = TokenWrapper.fromSubgraphData(
                    supportedChainId,
                    provider,
                    tokenWrapper,
                  )
                  const shares = wrapper.shareToken.getAmount(
                    await wrapper.shareToken.contract.balanceOf(account),
                  )
                  if (!shares.raw.isZero()) {
                    const assets = await wrapper.convertToAssets(shares)
                    if (
                      assets.gte(wrapper.marketToken.parseAmount(DUST_AMOUNT))
                    ) {
                      return assets
                    }
                  }
                  return wrapper.marketToken.getAmount(0)
                },
              })
            } catch {
              positions[market] = previous?.[market] ?? null
            }
          }),
        )
      }
      return positions
    },
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  })

  return {
    positions: needsBalances ? query.data : NO_POSITIONS,
    isLoading: needsBalances && (!provider || query.isLoading),
    hasUnavailablePositions:
      needsBalances &&
      (query.data ? Object.values(query.data).includes(null) : query.isError),
  }
}
