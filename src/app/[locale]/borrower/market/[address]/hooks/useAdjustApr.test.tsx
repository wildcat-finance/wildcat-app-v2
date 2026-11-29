/* eslint-disable import/no-extraneous-dependencies */
import { PropsWithChildren } from "react"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook } from "@testing-library/react"
import type { MarketAccount } from "@wildcatfi/wildcat-sdk"

import { useAdjustAPR } from "./useAdjustApr"

const waitForSubmittedTransactionMock = jest.fn()

jest.mock("@/hooks/useScreenedSafeAppsSDK", () => ({
  useScreenedSafeAppsSDK: () => ({ connected: false, sdk: {} }),
}))

jest.mock("@/hooks/useEthersSigner", () => ({
  useEthersProvider: () => ({
    signer: { provider: {} },
    address: "0x1111111111111111111111111111111111111111",
    targetChainId: 11155111,
  }),
}))

jest.mock("../../../../../../utils/transactions", () => ({
  waitForSubmittedTransaction: (...args: unknown[]) =>
    waitForSubmittedTransactionMock(...args),
}))

const HASH = `0x${"1".padStart(64, "0")}`
const TRANSACTION_HASH = `0x${"2".padStart(64, "0")}`

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
      queries: { retry: false },
    },
  })

  return ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}

describe("useAdjustAPR", () => {
  const update = jest.fn()
  const proposeAnnualInterestBips = jest.fn()
  const setAnnualInterestBips = jest.fn()
  const marketAccount = {
    chainId: 11155111,
    market: {
      update,
      chainId: 11155111,
      address: "0x2222222222222222222222222222222222222222",
      periodicHooksConfig: {
        hooksAddress: "0x3333333333333333333333333333333333333333",
      },
    },
    proposeAnnualInterestBips,
    setAnnualInterestBips,
  } as unknown as MarketAccount

  beforeEach(() => {
    jest.clearAllMocks()
    update.mockReset()
    update.mockResolvedValue(undefined)
    marketAccount.market.isClosed = false
    marketAccount.market.repaymentDate = 0
    Object.defineProperty(marketAccount.market, "hasReachedRepaymentDate", {
      configurable: true,
      get: () => marketAccount.market.repaymentDate !== 0,
    })
    Object.defineProperty(marketAccount.market, "hasFrozenHookParameters", {
      configurable: true,
      get: () => marketAccount.market.hasReachedRepaymentDate,
    })
    proposeAnnualInterestBips.mockResolvedValue(HASH)
    setAnnualInterestBips.mockResolvedValue(HASH)
    waitForSubmittedTransactionMock.mockResolvedValue({
      hash: TRANSACTION_HASH,
      receipt: {},
    })
  })

  it("routes periodic APR reductions through the SDK proposal helper", async () => {
    const setTxHash = jest.fn()
    const { result } = renderHook(
      () => useAdjustAPR(marketAccount, setTxHash),
      { wrapper: createWrapper() },
    )

    await act(async () => {
      await result.current.mutateAsync({ apr: 2, mode: "propose" })
    })

    expect(proposeAnnualInterestBips).toHaveBeenCalledWith(200)
    expect(update.mock.invocationCallOrder[0]).toBeLessThan(
      proposeAnnualInterestBips.mock.invocationCallOrder[0],
    )
    expect(setAnnualInterestBips).not.toHaveBeenCalled()
    expect(setTxHash).toHaveBeenNthCalledWith(1, HASH)
    expect(setTxHash).toHaveBeenNthCalledWith(2, TRANSACTION_HASH)
  })

  it("keeps ordinary APR changes on the existing SDK setter", async () => {
    const setTxHash = jest.fn()
    const { result } = renderHook(
      () => useAdjustAPR(marketAccount, setTxHash),
      { wrapper: createWrapper() },
    )

    await act(async () => {
      await result.current.mutateAsync({ apr: 11, mode: "set" })
    })

    expect(setAnnualInterestBips).toHaveBeenCalledWith(1_100)
    expect(proposeAnnualInterestBips).not.toHaveBeenCalled()
  })

  it.each(["set", "propose"] as const)(
    "blocks %s if repayment starts after the dialog preview",
    async (mode) => {
      update.mockImplementationOnce(async () => {
        marketAccount.market.repaymentDate = 1
      })
      const { result } = renderHook(
        () => useAdjustAPR(marketAccount, jest.fn()),
        { wrapper: createWrapper() },
      )
      await act(async () => {
        await expect(
          result.current.mutateAsync({ apr: 2, mode }),
        ).rejects.toThrow("after the repayment date")
      })
      expect(setAnnualInterestBips).not.toHaveBeenCalled()
      expect(proposeAnnualInterestBips).not.toHaveBeenCalled()
    },
  )

  it("does not submit when the state refresh fails", async () => {
    update.mockRejectedValueOnce(new Error("RPC unavailable"))
    const { result } = renderHook(
      () => useAdjustAPR(marketAccount, jest.fn()),
      { wrapper: createWrapper() },
    )
    await act(async () => {
      await expect(result.current.mutateAsync(11)).rejects.toThrow(
        "RPC unavailable",
      )
    })
    expect(setAnnualInterestBips).not.toHaveBeenCalled()
  })
})
