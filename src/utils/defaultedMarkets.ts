import { gql } from "@apollo/client"
import {
  DEFAULT_DELINQUENCY_PERIOD,
  getMarketDefaultStatus,
  SupportedChainId,
  usesLegacySubgraphSchema,
} from "@wildcatfi/wildcat-sdk"
import {
  isUnsignedInteger,
  LegacyDefaultSnapshot,
  LegacyDelinquencyChange,
  reconstructLegacyDefault,
} from "@wildcatfi/wildcat-sdk/dist/internal/legacy-default"

import { getAppSubgraphClient } from "@/lib/gateway/client"

export type DefaultedMarket = {
  address: string
  borrower: string
  defaultedAt?: number
}

export type DefaultedMarketsData = {
  markets: Record<string, DefaultedMarket>
  unknown: string[]
  // Oldest indexed block used to establish non-default status, in seconds.
  asOfTimestamp: number | null
}

const MARKETS_PAGE_SIZE = 200
const MAX_FUTURE_SKEW = 30_000
const HISTORY_PAGE_SIZE = 1000

const DEFAULT_HISTORY_FRAGMENT = gql`
  fragment DefaultHistoryFields on Market {
    id
    borrower
    createdAt
    delinquencyFeeBips
    delinquencyGracePeriod
    delinquencyStatusChangedIndex
    timeDelinquent
    isDelinquent
    isClosed
    lastInterestAccruedTimestamp
    marketClosedEvent {
      timestamp
    }
    delinquencyRecords(
      first: $historyFirst
      orderBy: delinquencyStatusChangedIndex
      orderDirection: asc
    ) {
      id
      delinquencyStatusChangedIndex
      isDelinquent
      blockNumber
      blockTimestamp
      blockLogIndex
    }
  }
`

const DEFAULT_HISTORIES_QUERY = gql`
  query getDefaultHistories(
    $first: Int!
    $skip: Int!
    $createdBefore: Int!
    $historyFirst: Int!
    $block: Block_height
  ) {
    markets(
      first: $first
      skip: $skip
      block: $block
      orderBy: createdAt
      orderDirection: asc
      where: {
        delinquencyStatusChangedIndex_gt: 0
        createdAt_lt: $createdBefore
      }
    ) {
      ...DefaultHistoryFields
    }
    _meta(block: $block) {
      deployment
      hasIndexingErrors
      block {
        number
        timestamp
      }
    }
  }
  ${DEFAULT_HISTORY_FRAGMENT}
`

const RECORDED_DEFAULT_HISTORIES_QUERY = gql`
  query getRecordedDefaultHistories(
    $first: Int!
    $skip: Int!
    $createdBefore: Int!
    $historyFirst: Int!
    $block: Block_height
  ) {
    markets(
      first: $first
      skip: $skip
      block: $block
      orderBy: id
      orderDirection: asc
      where: {
        or: [
          { defaultedAt_gt: "0" }
          {
            defaultedAt: null
            delinquencyStatusChangedIndex_gt: 0
            createdAt_lt: $createdBefore
          }
        ]
      }
    ) {
      defaultedAt
      ...DefaultHistoryFields
    }
    _meta(block: $block) {
      deployment
      hasIndexingErrors
      block {
        number
        timestamp
      }
    }
  }
  ${DEFAULT_HISTORY_FRAGMENT}
`

type DefaultHistory = LegacyDefaultSnapshot & {
  defaultedAt?: string | null
  borrower: string
  delinquencyRecords: LegacyDelinquencyChange[]
}

type DefaultHistoriesResult = {
  markets: DefaultHistory[]
  _meta: {
    deployment?: string | null
    hasIndexingErrors?: boolean | null
    block: { number?: number | null; timestamp?: number | null }
  } | null
}

type IndexedBlock = { deployment: string; number: number; timestamp: number }

// `pinned` is the block the first page was read at. Later pages are read at
// that same block, so one refresh never mixes two states of the index.
const getIndexedBlock = (
  meta: DefaultHistoriesResult["_meta"],
  now: number,
  pinned?: IndexedBlock,
): IndexedBlock | undefined => {
  const number = meta?.block.number
  const timestamp = meta?.block.timestamp
  if (
    !meta?.deployment ||
    meta.hasIndexingErrors !== false ||
    !isUnsignedInteger(number)
  )
    return undefined
  if (pinned) {
    // A pinned read can omit the block time. A different deployment, height or
    // time means the page did not come from the pinned block.
    return meta.deployment === pinned.deployment &&
      number === pinned.number &&
      (timestamp == null || timestamp === pinned.timestamp)
      ? pinned
      : undefined
  }
  if (!isUnsignedInteger(timestamp) || timestamp * 1000 > now + MAX_FUTURE_SKEW)
    return undefined
  return { deployment: meta.deployment, number, timestamp }
}

