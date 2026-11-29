/* eslint-disable import/no-extraneous-dependencies */
import { configureStore } from "@reduxjs/toolkit"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import {
  getIndexedLenderAccountSummaryForMarket,
  getLensV2Contract,
  HooksKind,
  Market,
  MarketAccount,
  MarketVersion,
  Token,
} from "@wildcatfi/wildcat-sdk"
import { constants, providers } from "ethers"
import { Provider } from "react-redux"
import { useAccount } from "wagmi"

import { QueryKeys } from "@/config/query-keys"
import { useMarketDestinations } from "@/hooks/destinations/useDestinations"
import { useEthersProvider } from "@/hooks/useEthersSigner"
import { useGetMarket } from "@/hooks/useGetMarket"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { useWagmiHydrated } from "@/hooks/useWagmiHydrated"
import { useWrapperAccountState } from "@/hooks/wrapper/useWrapperAccountState"
import { useWrapperForMarket } from "@/hooks/wrapper/useWrapperForMarket"
import { initTestEnglishTranslations } from "@/locales/testEnglishTranslations"
import hideMarketSections from "@/store/slices/hideMarketSectionsSlice/hideMarketSectionsSlice"
import lenderMarketRouting, {
  LenderMarketSections,
  setSection,
} from "@/store/slices/lenderMarketRoutingSlice/lenderMarketRoutingSlice"
import wrapDebtTokenFlow from "@/store/slices/wrapDebtTokenFlowSlice/wrapDebtTokenFlowSlice"

import { useGetLenderWithdrawals } from "./hooks/useGetLenderWithdrawals"
import LenderMarketDetails from "./page"

let mockDefaultStatus: boolean | undefined = false
let mockDisplayStatus: boolean | undefined = false
let mockShouldWarn = false

beforeAll(initTestEnglishTranslations)

