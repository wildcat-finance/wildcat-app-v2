import { useQuery } from "@tanstack/react-query"

import { MarketSummary } from "@/app/api/market-summary/[market]/dto"

export const useMarketSummaryExists = (market: string, chainId: number) =>
  useQuery({
    queryKey: ["market-summary", chainId, market.toLowerCase()],
    queryFn: () =>
      fetch(`/api/market-summary/${market}?chainId=${chainId}`, {
        method: "HEAD",
      }).then((res) => res.ok),
  })

export const useMarketSummary = (market: string, chainId: number) =>
  useQuery({
    queryKey: ["market-summary", chainId, market.toLowerCase()],
    refetchOnMount: false,
    queryFn: async (): Promise<MarketSummary | null> => {
      const response = await fetch(
        `/api/market-summary/${market}?chainId=${chainId}`,
      )
      if (response.status === 404) return null
      if (!response.ok) {
        throw new Error(
          `Failed to load market summary (HTTP ${response.status})`,
        )
      }
      return response.json()
    },
    select: (summary) => summary ?? undefined,
  })
