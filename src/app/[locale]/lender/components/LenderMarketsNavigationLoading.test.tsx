/* eslint-disable import/no-extraneous-dependencies */
import { render, screen } from "@testing-library/react"
import { SupportedChainId } from "@wildcatfi/wildcat-sdk"

import { AllMarketsSection } from "@/app/[locale]/lender/all-markets/components/AllMarketsSection"
import { useLenderMarketsContext } from "@/app/[locale]/lender/context"
import { MyMarketsSection } from "@/app/[locale]/lender/my-markets/components/MyMarketsSection"
import { useDestinations } from "@/hooks/destinations/useDestinations"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { useAppDispatch, useAppSelector } from "@/store/hooks"
import { initialState as lenderDashboardAmounts } from "@/store/slices/lenderDashboardAmountSlice/lenderDashboardAmountsSlice"
import {
  LenderAllMarketsTab,
  LenderMarketDashboardSections,
  LenderMyMarketsTab,
} from "@/store/slices/lenderDashboardSlice/lenderDashboardSlice"

jest.mock("@/hooks/useVerifiedOnlyMarkets", () => ({
  useVerifiedOnlyMarkets: () => () => false,
}))
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
jest.mock("wagmi", () => ({ useAccount: jest.fn(() => ({})) }))
jest.mock("@/app/[locale]/lender/context", () => ({
  useLenderMarketsContext: jest.fn(),
}))
jest.mock("@/hooks/useCurrentNetwork", () => ({
  useCurrentNetwork: jest.fn(),
}))
jest.mock("@/hooks/useMobileResolution", () => ({
  useMobileResolution: jest.fn(),
}))
jest.mock("@/store/hooks", () => ({
  useAppDispatch: jest.fn(),
  useAppSelector: jest.fn(),
}))
jest.mock("@/components/FilterTextfield", () => ({
  FilterTextField: () => null,
}))
jest.mock("@/components/MarketsFilterSelect", () => ({
  MarketsFilterSelect: () => null,
}))
jest.mock("@/components/Mobile/MobileFilterButton", () => ({
  MobileFilterButton: () => null,
}))
jest.mock("@/components/Mobile/MobileSearchButton", () => ({
  MobileSearchButton: () => null,
}))
jest.mock("@/components/WrongNetworkAlert", () => ({
  WrongNetworkAlert: () => null,
}))
jest.mock("@/components/Destinations", () => ({
  ComposableOnlySwitch: () => null,
}))
jest.mock("@/components/VerifiedOnly", () => ({
  VerifiedOnlySwitch: () => null,
  VerifiedOnlyChip: () => null,
  VerifiedOnlyMarker: () => null,
  VerificationActionButton: () => null,
  isVerificationAction: () => false,
  useOpenVerificationDialog: () => jest.fn(),
}))
jest.mock("@/providers/lenderVerificationContext", () => ({
  useLenderVerificationStatus: jest.fn(() => undefined),
}))
jest.mock("@/hooks/destinations/useDestinations", () => ({
  useDestinations: jest.fn(),
}))
jest.mock("@/app/[locale]/lender/components/LenderMarketsMobileHeader", () => ({
  LenderMarketsMobileHeader: () => null,
}))
jest.mock(
  "@/app/[locale]/lender/all-markets/components/MarketsTables/OtherMarketsTable",
  () => ({
    OtherMarketsTable: ({ isLoading }: { isLoading: boolean }) => (
      <div data-testid="all-markets-table" data-loading={isLoading} />
    ),
  }),
)
jest.mock(
  "@/app/[locale]/lender/my-markets/components/MarketsTables/ActiveMarketsTables",
  () => ({
    ActiveMarketsTables: ({ isLoading }: { isLoading: boolean }) => (
      <div data-testid="my-markets-table" data-loading={isLoading} />
    ),
  }),
)
jest.mock(
  "@/app/[locale]/lender/my-markets/components/MarketsTables/TerminatedMarketsTables",
  () => ({ TerminatedMarketsTables: () => null }),
)

const emptyFilters = {
  search: "",
  assets: [],
  statuses: [],
  withdrawalCycles: [],
  composableOnly: false,
  verifiedOnly: false,
}

const lenderDashboard = {
  marketSection: LenderMarketDashboardSections.ACTIVE,
  allMarketsTab: LenderAllMarketsTab.SELF_ONBOARD,
  myMarketsTab: LenderMyMarketsTab.DEPOSITED,
}

