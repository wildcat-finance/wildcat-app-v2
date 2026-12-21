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

/** Wrapper balances by market. Null means the balance is unavailable. */
export type WrappedPositions = Partial<Record<string, TokenAmount | null>>

type WrappedBalances = {
  current: WrappedPositions
  lastKnown: WrappedPositions
}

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
    queryFn: async (): Promise<WrappedBalances> => {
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

      const previous =
        queryClient.getQueryData<WrappedBalances>(queryKey)?.lastKnown
      const current: WrappedPositions = {}
      const lastKnown: WrappedPositions = {}
      for (let i = 0; i < wrappers.length; i += WRAPPER_READ_CONCURRENCY) {
        const batch = wrappers.slice(i, i + WRAPPER_READ_CONCURRENCY)
        // eslint-disable-next-line no-await-in-loop
        await Promise.all(
          batch.map(async ({ id, tokenWrapper }) => {
            const market = id.toLowerCase()
            try {
              current[market] = await queryClient.fetchQuery({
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
              current[market] = null
            }
            // Keep wrapper-only rows visible. Adding old shares to a fresh
            // direct balance can count the same tokens twice after an unwrap.
            lastKnown[market] = current[market] ?? previous?.[market] ?? null
          }),
        )
      }
      return { current, lastKnown }
    },
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  })

  // A failed catalogue refresh leaves the previous data in the query cache.
  const positions = query.isError ? undefined : query.data?.current
  return {
    positions: needsBalances ? positions : NO_POSITIONS,
    lastKnownPositions: needsBalances ? query.data?.lastKnown : NO_POSITIONS,
    isLoading: needsBalances && (!provider || query.isLoading),
    hasUnavailablePositions:
      needsBalances &&
      (positions ? Object.values(positions).includes(null) : query.isError),
  }
}