export const isDefaultedMarketsData = (
  value: unknown,
): value is DefaultedMarketsData => {
  if (!value || typeof value !== "object") return false
  const { markets, unknown, asOfTimestamp } =
    value as Partial<DefaultedMarketsData>
  return (
    !!markets &&
    typeof markets === "object" &&
    (asOfTimestamp === null || isUnsignedInteger(asOfTimestamp)) &&
    Array.isArray(unknown) &&
    unknown.every((address) => typeof address === "string") &&
    Object.values(markets).every(
      (market) =>
        typeof market?.address === "string" &&
        typeof market.borrower === "string",
    )
  )
}

export const fetchDefaultedMarkets = async (
  chainId: SupportedChainId,
  signal?: AbortSignal,
  clockOffset = 0,
  client = getAppSubgraphClient(chainId),
): Promise<DefaultedMarketsData> => {
  const now = () => Date.now() + clockOffset
  const createdBefore =
    Math.floor(Date.now() / 1000) - DEFAULT_DELINQUENCY_PERIOD

  const markets: DefaultedMarketsData["markets"] = {}
  const unknown: string[] = []
  const longHistories: DefaultHistory[] = []
  let asOfTimestamp: number | null = null
  let hasMissingMetadata = false
  let pinned: IndexedBlock | undefined

  for (let skip = 0; ; skip += MARKETS_PAGE_SIZE) {
    const {
      data: { markets: page, _meta: meta },
      // eslint-disable-next-line no-await-in-loop
    } = await client.query<DefaultHistoriesResult>({
      query: usesLegacySubgraphSchema(chainId)
        ? DEFAULT_HISTORIES_QUERY
        : RECORDED_DEFAULT_HISTORIES_QUERY,
      variables: {
        first: MARKETS_PAGE_SIZE,
        skip,
        createdBefore,
        historyFirst: HISTORY_PAGE_SIZE,
        ...(pinned ? { block: { number: pinned.number } } : {}),
      },
      fetchPolicy: "no-cache",
      context: { fetchOptions: { signal } },
    })

    const block = getIndexedBlock(meta, now(), pinned)
    if (block) {
      pinned = pinned ?? block
      asOfTimestamp = Math.min(
        asOfTimestamp ?? block.timestamp,
        block.timestamp,
      )
    } else {
      hasMissingMetadata = true
    }

    page.forEach((history) => {
      const { delinquencyRecords, borrower, ...snapshot } = history
      const address = snapshot.id.toLowerCase()
      if (!block) {
        unknown.push(address)
        return
      }
      if (snapshot.defaultedAt != null) {
        const recorded = Number(snapshot.defaultedAt)
        if (
          !/^\d+$/.test(snapshot.defaultedAt) ||
          !isUnsignedInteger(recorded) ||
          recorded > block.timestamp
        )
          unknown.push(address)
        else if (recorded > 0)
          markets[address] = {
            address,
            borrower: borrower.toLowerCase(),
            defaultedAt: recorded,
          }
        return
      }
      if (snapshot.delinquencyStatusChangedIndex > delinquencyRecords.length) {
        longHistories.push(history)
        return
      }
      const defaultedAt = reconstructLegacyDefault(
        snapshot,
        delinquencyRecords,
        block.timestamp,
        block.number,
      )
      if (defaultedAt === undefined) unknown.push(address)
      else if (defaultedAt !== null)
        markets[address] = {
          address,
          borrower: borrower.toLowerCase(),
          defaultedAt,
        }
    })

    if (page.length < MARKETS_PAGE_SIZE) break
  }

  const readLongHistory = async ({
    id,
    borrower,
    lastInterestAccruedTimestamp,
  }: DefaultHistory) => {
    const address = id.toLowerCase()
    try {
      const status = await getMarketDefaultStatus(client, {
        market: { address, chainId, lastInterestAccruedTimestamp },
        signal,
      })
      if (status.isDefaulted)
        markets[address] = {
          address,
          borrower: borrower.toLowerCase(),
          defaultedAt: status.defaultedAt,
        }
      else if (
        status.isDefaulted === false &&
        isUnsignedInteger(status.asOfTimestamp) &&
        status.asOfTimestamp * 1000 <= now() + MAX_FUTURE_SKEW
      ) {
        asOfTimestamp = Math.min(
          asOfTimestamp ?? status.asOfTimestamp,
          status.asOfTimestamp,
        )
      } else unknown.push(address)
    } catch {
      if (!signal?.aborted) unknown.push(address)
    }
  }

  await Promise.all(longHistories.map(readLongHistory))
  signal?.throwIfAborted()

  return {
    markets,
    unknown,
    asOfTimestamp: hasMissingMetadata ? null : asOfTimestamp,
  }
}