describe("lender market navigation loading", () => {
  beforeEach(() => {
    jest.mocked(useDestinations).mockReturnValue({
      markets: {},
      showDestinations: false,
      isPending: false,
    } as ReturnType<typeof useDestinations>)
    jest.mocked(useAppDispatch).mockReturnValue(jest.fn())
    jest.mocked(useAppSelector).mockImplementation((selector) =>
      selector({
        marketFilters: { lender: emptyFilters },
        lenderDashboard,
        lenderDashboardAmounts,
      } as unknown as Parameters<typeof selector>[0]),
    )
    jest.mocked(useMobileResolution).mockReturnValue(false)
    jest.mocked(useCurrentNetwork).mockReturnValue({
      isWrongNetwork: false,
      chainId: SupportedChainId.Mainnet,
      isTestnet: false,
    } as ReturnType<typeof useCurrentNetwork>)
    jest.mocked(useLenderMarketsContext).mockReturnValue({
      marketAccounts: [],
      isLoadingInitial: false,
      isLoadingUpdate: true,
      onboardingByMarket: {},
      onboardingStatus: "loading",
      borrowers: [],
      policyMarkets: new Set(),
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
  })

  afterEach(() => jest.clearAllMocks())

  it("renders All Markets while live data refreshes in the background", () => {
    render(<AllMarketsSection />)

    expect(
      screen.getByTestId("all-markets-table").getAttribute("data-loading"),
    ).toBe("false")
  })

  it("renders My Markets while live data refreshes in the background", () => {
    render(<MyMarketsSection />)

    expect(
      screen.getByTestId("my-markets-table").getAttribute("data-loading"),
    ).toBe("false")
  })

  it.each([
    [AllMarketsSection, "all-markets-table"],
    [MyMarketsSection, "my-markets-table"],
  ])("waits for integrations when filtering %p", (Section, tableId) => {
    jest.mocked(useAppSelector).mockImplementation((selector) =>
      selector({
        marketFilters: { lender: { ...emptyFilters, composableOnly: true } },
        lenderDashboard,
        lenderDashboardAmounts,
      } as unknown as Parameters<typeof selector>[0]),
    )
    jest.mocked(useDestinations).mockReturnValue({
      markets: {},
      showDestinations: true,
      isPending: true,
    } as ReturnType<typeof useDestinations>)

    const { rerender } = render(<Section />)
    expect(screen.getByTestId(tableId).getAttribute("data-loading")).toBe(
      "true",
    )

    jest.mocked(useDestinations).mockReturnValue({
      markets: {},
      showDestinations: false,
      isPending: false,
    } as ReturnType<typeof useDestinations>)
    rerender(<Section />)
    expect(screen.getByTestId(tableId).getAttribute("data-loading")).toBe(
      "false",
    )
  })

  it.each([
    [AllMarketsSection, "all-markets-table"],
    [MyMarketsSection, "my-markets-table"],
  ])(
    "keeps known markets visible and flags incomplete balances in %p",
    (Section, tableId) => {
      const context = jest
        .mocked(useLenderMarketsContext)
        .getMockImplementation()!()
      jest.mocked(useLenderMarketsContext).mockReturnValue({
        ...context,
        hasUnavailableWrappedPositions: true,
      })
      render(<Section />)
      expect(screen.getByTestId(tableId).getAttribute("data-loading")).toBe(
        "false",
      )
      expect(screen.getByRole("status").textContent).toBe(
        "dashboard.markets.wrapperBalancesUnavailable",
      )
    },
  )

  it("waits for policy grants before showing an empty My Markets table", () => {
    const context = jest
      .mocked(useLenderMarketsContext)
      .getMockImplementation()!()
    jest.mocked(useLenderMarketsContext).mockReturnValue({
      ...context,
      isPolicyMarketsLoading: true,
    })
    const { rerender } = render(<MyMarketsSection />)

    expect(
      screen.getByTestId("my-markets-table").getAttribute("data-loading"),
    ).toBe("true")

    jest.mocked(useLenderMarketsContext).mockReturnValue(context)
    rerender(<MyMarketsSection />)
    expect(
      screen.getByTestId("my-markets-table").getAttribute("data-loading"),
    ).toBe("false")
  })
})