jest.mock("@wildcatfi/wildcat-sdk", () => ({
  ...jest.requireActual("@wildcatfi/wildcat-sdk"),
  getSubgraphClient: jest.fn(() => ({})),
  getIndexedLenderAccountSummaryForMarket: jest.fn(),
  getLensV2Contract: jest.fn(),
}))
jest.mock("@/hooks/useWagmiHydrated", () => ({ useWagmiHydrated: jest.fn() }))
jest.mock("@/hooks/destinations/useDestinations", () => ({
  useMarketDestinations: jest.fn(),
}))
jest.mock("@/components/Destinations/MarketDestinationsSection", () => ({
  MarketDestinationsSection: () => <div>Market integrations</div>,
}))
jest.mock("@/hooks/wrapper/useWrapperAccountState", () => ({
  useWrapperAccountState: jest.fn(),
}))
jest.mock("wagmi", () => ({ useAccount: jest.fn() }))
jest.mock("viem", () => ({
  ...jest.requireActual("viem"),
  getAddress: (value: string) => value,
  isAddress: (value: string) => /^0x[a-fA-F0-9]{40}$/.test(value),
}))
jest.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("chainId=1"),
}))
jest.mock("@/hooks/useEthersSigner", () => ({ useEthersProvider: jest.fn() }))
jest.mock("@/hooks/useGetMarket", () => ({ useGetMarket: jest.fn() }))
jest.mock("@/hooks/useMobileResolution", () => ({
  useMobileResolution: jest.fn(),
}))
jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: () => ({ chainId: 1 }),
}))
jest.mock("@/hooks/useNetworkGate", () => ({
  useNetworkGate: () => ({
    isWrongNetwork: false,
    isSelectionMismatch: false,
    selectedChainId: 1,
  }),
}))
jest.mock("@/hooks/useMarketSummary", () => ({
  useMarketSummary: () => ({}),
}))
jest.mock("@/hooks/useMarketMla", () => ({ useMarketMla: () => ({}) }))
jest.mock("@/hooks/wrapper/useWrapperForMarket", () => ({
  useWrapperForMarket: jest.fn(),
}))
jest.mock("./hooks/useBorrowerPenaltyWarning", () => ({
  useBorrowerPenaltyWarning: () => ({
    state: mockShouldWarn ? "warning" : "clear",
    refresh: jest.fn(),
  }),
}))
jest.mock("@/hooks/useDefaultedMarkets", () => ({
  useDefaultedMarkets: () => ({
    isLoading: mockDefaultStatus === undefined,
    isError: false,
    defaultedMarkets: {},
    isDefaulted: () => mockDefaultStatus,
    isDefaultedForDisplay: () => mockDisplayStatus,
    defaultedAt: () => undefined,
    defaultedMarketsOfBorrower: () => [],
  }),
}))
jest.mock("./hooks/useGetLenderWithdrawals", () => ({
  useGetLenderWithdrawals: jest.fn(),
}))
jest.mock("@/components/Footer", () => ({ Footer: () => null }))
jest.mock("@/components/Header/HeaderButton/ConnectWalletDialog", () => ({
  ConnectWalletDialog: () => null,
}))
jest.mock("@/components/LeadBanner", () => ({
  LeadBanner: ({
    title,
    buttonText,
    buttonOnClick,
  }: {
    title: string
    buttonText?: string
    buttonOnClick?: () => void
  }) => (
    <div>
      {title}
      {buttonText && <button onClick={buttonOnClick}>{buttonText}</button>}
    </div>
  ),
}))
jest.mock("./components/mobile/MobileLenderBanner", () => ({
  MobileLenderBanner: ({
    title,
    buttonText,
    onButtonClick,
  }: {
    title: string
    buttonText?: string
    onButtonClick?: () => void
  }) => (
    <div>
      {title}
      {buttonText && <button onClick={onButtonClick}>{buttonText}</button>}
    </div>
  ),
}))
jest.mock("@/components/MarketHeader", () => ({
  MarketHeader: ({ isLiveMarketReady }: { isLiveMarketReady: boolean }) => (
    <div data-live={isLiveMarketReady}>Market header</div>
  ),
}))
jest.mock("@/components/MarketParameters", () => ({
  MarketParameters: () => <div>Market parameters</div>,
}))
jest.mock("@/components/MarketDetailSkeletons", () => ({
  ...jest.requireActual("@/components/MarketDetailSkeletons"),
  LenderTransactionsSkeleton: () => <div>Loading account details</div>,
  ChartSectionSkeleton: ({ isLender }: { isLender: boolean }) => (
    <div data-lender={isLender}>Loading market charts</div>
  ),
}))
jest.mock("@/components/MarketStandaloneActions", () => ({
  MarketStandaloneActions: () => null,
}))
jest.mock("@/components/MobileConnectWallet", () => ({
  MobileConnectWallet: () => null,
}))
jest.mock("@/components/PaginatedMarketRecordsTable", () => ({
  PaginatedMarketRecordsTable: () => <div>Market history</div>,
}))
jest.mock("@/components/Profile/ProfileSection", () => ({
  ProfileSection: () => null,
}))
jest.mock("./components/MarketActions", () => ({
  MarketActions: ({
    isLiveMarketReady,
    isDefaultStatusUnknown,
  }: {
    isLiveMarketReady: boolean
    isDefaultStatusUnknown: boolean
  }) => (
    <div
      data-live={isLiveMarketReady}
      data-default-unknown={isDefaultStatusUnknown}
    >
      Account actions
    </div>
  ),
}))
jest.mock("./components/mobile/MobileMarketActions", () => ({
  MobileMarketActions: ({
    isLiveMarketReady,
    isDefaultStatusUnknown,
  }: {
    isLiveMarketReady: boolean
    isDefaultStatusUnknown: boolean
  }) => (
    <div
      data-live={isLiveMarketReady}
      data-default-unknown={isDefaultStatusUnknown}
    >
      Account actions
    </div>
  ),
}))
jest.mock("./components/BarCharts", () => ({
  BarCharts: () => <div>Market charts</div>,
}))
jest.mock("./components/BarCharts/CapacityBarChart", () => ({
  CapacityBarChart: () => null,
}))
jest.mock("./components/MarketSummary", () => ({ MarketSummary: () => null }))
jest.mock("./components/WrapDebtToken", () => ({ WrapDebtToken: () => null }))
jest.mock("./components/BorrowerPenaltyWarning", () => ({
  BorrowerPenaltyWarning: () => <span>Penalty warning</span>,
}))
jest.mock("./components/SwitchChainAlert", () => ({
  SwitchChainAlert: () => null,
}))
jest.mock("./components/WithdrawalRequests", () => ({
  WithdrawalRequests: () => null,
}))
jest.mock("./components/mobile/MobileMlaAlert", () => ({
  MobileMlaAlert: () => null,
}))
jest.mock("./components/mobile/MobileMlaModal/MobileMlaModal", () => ({
  MobileMlaModal: () => null,
}))
jest.mock("./components/Modals/DepositModal", () => ({
  DepositModal: () => null,
}))
jest.mock("./components/Modals/WithdrawModal", () => ({
  WithdrawModal: () => null,
}))
jest.mock("./components/Modals/MobileMarketDescriptionModal", () => ({
  MobileMarketDescriptionModal: () => null,
}))
jest.mock("./components/Modals/MobileMarketHistoryModal", () => ({
  MobileMarketHistoryModal: () => null,
}))
jest.mock("./components/Modals/NonMlaAcknowledgementModal", () => ({
  NonMlaAcknowledgementModal: () => null,
}))

