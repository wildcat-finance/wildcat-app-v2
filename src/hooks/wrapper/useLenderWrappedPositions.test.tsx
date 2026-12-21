/* eslint-disable import/no-extraneous-dependencies */
import { PropsWithChildren } from "react"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import {
  MarketAccount,
  SupportedChainId,
  Token,
  TokenAmount,
} from "@wildcatfi/wildcat-sdk"
import { providers } from "ethers"

import { QueryKeys } from "@/config/query-keys"
import { getLenderLoan, hasLenderPosition } from "@/utils/lenderPositions"

import { useLenderWrappedPositions } from "./useLenderWrappedPositions"

const chainId = SupportedChainId.Mainnet
const lender = "0x0000000000000000000000000000000000000001"
const factory = "0x0000000000000000000000000000000000000002"
const provider = new providers.StaticJsonRpcProvider(undefined, chainId)
const token = new Token(chainId, lender, "Market", "MKT", 6, false, provider)
const mockPage = jest.fn()
const mockWrapper = jest.fn()

jest.mock("viem", () => ({
  getAddress: (value: string) => value,
  isAddress: (value: string) => /^0x[a-fA-F0-9]{40}$/.test(value),
}))
jest.mock("@/hooks/useEthersSigner", () => ({
  useEthersProvider: () => ({ provider }),
}))
jest.mock("@wildcatfi/wildcat-sdk", () => ({
  ...jest.requireActual("@wildcatfi/wildcat-sdk"),
  getDeploymentAddress: () => factory,
  hasDeploymentAddress: () => true,
  getSubgraphClient: jest.fn(),
  getWrappedMarketsPage: () => mockPage(),
  TokenWrapper: {
    fromSubgraphData: (...args: unknown[]) => mockWrapper(...args),
  },
}))

const wrapper = (address: string, amount: number) => ({
  address,
  marketToken: token,
  shareToken: {
    getAmount: (raw: number) => token.getAmount(raw),
    contract: { balanceOf: jest.fn().mockResolvedValue(amount) },
  },
  convertToAssets: async (shares: TokenAmount) => shares,
})

const a = wrapper("0x0000000000000000000000000000000000000003", 10_000_000)
const b = wrapper("0x0000000000000000000000000000000000000004", 20_000_000)
const first = "0x0000000000000000000000000000000000000005"
const second = "0x0000000000000000000000000000000000000006"
let client: QueryClient
const mount = () =>
  renderHook(() => useLenderWrappedPositions(chainId, lender), {
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
const refresh = () =>
  act(() =>
    client.invalidateQueries({
      queryKey: QueryKeys.Wrapper.GET_LENDER_POSITIONS(chainId),
    }),
  )

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  a.shareToken.contract.balanceOf.mockReset().mockResolvedValue(10_000_000)
  b.shareToken.contract.balanceOf.mockReset().mockResolvedValue(20_000_000)
  mockPage.mockResolvedValue({
    items: [
      {
        id: first,
        tokenWrapper: { address: a.address, factory: { address: factory } },
      },
      {
        id: second,
        tokenWrapper: { address: b.address, factory: { address: factory } },
      },
    ],
    pageInfo: {},
  })
  mockWrapper.mockImplementation((_chain, _provider, entry) =>
    entry.address === a.address ? a : b,
  )
})
afterEach(() => {
  cleanup()
  client.clear()
})

it("retries a failed first balance read without repeating successful reads", async () => {
  a.shareToken.contract.balanceOf.mockRejectedValueOnce(
    new Error("RPC unavailable"),
  )
  const { result } = mount()
  await waitFor(() =>
    expect(result.current.positions?.[first]?.format()).toBe("10"),
  )
  expect(a.shareToken.contract.balanceOf).toHaveBeenCalledTimes(2)
  expect(b.shareToken.contract.balanceOf).toHaveBeenCalledTimes(1)
  expect(result.current.hasUnavailablePositions).toBe(false)
})

