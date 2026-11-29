import {
  ApolloClient,
  from,
  gql,
  HttpLink,
  InMemoryCache,
} from "@apollo/client"
import { RetryLink } from "@apollo/client/link/retry"
import {
  getDeploymentAddress,
  hasDeploymentAddress,
  SubgraphUrls,
  SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { type Address, getAddress } from "viem"

import { getGatewayToken } from "@/lib/gateway/server"

import { UPSTREAM_TIMEOUT_MS } from "../constants"
import type { DestinationTokenForm } from "../types"

const WRAPPED_MARKETS = gql`
  query WrappedMarkets($after: ID!, $block: Block_height) {
    _meta(block: $block) {
      block {
        number
      }
      hasIndexingErrors
    }
    markets(
      first: 100
      orderBy: id
      orderDirection: asc
      block: $block
      where: { id_gt: $after, isRegistered: true, tokenWrapper_not: null }
    ) {
      id
      borrower
      asset {
        address
      }
      tokenWrapper {
        address
        factory {
          address
        }
      }
    }
  }
`

type WrappedMarketPage = {
  _meta: { block: { number: number }; hasIndexingErrors: boolean }
  markets: {
    id: string
    borrower: string
    asset: { address: string }
    tokenWrapper: { address: string; factory: { address: string } }
  }[]
}

/** A Wildcat market and the tokens of it that platforms can take. */
export type WildcatToken = {
  market: Address
  asset: Address
  borrower: Address
  wrapper: Address
}

export const tokenAddressOf: Record<
  DestinationTokenForm,
  (token: WildcatToken) => Address
> = {
  wrapper: (token) => token.wrapper,
}

// The inventory is fatal to the whole response, so each request gets one
// retry and every attempt its own timeout.
const createSubgraphClient = (chainId: SupportedChainId) =>
  new ApolloClient({
    cache: new InMemoryCache(),
    link: from([
      new RetryLink({ attempts: { max: 2 } }),
      new HttpLink({
        uri: SubgraphUrls[chainId],
        headers: { Authorization: `Bearer ${getGatewayToken()}` },
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            redirect: "error",
            signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
          }),
      }),
    ]),
  })

/** Registered markets that have a Wildcat 4626 wrapper, read from the subgraph. */
export const getWildcatTokens = async (
  chainId: SupportedChainId,
): Promise<WildcatToken[]> => {
  if (!hasDeploymentAddress(chainId, "Wildcat4626WrapperFactory")) return []

  const factory = getDeploymentAddress(
    chainId,
    "Wildcat4626WrapperFactory",
  ).toLowerCase()
  const client = createSubgraphClient(chainId)
  const tokens: WildcatToken[] = []
  let after = ""
  let block: { number: number } | undefined
  for (;;) {
    // eslint-disable-next-line no-await-in-loop
    const { data } = await client.query<WrappedMarketPage>({
      query: WRAPPED_MARKETS,
      variables: { after, block },
      fetchPolicy: "no-cache",
    })
    const { _meta: meta } = data
    if (!meta || meta.hasIndexingErrors)
      throw Error("Wrapper inventory is unavailable")
    block ??= { number: meta.block.number }
    data.markets.forEach((market) => {
      if (market.tokenWrapper.factory.address.toLowerCase() === factory) {
        tokens.push({
          market: getAddress(market.id),
          wrapper: getAddress(market.tokenWrapper.address),
          asset: getAddress(market.asset.address),
          borrower: getAddress(market.borrower),
        })
      }
    })
    if (data.markets.length < 100) break
    after = data.markets[data.markets.length - 1].id
  }

  return tokens
}
