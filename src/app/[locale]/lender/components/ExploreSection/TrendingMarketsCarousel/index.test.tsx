// eslint-disable-next-line import/no-extraneous-dependencies
import { render, screen } from "@testing-library/react"
import { MarketAccount, SupportedChainId } from "@wildcatfi/wildcat-sdk"

import { useLenderMarketsContext } from "@/app/[locale]/lender/context"
import { useRecentDeposits } from "@/app/[locale]/lender/hooks/useRecentDeposits"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { isMarketHealthy } from "@/utils/marketStatus"

import { TrendingMarketsCarousel } from "."
import { useTrendingUsdPrices } from "./useTrendingUsdPrices"

jest.mock("@/hooks/useVerifiedOnlyMarkets", () => ({
  useMarketKyc: () => () => ({ usesKyc: false, verifiedOnly: false }),
  useVerifiedOnlyMarkets: () => () => false,
}))
jest.mock("@/app/[locale]/lender/context", () => ({
  useLenderMarketsContext: jest.fn(),
}))
jest.mock("viem", () => ({
  formatUnits: (value: bigint) => value.toString(),
}))
jest.mock("@/app/[locale]/lender/hooks/useRecentDeposits", () => ({
  useRecentDeposits: jest.fn(),
}))
jest.mock("@/providers/lenderVerificationContext", () => ({
  useLenderVerificationStatus: () => undefined,
}))
jest.mock("@/hooks/useMobileResolution", () => ({
  useMobileResolution: jest.fn(),
}))
jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: jest.fn(),
}))
jest.mock("@/utils/marketStatus", () => ({
  getMarketStatusChip: jest.fn(() => ({})),
  getPenaltyBorrowers: jest.fn(() => new Set()),
  isExploreVisible: jest.fn(() => true),
  isMarketHealthy: jest.fn(() => true),
}))
jest.mock("@/utils/marketType", () => ({
  getMarketTypeChip: jest.fn(() => ({ kind: "OpenTerm" })),
}))
jest.mock("./useTrendingUsdPrices", () => ({
  useTrendingUsdPrices: jest.fn(),
}))
jest.mock("@/hooks/destinations/useDestinations", () => ({
  useDestinations: () => ({
    markets: {},
    refreshFailed: false,
    stalePlatforms: [],
    isPending: false,
    isSettled: true,
  }),
}))
jest.mock("./TrendingMarketsCard", () => ({
  TrendingMarketCard: ({
    variant,
    value,
    context,
    marketName,
  }: {
    variant: string
    value: string
    context?: string
    marketName: string
  }) => (
    <div
      data-testid={`trending-${variant}`}
      data-value={value}
      data-context={context}
      data-market={marketName}
    />
  ),
}))

const emptyActivity = {
  last7d: {},
  broad: {},
  netInflow7d: {},
  netInflow30d: {},
  netInflow90d: {},
}

const amount = (value: bigint) => ({
  raw: { toBigInt: () => value },
  gt: (other: number) => value > BigInt(other),
})

const makeMarketAccount = ({
  totalSupply = BigInt(100),
  latestDepositTimestamp,
}: {
  totalSupply?: bigint
  latestDepositTimestamp?: number
} = {}): MarketAccount =>
  ({
    market: {
      address: "0x0000000000000000000000000000000000000001",
      name: "Test Market",
      borrower: "0x0000000000000000000000000000000000000002",
      chainId: SupportedChainId.Mainnet,
      latestDepositTimestamp,
      deployedEvent: { blockTimestamp: 1_700_000_000 },
      underlyingToken: {
        address: "0x0000000000000000000000000000000000000003",
        symbol: "USDC",
        decimals: 6,
      },
      totalSupply: amount(totalSupply),
      maxTotalSupply: amount(BigInt(1_000_000)),
      annualInterestBips: 1_000,
      lastInterestAccruedTimestamp: Math.floor(Date.now() / 1000),
      timeDelinquent: 0,
      delinquencyGracePeriod: 0,
      delinquencyFeeBips: 0,
      withdrawalBatchDuration: 3_600,
    },
  }) as unknown as MarketAccount

const makeLenderMarketsContext = (
  marketAccounts: MarketAccount[],
): ReturnType<typeof useLenderMarketsContext> => ({
  marketAccounts,
  borrowers: [],
  isLoadingInitial: false,
  isLoadingUpdate: false,
  onboardingByMarket: {},
  onboardingStatus: "ready",
  policyMarkets: new Set<string>(),
  isPolicyMarketsLoading: false,
  defaults: {
    isLoading: false,
    isError: false,
    hasStatus: true,
    isDefaulted: () => false,
    isDefaultedForDisplay: () => false,
    defaultedMarketsOfBorrower: () => [],
  },
  isWrappedPositionsLoading: false,
  hasUnavailableWrappedPositions: false,
  hasPosition: (account) => account.hasEverInteracted,
  getLoan: (account) => account.marketBalance,
})

