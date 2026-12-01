/* eslint-disable import/no-extraneous-dependencies */
import type { PropsWithChildren } from "react"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import {
  prepareAuthorizeKycHooks,
  SupportedChainId,
} from "@wildcatfi/wildcat-sdk"

import { sepoliaKycFactory } from "@/lib/kyc/marketAuthorization"

import { useRoleProviderAdmin } from "./useRoleProviderAdmin"

const borrower = "0x0000000000000000000000000000000000000001"
const hooks = "0x0000000000000000000000000000000000000011"
const hooksFactory = "0x0000000000000000000000000000000000000012"
const mockGetAuthority = jest.fn()
const mockSimulate = jest.fn()
const mockSend = jest.fn()
const mockWait = jest.fn()
jest.mock("wagmi", () => ({ useAccount: () => ({}) }))
jest.mock("@/hooks/useScreenedSafeAppsSDK", () => ({
  useScreenedSafeAppsSDK: () => ({
    connected: true,
    safe: { safeAddress: borrower, chainId: 11155111 },
    sdk: { txs: { send: mockSend } },
  }),
}))
jest.mock("@/hooks/useEthersSigner", () => ({
  useEthersProvider: () => ({
    publicClient: { readContract: mockGetAuthority, call: mockSimulate },
    provider: {},
    targetChainId: 11155111,
  }),
}))
jest.mock("@/utils/transactions", () => ({
  ...jest.requireActual("@/utils/transactions"),
  waitForSubmittedTransaction: (...args: unknown[]) => mockWait(...args),
}))

function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return renderHook(
    () =>
      useRoleProviderAdmin(SupportedChainId.Sepolia, hooks, "kycAuthorization"),
    { wrapper },
  )
}

it("resumes an outstanding Safe authorization against the factory after reopening the market", async () => {
  mockGetAuthority.mockResolvedValue(borrower)
  const safeTxHash = `0x${"11".repeat(32)}`
  mockSend.mockResolvedValue({ safeTxHash })
  mockWait
    .mockRejectedValueOnce(Error("Service unavailable"))
    .mockResolvedValueOnce({})
  const tx = prepareAuthorizeKycHooks(sepoliaKycFactory, hooksFactory, hooks, 1)
  const first = mount()
  await waitFor(() => expect(first.result.current.canWrite).toBe(true))
  await act(async () => {
    await expect(
      first.result.current.transaction.mutateAsync(tx),
    ).rejects.toThrow("Service unavailable")
  })
  first.unmount()
  const second = mount()
  await waitFor(() => expect(second.result.current.canWrite).toBe(true))
  await act(async () => {
    await second.result.current.transaction.mutateAsync(tx)
  })
  expect(mockSimulate).toHaveBeenCalledWith(
    expect.objectContaining({ account: borrower, to: sepoliaKycFactory }),
  )
  expect(mockSend).toHaveBeenCalledTimes(1)
  expect(mockWait.mock.calls.map(([request]) => request.hash)).toEqual([
    safeTxHash,
    safeTxHash,
  ])
  expect(mockGetAuthority).toHaveBeenCalledWith(
    expect.objectContaining({ address: hooks, functionName: "borrower" }),
  )
})
