import type { QueryClient } from "@tanstack/react-query"

import { QueryKeys } from "@/config/query-keys"

import { invalidateMarketAccountQueries } from "./marketAccountQueries"
import { invalidateMarketListQueries } from "./marketListQueries"

/** Refresh the affected account plus every list projection derived from it. */
export const invalidateMarketStateQueries = ({
  client,
  chainId,
  marketAddress,
  accountAddress,
}: {
  client: QueryClient
  chainId: number
  marketAddress: string
  accountAddress?: string
}) => {
  invalidateMarketAccountQueries({
    client,
    chainId,
    marketAddress,
    accountAddress,
  })
  client.invalidateQueries({
    queryKey: QueryKeys.Markets.GET_MARKET_RECORDS(chainId, marketAddress),
  })
  invalidateMarketListQueries({ client, chainId })
}