describe("TrendingMarketsCarousel", () => {
  beforeEach(() => {
    Object.defineProperty(global, "ResizeObserver", {
      configurable: true,
      value: jest.fn(() => ({
        observe: jest.fn(),
        disconnect: jest.fn(),
      })),
    })
    jest.mocked(useMobileResolution).mockReturnValue(false)
    jest.mocked(isMarketHealthy).mockReturnValue(true)
    jest.mocked(useSelectedNetwork).mockReturnValue({
      chainId: SupportedChainId.Mainnet,
    } as ReturnType<typeof useSelectedNetwork>)
    jest
      .mocked(useTrendingUsdPrices)
      .mockReturnValue({ data: {} } as ReturnType<typeof useTrendingUsdPrices>)
  })

  afterEach(() => jest.clearAllMocks())

  it("excludes an unresolved market while keeping resolved suggestions", () => {
    const unresolved = makeMarketAccount()
    const resolved = makeMarketAccount()
    resolved.market.address = "0x0000000000000000000000000000000000000004"
    resolved.market.name = "Resolved market"
    const context = makeLenderMarketsContext([unresolved, resolved])
    context.defaults = {
      ...context.defaults,
      isError: true,
      isDefaulted: (address) =>
        address === unresolved.market.address ? undefined : false,
      isDefaultedForDisplay: (address) =>
        address === unresolved.market.address ? undefined : false,
    }
    jest.mocked(useLenderMarketsContext).mockReturnValue(context)
    jest.mocked(useRecentDeposits).mockReturnValue({
      data: emptyActivity,
      isLoading: false,
      isError: false,
    })
    render(<TrendingMarketsCarousel />)
    screen.getAllByTestId(/^trending-/).forEach((card) => {
      expect(card.getAttribute("data-market")).toBe("Resolved market")
    })
  })

  it("keeps suggestions while an expired status refreshes", () => {
    const context = makeLenderMarketsContext([makeMarketAccount()])
    context.defaults = {
      ...context.defaults,
      isDefaulted: () => undefined,
      isDefaultedForDisplay: () => false,
    }
    jest.mocked(useLenderMarketsContext).mockReturnValue(context)
    jest.mocked(useRecentDeposits).mockReturnValue({
      data: emptyActivity,
      isLoading: false,
      isError: false,
    })
    render(<TrendingMarketsCarousel />)
    expect(screen.getAllByTestId(/^trending-/)).toHaveLength(5)
  })

  it("keeps all five slots when activity data is unavailable", () => {
    jest
      .mocked(useLenderMarketsContext)
      .mockReturnValue(makeLenderMarketsContext([makeMarketAccount()]))
    jest.mocked(useRecentDeposits).mockReturnValue({
      data: emptyActivity,
      isLoading: false,
      isError: true,
    })

    render(<TrendingMarketsCarousel />)

    expect(screen.getAllByTestId(/^trending-/)).toHaveLength(5)
    expect(
      screen.getByTestId("trending-fastestGrowing").getAttribute("data-value"),
    ).toBe("—")
    expect(
      screen
        .getByTestId("trending-fastestGrowing")
        .getAttribute("data-context"),
    ).toBe("Unavailable")
    expect(
      screen.getByTestId("trending-popular").getAttribute("data-value"),
    ).toBe("—")
  })

  it("keeps all five slots when mainnet has no activity in 30 days", () => {
    jest
      .mocked(useLenderMarketsContext)
      .mockReturnValue(
        makeLenderMarketsContext([
          makeMarketAccount({ latestDepositTimestamp: 1 }),
        ]),
      )
    jest.mocked(useRecentDeposits).mockReturnValue({
      data: emptyActivity,
      isLoading: false,
      isError: false,
    })

    render(<TrendingMarketsCarousel />)

    expect(screen.getAllByTestId(/^trending-/)).toHaveLength(5)
  })

  it("keeps the Peak APR slot when every market is unfunded", () => {
    jest
      .mocked(useLenderMarketsContext)
      .mockReturnValue(
        makeLenderMarketsContext([
          makeMarketAccount({ totalSupply: BigInt(0) }),
        ]),
      )
    jest.mocked(useRecentDeposits).mockReturnValue({
      data: emptyActivity,
      isLoading: false,
      isError: false,
    })

    render(<TrendingMarketsCarousel />)

    expect(screen.getAllByTestId(/^trending-/)).toHaveLength(5)
    expect(screen.getByTestId("trending-hotRate")).toBeTruthy()
  })

  it("keeps all five slots when only non-healthy explore markets remain", () => {
    jest.mocked(isMarketHealthy).mockReturnValue(false)
    jest
      .mocked(useLenderMarketsContext)
      .mockReturnValue(makeLenderMarketsContext([makeMarketAccount()]))
    jest.mocked(useRecentDeposits).mockReturnValue({
      data: emptyActivity,
      isLoading: false,
      isError: false,
    })

    render(<TrendingMarketsCarousel />)

    expect(screen.getAllByTestId(/^trending-/)).toHaveLength(5)
  })
})
