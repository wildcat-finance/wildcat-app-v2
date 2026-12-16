"use client"

import { useQuery } from "@tanstack/react-query"
import {
  getLenderMarketCatalogue,
  getSubgraphClient,
  MarketAccount,
  SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { constants, providers } from "ethers"

import { BorrowerWithName } from "@/app/[locale]/borrower/hooks/useBorrowerNames"
import { refreshLenderMarketAccounts } from "@/app/[locale]/lender/hooks/refreshLenderMarketAccounts"
import { useChainDefaultedMarkets } from "@/hooks/useDefaultedMarkets"
import { fetchTokenUsdPrices } from "@/lib/protocol-stats/queries"
import { EXCLUDED_MARKETS_FILTER } from "@/utils/constants"
import { combineFilters } from "@/utils/filters"
import {
  getSubgraphMarketOnboardingMode,
  MarketOnboardingByAddress,
} from "@/utils/marketOnboarding"
import { isFrontendVisibleMarket } from "@/utils/marketType"

export const EMBED_CHAIN_ID = SupportedChainId.Mainnet

const REFRESH_INTERVAL = 60_000

let provider: providers.StaticJsonRpcProvider | undefined

const getProvider = () => {
  if (!provider) {
    provider = new providers.StaticJsonRpcProvider(
      `https://eth-mainnet.g.alchemy.com/v2/${
        process.env.NEXT_PUBLIC_ALCHEMY_API_KEY ?? ""
      }`,
      EMBED_CHAIN_ID,
    )
  }
  return provider
}

type EmbedMarketsData = {
  accounts: MarketAccount[]
  onboardingByMarket: MarketOnboardingByAddress
}

const fetchEmbedMarkets = async (): Promise<EmbedMarketsData> => {
  const signerOrProvider = getProvider()
  const { accounts } = await getLenderMarketCatalogue(
    getSubgraphClient(EMBED_CHAIN_ID),
    {
      lender: constants.AddressZero,
      fetchPolicy: "network-only",
      chainId: EMBED_CHAIN_ID,
      signerOrProvider,
      marketFilter: combineFilters([{}, ...EXCLUDED_MARKETS_FILTER]),
    },
  )
  const visibleAccounts = accounts.filter(({ market }) =>
    isFrontendVisibleMarket(market),
  )

  const onboardingByMarket: MarketOnboardingByAddress = {}
  visibleAccounts.forEach(({ market }) => {
    const mode = getSubgraphMarketOnboardingMode(market)
    if (mode) onboardingByMarket[market.address.toLowerCase()] = mode
  })

  await refreshLenderMarketAccounts(
    EMBED_CHAIN_ID,
    signerOrProvider,
    undefined,
    visibleAccounts,
    false,
  ).catch(() => visibleAccounts)

  return { accounts: visibleAccounts, onboardingByMarket }
}

export function useEmbedMarkets() {
  const markets = useQuery({
    queryKey: ["embed-markets", EMBED_CHAIN_ID],
    queryFn: fetchEmbedMarkets,
    staleTime: REFRESH_INTERVAL,
    refetchInterval: REFRESH_INTERVAL,
    refetchOnWindowFocus: false,
  })

  const borrowers = useQuery({
    queryKey: ["embed-borrower-names", EMBED_CHAIN_ID],
    queryFn: async () => {
      const res = await fetch(`/api/borrower-names?chainId=${EMBED_CHAIN_ID}`)
      if (!res.ok) throw new Error(`Borrower names: ${res.status}`)
      return res.json() as Promise<BorrowerWithName[]>
    },
    staleTime: 5 * REFRESH_INTERVAL,
    refetchOnWindowFocus: false,
  })

  const tokenAddresses = Array.from(
    new Set(
      (markets.data?.accounts ?? []).map(({ market }) =>
        market.underlyingToken.address.toLowerCase(),
      ),
    ),
  ).sort()

  const prices = useQuery({
    queryKey: ["embed-usd-prices", EMBED_CHAIN_ID, tokenAddresses],
    queryFn: () => fetchTokenUsdPrices(EMBED_CHAIN_ID, tokenAddresses),
    enabled: tokenAddresses.length > 0,
    staleTime: REFRESH_INTERVAL,
    refetchOnWindowFocus: false,
  })

  const defaults = useChainDefaultedMarkets(EMBED_CHAIN_ID)

  const isLoading =
    markets.isPending ||
    borrowers.isPending ||
    (tokenAddresses.length > 0 && prices.isPending) ||
    defaults.isLoading

  return {
    accounts: markets.data?.accounts ?? [],
    onboardingByMarket: markets.data?.onboardingByMarket ?? {},
    borrowers: borrowers.data,
    usdPrices: prices.data,
    defaults,
    isLoading,
    isError: (markets.isError && !markets.data) || defaults.isError,
  }
}
