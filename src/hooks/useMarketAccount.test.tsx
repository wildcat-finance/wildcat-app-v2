/* eslint-disable import/no-extraneous-dependencies */
import { PropsWithChildren } from "react"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import {
  getIndexedLenderAccountSummaryForMarket,
  Market,
  MarketAccount,
  MarketVersion,
  Token,
} from "@wildcatfi/wildcat-sdk"
import type { Provider } from "@wildcatfi/wildcat-sdk"

import { useLenderMarketAccountQuery } from "@/app/[locale]/lender/market/[address]/hooks/useLenderMarketAccount"

jest.mock("@wildcatfi/wildcat-sdk", () => ({
  ...jest.requireActual("@wildcatfi/wildcat-sdk"),
  getSubgraphClient: jest.fn(() => ({})),
  getIndexedLenderAccountSummaryForMarket: jest.fn(),
}))
jest.mock("viem", () => ({
  ...jest.requireActual("viem"),
  getAddress: (value: string) => value,
  isAddress: (value: string) => /^0x[a-fA-F0-9]{40}$/.test(value),
}))
jest.mock("wagmi", () => ({ useAccount: jest.fn() }))
jest.mock("@/hooks/useEthersSigner", () => ({ useEthersProvider: jest.fn() }))
jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: () => ({ chainId: 1 }),
}))

const address = "0x0000000000000000000000000000000000000001"
const wallet = "0x0000000000000000000000000000000000000002"
const provider = {} as Provider
const token = new Token(1, address, "Test USD", "USDC", 6, false, provider)
const ray = BigInt(10) ** BigInt(27)
const makeMarket = (version: MarketVersion) =>
  ({
    address,
    chainId: 1,
    version,
    provider,
    underlyingToken: token,
    marketToken: token,
    scaleFactor: ray,
    lastInterestAccruedTimestamp: 20,
  }) as Market

describe("independent live market accounts", () => {
  let client: QueryClient
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  beforeEach(() => {
    jest.clearAllMocks()
    client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    })
    jest
      .mocked(getIndexedLenderAccountSummaryForMarket)
      .mockReturnValue(new Promise(() => {}))
  })
  afterEach(() => {
    cleanup()
    client.clear()
    jest.restoreAllMocks()
  })

  it.each([MarketVersion.V1, MarketVersion.V2])(
    "starts the SDK live reader for version %s before indexed history completes",
    async (version) => {
      const market = makeMarket(version)
      const live = MarketAccount.fromMarketDataOnly(market, wallet, true)
      const v1 = jest
        .spyOn(MarketAccount, "getMarketAccount")
        .mockResolvedValue(live)
      const v2 = jest
        .spyOn(MarketAccount, "getMarketAccountV2")
        .mockResolvedValue(live)
      const { result } = renderHook(
        () =>
          useLenderMarketAccountQuery({
            market,
            lender: wallet,
            provider,
            enabled: true,
          }),
        { wrapper },
      )
      await waitFor(() =>
        expect(result.current.authoritativeStatus).toBe("resolved"),
      )
      expect(v1).toHaveBeenCalledWith(1, provider, wallet, address)
      expect(v2).not.toHaveBeenCalled()
      expect(result.current.authoritativeAccount).toBe(live)
      expect(result.current.isLoadingInitial).toBe(true)
    },
  )

  it("adds late indexed history without replacing live balances or mutating either cache", async () => {
    const market = makeMarket(MarketVersion.V1)
    const live = MarketAccount.fromMarketDataOnly(market, wallet, true)
    live.marketBalance = token.getAmount(12)
    live.scaledMarketBalance = BigInt(12)
    jest.spyOn(MarketAccount, "getMarketAccount").mockResolvedValue(live)
    let finishHistory!: (value: MarketAccount) => void
    jest.mocked(getIndexedLenderAccountSummaryForMarket).mockReturnValue(
      new Promise((resolve) => {
        finishHistory = resolve
      }),
    )
    const { result } = renderHook(
      () =>
        useLenderMarketAccountQuery({
          market,
          lender: wallet,
          provider,
          enabled: true,
        }),
      { wrapper },
    )
    await waitFor(() =>
      expect(result.current.authoritativeStatus).toBe("resolved"),
    )
    const indexed = MarketAccount.fromMarketDataOnly(market, wallet, false)
    indexed.totalDeposited = token.getAmount(8)
    indexed.totalInterestEarned = token.getAmount(2)
    indexed.lastScaleFactor = ray
    indexed.lastUpdatedTimestamp = 10
    indexed.numPendingWithdrawalBatches = 3
    await act(async () => finishHistory(indexed))
    await waitFor(() =>
      expect(result.current.data?.totalDeposited?.raw).toBe(BigInt(8)),
    )
    expect(result.current.data).toBeInstanceOf(MarketAccount)
    expect(result.current.data?.marketBalance.raw).toBe(BigInt(12))
    expect(result.current.data?.isAuthorizedOnController).toBe(true)
    expect(result.current.data?.numPendingWithdrawalBatches).toBe(3)
    expect(result.current.data?.depositRecords).toBe(indexed.depositRecords)
    expect(result.current.data?.lastUpdatedTimestamp).toBe(20)
    expect(indexed.lastUpdatedTimestamp).toBe(10)
    expect(indexed.marketBalance.raw).toBe(BigInt(0))
    expect(live.totalDeposited).toBeUndefined()
    expect(result.current.authoritativeAccount).toBe(live)
  })
})