it("keeps an unread market unknown, then picks it up on the next refresh", async () => {
  a.shareToken.contract.balanceOf.mockRejectedValue(
    new Error("RPC unavailable"),
  )
  const { result } = mount()
  await waitFor(() => expect(result.current.hasUnavailablePositions).toBe(true))
  expect(result.current.positions?.[first]).toBeNull()
  expect(result.current.positions?.[second]?.format()).toBe("20")
  a.shareToken.contract.balanceOf.mockResolvedValue(10_000_000)
  await refresh()
  await waitFor(() =>
    expect(result.current.positions?.[first]?.format()).toBe("10"),
  )
  expect(result.current.hasUnavailablePositions).toBe(false)
})

it("keeps last-known balances for market visibility when fresh reads fail", async () => {
  a.shareToken.contract.balanceOf.mockResolvedValue(0)
  const { result } = mount()
  await waitFor(() =>
    expect(result.current.positions?.[second]?.format()).toBe("20"),
  )
  client.removeQueries({ type: "inactive" })
  a.shareToken.contract.balanceOf.mockRejectedValue(
    new Error("RPC unavailable"),
  )
  b.shareToken.contract.balanceOf.mockRejectedValue(
    new Error("RPC unavailable"),
  )
  await refresh()
  await waitFor(() => expect(result.current.hasUnavailablePositions).toBe(true))
  expect(a.shareToken.contract.balanceOf).toHaveBeenCalledTimes(3)
  const { positions, lastKnownPositions } = result.current
  expect(positions?.[first]).toBeNull()
  expect(positions?.[second]).toBeNull()
  expect(lastKnownPositions?.[first]?.format()).toBe("0")
  expect(lastKnownPositions?.[second]?.format()).toBe("20")
})

it("does not count unwrapped shares twice when the balance refresh fails", async () => {
  const { result } = mount()
  await waitFor(() =>
    expect(result.current.positions?.[first]?.format()).toBe("10"),
  )
  const afterUnwrap = {
    market: { address: first },
    marketBalance: token.parseAmount("10"),
  } as MarketAccount
  a.shareToken.contract.balanceOf.mockRejectedValue(
    new Error("RPC unavailable"),
  )
  await refresh()
  await waitFor(() => expect(result.current.hasUnavailablePositions).toBe(true))
  expect(getLenderLoan(afterUnwrap, result.current.positions)).toBeUndefined()
  expect(result.current.positions?.[second]?.format()).toBe("20")

  a.shareToken.contract.balanceOf.mockResolvedValue(0)
  await refresh()
  await waitFor(() =>
    expect(result.current.hasUnavailablePositions).toBe(false),
  )
  expect(getLenderLoan(afterUnwrap, result.current.positions)?.format()).toBe(
    "10",
  )
})

it("keeps a wrapper-only market visible without a loan on catalogue refresh failure", async () => {
  const { result } = mount()
  await waitFor(() =>
    expect(result.current.positions?.[first]?.format()).toBe("10"),
  )
  const wrapperOnly = {
    market: { address: first },
    marketBalance: token.getAmount(0),
    hasEverInteracted: false,
  } as MarketAccount
  mockPage.mockRejectedValue(new Error("Subgraph unavailable"))
  await refresh()
  await waitFor(() => expect(result.current.hasUnavailablePositions).toBe(true))
  expect(
    hasLenderPosition(wrapperOnly, result.current.lastKnownPositions),
  ).toBe(true)
  expect(getLenderLoan(wrapperOnly, result.current.positions)).toBeUndefined()
})

it("keeps positions unknown when the wrapper catalogue cannot be loaded", async () => {
  mockPage.mockRejectedValue(new Error("Subgraph unavailable"))
  const { result } = mount()
  await waitFor(() => expect(result.current.hasUnavailablePositions).toBe(true))
  expect(result.current.positions).toBeUndefined()
  expect(result.current.isLoading).toBe(false)
})