type LiveResponse = Awaited<
  ReturnType<
    ReturnType<typeof getLensV2Contract>["getMarketDataWithLenderStatus"]
  >
>

const deferred = <T,>() => {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

const wallet = "0x0000000000000000000000000000000000000001"
const marketAddress = "0x0000000000000000000000000000000000000002"
const provider = {} as NonNullable<
  ReturnType<typeof useEthersProvider>["provider"]
>
const readLive = jest.fn<Promise<LiveResponse>, [string, string]>()
const liveResponse = (authorized: boolean) =>
  ({
    market: {},
    lenderStatus: {
      canRefresh: false,
      isBlockedFromDeposits: false,
      lastApprovalTimestamp: authorized ? Math.floor(Date.now() / 1000) : 0,
      lastProvider: {
        providerAddress: wallet,
        pullProviderIndex: 0,
        pushProviderIndex: 0,
        timeToLive: 86400,
      },
      isKnownLender: false,
      scaledBalance: BigInt(0),
      normalizedBalance: BigInt(0),
      underlyingBalance: BigInt(0),
      underlyingApproval: BigInt(0),
    },
  }) as unknown as LiveResponse

describe("lender market authorization loading", () => {
  let client: QueryClient
  let market: Market
  let live: ReturnType<typeof deferred<LiveResponse>>

  const setWallet = (address: string | undefined) => {
    jest.mocked(useAccount).mockReturnValue({
      address,
      isConnected: !!address,
    } as ReturnType<typeof useAccount>)
  }
  const setMarket = (value: Market, liveReady = true) => {
    market = value
    jest.mocked(useGetMarket).mockReturnValue({
      data: liveReady ? market : undefined,
      indexedMarket: market,
      apiLoading: false,
      isDiscoveringChainId: false,
    } as unknown as ReturnType<typeof useGetMarket>)
  }
  const mountPage = () => {
    const store = configureStore({
      reducer: { lenderMarketRouting, wrapDebtTokenFlow, hideMarketSections },
    })
    const tree = () => (
      <Provider store={store}>
        <QueryClientProvider client={client}>
          <LenderMarketDetails params={{ address: market.address }} />
        </QueryClientProvider>
      </Provider>
    )
    const view = render(tree())
    return {
      store,
      rerender: () => view.rerender(tree()),
      routing: () => store.getState().lenderMarketRouting,
    }
  }
  const expectNoInvitation = () => {
    expect(screen.queryByText("Lend through Wildcat")).toBeNull()
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockDefaultStatus = false
    mockDisplayStatus = false
    mockShouldWarn = false
    jest.mocked(useWagmiHydrated).mockReturnValue(true)
    jest
      .mocked(useWrapperForMarket)
      .mockReturnValue({} as ReturnType<typeof useWrapperForMarket>)
    jest
      .mocked(useWrapperAccountState)
      .mockReturnValue({ isLoading: false } as ReturnType<
        typeof useWrapperAccountState
      >)
    jest.mocked(useGetLenderWithdrawals).mockReturnValue({
      data: { expiredPendingWithdrawals: [] },
      isLoadingInitial: false,
    } as unknown as ReturnType<typeof useGetLenderWithdrawals>)
    jest
      .spyOn(MarketAccount, "getMarketAccount")
      .mockImplementation(
        async (_chain, _provider, accountAddress, address) => {
          const currentMarket = market
          const response = await readLive(accountAddress, address as string)
          const account = MarketAccount.fromMarketDataOnly(
            currentMarket,
            accountAddress,
            false,
          )
          account.updateWith(response.lenderStatus)
          return account
        },
      )
    client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    })
    live = deferred<LiveResponse>()
    readLive.mockReset().mockReturnValue(live.promise)
    jest.mocked(getLensV2Contract).mockReturnValue({
      getMarketDataWithLenderStatus: readLive,
    } as unknown as ReturnType<typeof getLensV2Contract>)
    jest
      .mocked(getIndexedLenderAccountSummaryForMarket)
      .mockImplementation(async (_client, args) =>
        MarketAccount.fromMarketDataOnly(
          args.market as Market,
          args.lender,
          false,
        ),
      )
    // The wallet client has not loaded; public reads must still use the wallet.
    jest.mocked(useEthersProvider).mockReturnValue({
      provider,
      targetChainId: 1,
    })
    jest.mocked(useMobileResolution).mockReturnValue(false)
    jest.mocked(useMarketDestinations).mockReturnValue({
      destinations: [],
      isPending: false,
    } as unknown as ReturnType<typeof useMarketDestinations>)
    setWallet(wallet)
    const token = new Token(1, wallet, "Test USD", "USDC", 6, false, provider)
    setMarket({
      address: marketAddress,
      borrower: wallet,
      chainId: 1,
      version: MarketVersion.V2,
      provider,
      isClosed: false,
      isInFixedTerm: false,
      hooksConfig: {
        kind: HooksKind.OpenTerm,
        depositRequiresAccess: true,
        flags: { useOnDeposit: true, useOnQueueWithdrawal: true },
      },
      underlyingToken: token,
      marketToken: token,
      updateWith: jest.fn(),
    } as unknown as Market)
  })

  afterEach(() => {
    cleanup()
    client.clear()
  })

  it.each([false, true])(
    "keeps account actions visible while default status resolves (mobile: %s)",
    async (isMobile) => {
      jest.mocked(useMobileResolution).mockReturnValue(isMobile)
      mockDefaultStatus = undefined
      readLive.mockResolvedValueOnce(liveResponse(true))
      const { rerender } = mountPage()
      expect(screen.getByText("Market header")).toBeTruthy()
      const actions = await screen.findByText("Account actions")
      expect(actions.getAttribute("data-live")).toBe("true")
      expect(actions.getAttribute("data-default-unknown")).toBe("true")

      mockDefaultStatus = false
      rerender()
      expect(actions.getAttribute("data-default-unknown")).toBe("false")
    },
  )

  it.each([false, true])(
    "waits for live permissions without flashing the invitation (mobile: %s)",
    async (isMobile) => {
      jest.mocked(useMobileResolution).mockReturnValue(isMobile)
      const { routing } = mountPage()
      await waitFor(() =>
        expect(readLive).toHaveBeenCalledWith(wallet, marketAddress),
      )
      expect(getIndexedLenderAccountSummaryForMarket).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ lender: wallet }),
      )
      expect(screen.getByText("Market header")).toBeTruthy()
      expect(screen.queryByText("Account actions")).toBeNull()
      expectNoInvitation()
      expect(routing()).toMatchObject({
        isLoading: false,
        currentSection: LenderMarketSections.TRANSACTIONS,
      })

      await act(async () => live.resolve(liveResponse(true)))
      await waitFor(() =>
        expect(screen.getByText("Account actions")).toBeTruthy(),
      )
      expectNoInvitation()
      expect(routing()).toMatchObject({ isLoading: false, isLender: true })
    },
  )

  it("shows the invitation only after a live denial", async () => {
    const { routing } = mountPage()
    await waitFor(() => expect(readLive).toHaveBeenCalledTimes(1))
    expectNoInvitation()
    await act(async () => live.resolve(liveResponse(false)))
    await waitFor(() =>
      expect(screen.getByText("Lend through Wildcat")).toBeTruthy(),
    )
    expect(routing()).toMatchObject({
      isLoading: false,
      isLender: false,
      currentSection: LenderMarketSections.STATUS,
    })
  })

  it("keeps one desktop placeholder until a wallet without access can see market status", async () => {
    jest
      .mocked(useGetMarket)
      .mockReturnValue({} as unknown as ReturnType<typeof useGetMarket>)
    const { rerender } = mountPage()
    expect(screen.getAllByText("Loading account details")).toHaveLength(1)

    setMarket(market, false)
    rerender()
    expect(screen.getByText("Market header")).toBeTruthy()
    expect(screen.getAllByText("Loading account details")).toHaveLength(1)
    expect(screen.queryByText("Market parameters")).toBeNull()

    await act(async () => live.resolve(liveResponse(false)))
    await screen.findByText("Lend through Wildcat")
    expect(screen.getAllByText("Loading market charts")).toHaveLength(1)
    expect(screen.queryByText("Loading account details")).toBeNull()
    expect(screen.getByText("Market parameters")).toBeTruthy()

    setMarket(market)
    rerender()
    expect(screen.getByText("Market charts")).toBeTruthy()
    expect(screen.queryByText("Loading market charts")).toBeNull()
  })

  it.each([0, 1])(
    "waits for the wrapper quote only when the lender holds shares (shares: %s)",
    async (shares) => {
      const balance = market.underlyingToken.getAmount(shares)
      jest.mocked(useWrapperForMarket).mockReturnValue({
        hasFactory: true,
        hasWrapper: true,
        wrapper: { address: "0x0000000000000000000000000000000000000003" },
      } as unknown as ReturnType<typeof useWrapperForMarket>)
      const wrapperState = {
        balances: { marketBalance: balance, shareBalance: balance },
        allowance: balance,
      }
      jest.mocked(useWrapperAccountState).mockReturnValue({
        data: wrapperState,
        isLoading: false,
        isFetching: true,
      } as unknown as ReturnType<typeof useWrapperAccountState>)
      const response = liveResponse(true)
      response.lenderStatus.normalizedBalance = constants.One
      readLive.mockResolvedValueOnce(response)
      const { rerender, routing } = mountPage()
      await waitFor(() => expect(readLive).toHaveBeenCalledTimes(1))
      if (shares === 0)
        await waitFor(() => expect(routing().isLender).toBe(true))
      expect(screen.queryByText("Account actions") !== null).toBe(shares === 0)
      jest.mocked(useWrapperAccountState).mockReturnValue({
        data: {
          ...wrapperState,
          limits: {
            maxWithdraw: balance,
            maxRedeem: balance,
            maxMint: balance,
            maxDeposit: balance,
          },
        },
        isLoading: false,
      } as unknown as ReturnType<typeof useWrapperAccountState>)
      rerender()
      await screen.findByText("Account actions")
    },
  )

  it("keeps the invitation and penalty warning while an expired status refreshes", async () => {
    mockShouldWarn = true
    mockDefaultStatus = undefined
    mockDisplayStatus = false
    mountPage()
    await waitFor(() => expect(readLive).toHaveBeenCalledTimes(1))
    await act(async () => live.resolve(liveResponse(false)))
    await waitFor(() =>
      expect(screen.getByText("Lend through Wildcat")).toBeTruthy(),
    )
    expect(screen.queryAllByText("Penalty warning").length).toBeGreaterThan(0)
  })

  it("holds the invitation and penalty warning until a status snapshot exists", async () => {
    mockShouldWarn = true
    mockDefaultStatus = undefined
    mockDisplayStatus = undefined
    const { rerender } = mountPage()
    await waitFor(() => expect(readLive).toHaveBeenCalledTimes(1))
    await act(async () => live.resolve(liveResponse(false)))
    await waitFor(() => expect(screen.getByText("Market header")).toBeTruthy())
    expectNoInvitation()
    expect(screen.queryAllByText("Penalty warning")).toHaveLength(0)

    mockDefaultStatus = false
    mockDisplayStatus = false
    rerender()
    await waitFor(() =>
      expect(screen.getByText("Lend through Wildcat")).toBeTruthy(),
    )
    expect(screen.queryAllByText("Penalty warning").length).toBeGreaterThan(0)
  })

  it("does not interpret a disabled account query as a denial", () => {
    jest.mocked(useEthersProvider).mockReturnValue({ targetChainId: 1 })
    const { routing } = mountPage()
    expectNoInvitation()
    expect(routing().isLoading).toBe(false)
    expect(getIndexedLenderAccountSummaryForMarket).not.toHaveBeenCalled()
    expect(readLive).not.toHaveBeenCalled()
  })

  it.each(["indexed", "live"])(
    "does not interpret a failed %s read as a denial",
    async (phase) => {
      if (phase === "indexed") {
        jest
          .mocked(getIndexedLenderAccountSummaryForMarket)
          .mockRejectedValue(new Error("Offline"))
      }
      const { routing } = mountPage()
      if (phase === "live") {
        await waitFor(() => expect(readLive).toHaveBeenCalledTimes(1))
        await act(async () => live.reject(new Error("Offline")))
      }
      await waitFor(() => {
        expect(
          client
            .getQueryCache()
            .getAll()
            .some((q) => q.state.status === "error"),
        ).toBe(true)
      })
      expectNoInvitation()
      expect(routing().isLoading).toBe(false)
    },
  )

  it("keeps resolved permissions and the selected section during refresh and a refresh error", async () => {
    readLive.mockResolvedValueOnce(liveResponse(true))
    const { store, routing, rerender } = mountPage()
    await waitFor(() => expect(routing().isLender).toBe(true))
    act(() => store.dispatch(setSection(LenderMarketSections.MARKET_HISTORY)))
    rerender()

    await act(async () => {
      await client.refetchQueries({
        queryKey: QueryKeys.Lender.GET_MARKET_ACCOUNT(
          1,
          marketAddress,
          wallet,
          "initial",
        ),
      })
    })
    let refreshing: Promise<void>
    act(() => {
      refreshing = client.refetchQueries({
        queryKey: QueryKeys.Lender.GET_MARKET_ACCOUNT(
          1,
          marketAddress,
          wallet,
          "update",
        ),
      })
    })
    await waitFor(() => expect(readLive).toHaveBeenCalledTimes(2))
    expectNoInvitation()
    expect(routing()).toMatchObject({
      isLoading: false,
      isLender: true,
      currentSection: LenderMarketSections.MARKET_HISTORY,
    })
    await act(async () => {
      live.reject(new Error("Offline"))
      await refreshing
    })
    expectNoInvitation()
    expect(routing()).toMatchObject({
      isLoading: false,
      isLender: true,
      currentSection: LenderMarketSections.MARKET_HISTORY,
    })
  })

  it("applies a confirmed permission change after a background read", async () => {
    readLive.mockResolvedValueOnce(liveResponse(true))
    const { routing } = mountPage()
    await waitFor(() => expect(routing().isLender).toBe(true))
    readLive.mockResolvedValueOnce(liveResponse(false))
    await act(async () => {
      await client.refetchQueries({
        queryKey: QueryKeys.Lender.GET_MARKET_ACCOUNT(
          1,
          marketAddress,
          wallet,
          "update",
        ),
      })
    })
    await waitFor(() =>
      expect(screen.getByText("Lend through Wildcat")).toBeTruthy(),
    )
    expect(routing()).toMatchObject({ isLoading: false, isLender: false })
  })

  it.each(["wallet", "market", "chain"])(
    "does not reuse another %s's live permissions",
    async (identity) => {
      readLive.mockResolvedValueOnce(liveResponse(true))
      const { routing, rerender } = mountPage()
      await waitFor(() => expect(routing().isLender).toBe(true))
      if (identity === "wallet")
        setWallet("0x0000000000000000000000000000000000000003")
      if (identity === "market")
        setMarket({
          ...market,
          address: "0x0000000000000000000000000000000000000004",
        } as Market)
      if (identity === "chain")
        setMarket({ ...market, chainId: 11155111 } as Market)
      rerender()
      await waitFor(() => expect(readLive).toHaveBeenCalledTimes(2))
      expectNoInvitation()
      expect(screen.queryByText("Account actions")).toBeNull()
      expect(routing().isLoading).toBe(false)
      await act(async () => live.resolve(liveResponse(false)))
      await waitFor(() =>
        expect(screen.getByText("Lend through Wildcat")).toBeTruthy(),
      )
      expect(routing()).toMatchObject({ isLoading: false, isLender: false })
    },
  )
  it.each([false, true])(
    "shows indexed identity before either account read completes (mobile: %s)",
    async (isMobile) => {
      jest.mocked(useMobileResolution).mockReturnValue(isMobile)
      jest
        .mocked(getIndexedLenderAccountSummaryForMarket)
        .mockReturnValue(new Promise(() => {}))
      setMarket(market, false)
      const { rerender } = mountPage()
      expect(screen.getByText("Market header").getAttribute("data-live")).toBe(
        "false",
      )
      await waitFor(() => expect(readLive).toHaveBeenCalledTimes(1))
      expectNoInvitation()
      await act(async () => live.resolve(liveResponse(true)))
      await waitFor(() =>
        expect(screen.getByText("Account actions")).toBeTruthy(),
      )
      expect(
        screen.getByText("Account actions").getAttribute("data-live"),
      ).toBe("false")
      setMarket(market)
      rerender()
      expect(
        screen.getByText("Account actions").getAttribute("data-live"),
      ).toBe("true")
    },
  )

  it("resolves access even if indexed account history fails", async () => {
    jest
      .mocked(getIndexedLenderAccountSummaryForMarket)
      .mockRejectedValue(new Error("Indexer unavailable"))
    mountPage()
    await waitFor(() => expect(readLive).toHaveBeenCalledTimes(1))
    await act(async () => live.resolve(liveResponse(true)))
    await waitFor(() =>
      expect(screen.getByText("Account actions")).toBeTruthy(),
    )
    expectNoInvitation()
  })

  it.each([false, true])(
    "retries a failed live account read (mobile: %s)",
    async (isMobile) => {
      jest.mocked(useMobileResolution).mockReturnValue(isMobile)
      readLive.mockRejectedValueOnce(new Error("RPC unavailable"))
      const { routing } = mountPage()
      await waitFor(() =>
        expect(screen.getByText("Unable to verify lender access")).toBeTruthy(),
      )
      expect(routing().isLoading).toBe(false)
      expectNoInvitation()
      readLive.mockResolvedValueOnce(liveResponse(true))
      fireEvent.click(screen.getByRole("button", { name: "Retry" }))
      await waitFor(() =>
        expect(screen.getByText("Account actions")).toBeTruthy(),
      )
      expect(screen.queryByText("Unable to verify lender access")).toBeNull()
    },
  )

  it.each(["hydrating", "connecting", "reconnecting"])(
    "suppresses banners while %s",
    async (phase) => {
      setWallet(undefined)
      if (phase === "hydrating")
        jest.mocked(useWagmiHydrated).mockReturnValue(false)
      else
        jest.mocked(useAccount).mockReturnValue({
          isConnected: false,
          isConnecting: phase === "connecting",
          isReconnecting: phase === "reconnecting",
        } as ReturnType<typeof useAccount>)
      const { rerender } = mountPage()
      expect(screen.getByText("Market header")).toBeTruthy()
      expect(screen.queryByText("Connect Your Wallet")).toBeNull()
      expectNoInvitation()
      jest.mocked(useWagmiHydrated).mockReturnValue(true)
      setWallet(undefined)
      rerender()
      expect(screen.getByText("Connect Your Wallet")).toBeTruthy()
    },
  )

  it("preserves a section selected before access resolves", async () => {
    const { store, routing } = mountPage()
    act(() => store.dispatch(setSection(LenderMarketSections.MARKET_HISTORY)))
    expect(screen.getByText("Market history")).toBeTruthy()
    await act(async () => live.resolve(liveResponse(false)))
    await waitFor(() =>
      expect(screen.getByText("Lend through Wildcat")).toBeTruthy(),
    )
    expect(routing().currentSection).toBe(LenderMarketSections.MARKET_HISTORY)
  })

  it("keeps the integrations section while destinations are loading", async () => {
    const destinations = [{}] as ReturnType<
      typeof useMarketDestinations
    >["destinations"]
    jest.mocked(useMarketDestinations).mockReturnValue({
      destinations,
      isPending: false,
    } as ReturnType<typeof useMarketDestinations>)
    readLive.mockResolvedValueOnce(liveResponse(true))
    const { store, routing, rerender } = mountPage()
    await waitFor(() => expect(routing().isLender).toBe(true))
    act(() => store.dispatch(setSection(LenderMarketSections.DESTINATIONS)))

    jest.mocked(useMarketDestinations).mockReturnValue({
      destinations: [],
      isPending: true,
    } as unknown as ReturnType<typeof useMarketDestinations>)
    rerender()
    expect(routing().currentSection).toBe(LenderMarketSections.DESTINATIONS)
  })

  it("waits for live access before choosing an empty integrations fallback", async () => {
    const { store, routing, rerender } = mountPage()
    act(() => store.dispatch(setSection(LenderMarketSections.DESTINATIONS)))
    rerender()
    expect(routing().currentSection).toBe(LenderMarketSections.DESTINATIONS)

    await act(async () => live.resolve(liveResponse(true)))
    await waitFor(() =>
      expect(routing().currentSection).toBe(LenderMarketSections.TRANSACTIONS),
    )
    expect(screen.getByText("Account actions")).toBeTruthy()
  })

  it("returns a lender with a position to transactions when integrations disappear", async () => {
    const destinations = [{}] as ReturnType<
      typeof useMarketDestinations
    >["destinations"]
    jest.mocked(useMarketDestinations).mockReturnValue({
      destinations,
      isPending: false,
    } as ReturnType<typeof useMarketDestinations>)
    const response = liveResponse(false)
    response.lenderStatus.normalizedBalance = constants.One
    readLive.mockResolvedValueOnce(response)
    const { store, routing, rerender } = mountPage()
    await waitFor(() => expect(routing().isLender).toBe(true))
    act(() => store.dispatch(setSection(LenderMarketSections.DESTINATIONS)))

    jest.mocked(useMarketDestinations).mockReturnValue({
      destinations: [],
      isPending: false,
    } as unknown as ReturnType<typeof useMarketDestinations>)
    rerender()
    expect(routing().currentSection).toBe(LenderMarketSections.TRANSACTIONS)
    expect(screen.getByText("Account actions")).toBeTruthy()
  })

  describe.each(["switching wallets", "disconnecting"])("%s", (change) => {
    it.each([
      [LenderMarketSections.TRANSACTIONS, LenderMarketSections.STATUS],
      [LenderMarketSections.REQUESTS, LenderMarketSections.STATUS],
      [LenderMarketSections.WRAP_DEBT_TOKEN, LenderMarketSections.STATUS],
      [
        LenderMarketSections.MARKET_HISTORY,
        LenderMarketSections.MARKET_HISTORY,
      ],
    ])("moves the selected %s section to %s", async (section, expected) => {
      readLive.mockResolvedValueOnce(liveResponse(true))
      const { store, routing, rerender } = mountPage()
      await waitFor(() => expect(routing().isLender).toBe(true))
      act(() => store.dispatch(setSection(section)))

      readLive.mockResolvedValueOnce(liveResponse(false))
      setWallet(
        change === "disconnecting"
          ? undefined
          : "0x0000000000000000000000000000000000000003",
      )
      rerender()
      await waitFor(() =>
        expect(
          screen.getByText(
            change === "disconnecting"
              ? "Connect Your Wallet"
              : "Lend through Wildcat",
          ),
        ).toBeTruthy(),
      )
      expect(routing()).toMatchObject({
        isLender: false,
        currentSection: expected,
        hasSelectedSection: section === expected,
      })
      expect(screen.queryByText("Account actions")).toBeNull()
    })
  })

  it("shows blocked access separately from an invitation", async () => {
    const response = liveResponse(false)
    response.lenderStatus.isBlockedFromDeposits = true
    readLive.mockResolvedValueOnce(response)
    mountPage()
    await waitFor(() =>
      expect(screen.getByText("Lender access blocked")).toBeTruthy(),
    )
    expectNoInvitation()
  })

  it.each(["raw", "wrapped", "withdrawal"])(
    "keeps an existing %s position out of the acquisition banner",
    async (kind) => {
      const response = liveResponse(false)
      if (kind === "raw")
        response.lenderStatus.normalizedBalance = constants.One
      if (kind === "wrapped")
        jest.mocked(useWrapperAccountState).mockReturnValue({
          data: {
            balances: {
              marketBalance: market.underlyingToken.getAmount(0),
              shareBalance: market.underlyingToken.getAmount(1),
            },
            limits: undefined,
            allowance: undefined,
          },
        } as ReturnType<typeof useWrapperAccountState>)
      if (kind === "withdrawal")
        jest.mocked(useGetLenderWithdrawals).mockReturnValue({
          data: {
            activeWithdrawal: { requests: [] },
            expiredPendingWithdrawals: [],
          },
          isLoadingInitial: false,
        } as unknown as ReturnType<typeof useGetLenderWithdrawals>)
      readLive.mockResolvedValueOnce(response)
      const { routing } = mountPage()
      await waitFor(() => expect(routing().isLender).toBe(true))
      expectNoInvitation()
      await waitFor(() =>
        expect(screen.getByText("Account actions")).toBeTruthy(),
      )
    },
  )

  it("does not show an invitation until withdrawal activity is known", async () => {
    jest.mocked(useGetLenderWithdrawals).mockReturnValue({
      data: { expiredPendingWithdrawals: [] },
      isLoadingInitial: true,
    } as unknown as ReturnType<typeof useGetLenderWithdrawals>)
    readLive.mockResolvedValueOnce(liveResponse(false))
    const { rerender } = mountPage()
    await waitFor(() => expect(readLive).toHaveBeenCalledTimes(1))
    expectNoInvitation()
    jest.mocked(useGetLenderWithdrawals).mockReturnValue({
      data: { expiredPendingWithdrawals: [] },
      isLoadingInitial: false,
    } as unknown as ReturnType<typeof useGetLenderWithdrawals>)
    rerender()
    await waitFor(() =>
      expect(screen.getByText("Lend through Wildcat")).toBeTruthy(),
    )
  })
  it.each([false, true])(
    "keeps indexed permissions out of transaction controls after an RPC failure (mobile: %s)",
    async (isMobile) => {
      jest.mocked(useMobileResolution).mockReturnValue(isMobile)
      jest.mocked(useGetLenderWithdrawals).mockReturnValue({
        data: {
          activeWithdrawal: { requests: [] },
          expiredPendingWithdrawals: [],
        },
        isLoadingInitial: false,
      } as unknown as ReturnType<typeof useGetLenderWithdrawals>)
      readLive.mockRejectedValueOnce(new Error("RPC unavailable"))
      mountPage()
      await waitFor(() =>
        expect(screen.getByText("Unable to verify lender access")).toBeTruthy(),
      )
      expectNoInvitation()
      expect(screen.queryByText("Account actions")).toBeNull()
    },
  )
})
