/* eslint-disable import/no-extraneous-dependencies */
import { PropsWithChildren } from "react"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import { encodeHooksConfig, typechain } from "@wildcatfi/wildcat-sdk"
import { toHex, zeroAddress } from "viem"

import { DeployNewV2MarketParams, useDeployV2Market } from "./useDeployV2Market"

const mockBorrower = toHex(1, { size: 20 })
const market = toHex(2, { size: 20 })
const hooks = toHex(3, { size: 20 })
const policy = toHex(4, { size: 20 })
const mockSafe = {
  connected: true,
  safe: { chainId: 1, safeAddress: mockBorrower },
  resumeSafeTransaction: jest.fn(),
  submitSafeTransaction: jest.fn(),
}
const mockRead = jest.fn()
const mockClient = {
  getBlockNumber: async () => 100n,
  readContract: mockRead,
  multicall: async ({ contracts }: { contracts: unknown[] }) =>
    contracts.map((c) => mockRead(c)),
  waitForTransactionReceipt: jest
    .fn()
    .mockResolvedValue({ blockNumber: 101n, status: "success" }),
}

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
jest.mock("viem", () => {
  const { TextEncoder, TextDecoder } = jest.requireActual("node:util")
  class BrowserEncoder extends TextEncoder {
    encode(value?: string) {
      return new Uint8Array(super.encode(value))
    }
  }
  Object.assign(globalThis, { TextEncoder: BrowserEncoder, TextDecoder })
  return jest.requireActual("viem")
})
jest.mock("wagmi", () => ({
  useAccount: () => ({ address: mockBorrower }),
  usePublicClient: () => mockClient,
}))
jest.mock("@/hooks/useEthersSigner", () => ({
  useEthersSigner: () => ({ chainId: 1 }),
}))
jest.mock("@/hooks/useCurrentNetwork", () => ({
  useCurrentNetwork: () => ({ targetChainId: 1 }),
}))
jest.mock("@/hooks/useSafeTransaction", () => ({
  useSafeTransaction: () => mockSafe,
}))
jest.mock("@/components/Toasts", () => ({
  toastRequest: (promise: Promise<unknown>) => promise,
}))
jest.mock("@/store/hooks", () => ({
  useAppDispatch: () => jest.fn(),
  useAppStore: () => ({
    getState: () => ({
      createMarketSigningDrafts: {
        records: {
          [`1:${mockBorrower}`]: {
            deployedMarket: market,
            salt: "salt",
            formValues: {},
          },
        },
      },
    }),
  }),
}))

// Resume a deployed Safe draft so these tests exercise the real finalization
// and retry paths without deploying a token or creating a market.
function setup(overrides: Record<string, unknown> = {}) {
  const reads: Record<string, unknown> = {
    hooks: encodeHooksConfig({ hooksAddress: hooks }),
    borrower: mockBorrower,
    getPullProviders: [BigInt(policy) * 2n ** 64n],
    getPushProviders: [BigInt(mockBorrower) * 2n ** 64n],
    isRoleProvider: true,
    getMarketsForHooksInstanceCount: 1n,
    getMarketsForHooksInstance: [market],
    getHooksAuthorization: { approvedMarketCount: 1, reclaimedMarketCount: 0 },
    isHooksAuthorized: true,
    borrowerAllowance: 1,
    usedSlots: 1,
    isApprovedHooksFactory: true,
    getRoleProvider: 0n,
    ...overrides,
  }
  mockRead.mockImplementation(({ functionName }) => {
    if (!(functionName in reads)) throw new Error(functionName)
    return reads[functionName]
  })
  const client = new QueryClient()
  const { result } = renderHook(useDeployV2Market, {
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
  const deploy = (hooksAddress?: string) =>
    act(() => {
      result.current.deployNewMarket({
        salt: "salt",
        deployFingerprint: "[]",
        hooksTemplate: { chainId: 1, signerAddress: mockBorrower },
        kycPolicies: [{ name: "Verified", address: policy }],
        hooksAddress,
      } as unknown as DeployNewV2MarketParams)
    })
  return { result, deploy, reads }
}

const originalFetch = global.fetch
beforeEach(() => {
  jest.clearAllMocks()
  global.fetch = jest.fn().mockResolvedValue({ status: 200 })
  mockSafe.submitSafeTransaction.mockResolvedValue("0x1234")
})
afterEach(() => {
  global.fetch = originalFetch
})

it("keeps deployment pending through removal and retries only that step after rejection", async () => {
  let decline!: (error: Error) => void
  mockSafe.submitSafeTransaction.mockReturnValueOnce(
    new Promise((_, reject) => {
      decline = reject
    }),
  )
  const { result, deploy } = setup()
  deploy()
  await waitFor(() =>
    expect(mockSafe.submitSafeTransaction).toHaveBeenCalledTimes(1),
  )
  expect(result.current.isSuccess).toBe(false)
  expect(result.current.isDeploying).toBe(true)
  const data =
    typechain.IOpenTermHooks__factory.createInterface().encodeFunctionData(
      "removeRoleProvider",
      [mockBorrower],
    )
  expect(mockSafe.submitSafeTransaction.mock.calls[0][1]).toEqual([
    { to: hooks, data, value: "0" },
  ])
  decline(new Error("User rejected"))
  await waitFor(() => expect(result.current.isError).toBe(true))
  expect(result.current.isRemovingBorrower).toBe(true)
  expect(result.current.pendingKycMarket).toBe(market)
  act(() => result.current.retryKyc())
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(mockSafe.submitSafeTransaction).toHaveBeenCalledTimes(2)
  expect(global.fetch).toHaveBeenCalledTimes(1)
  expect(result.current.kycPending).toBe(false)
  expect(mockRead).toHaveBeenCalledWith(
    expect.objectContaining({
      functionName: "getRoleProvider",
      blockNumber: 101n,
      args: [mockBorrower],
    }),
  )
})

it("does not report success if a Safe receipt leaves manual access enabled", async () => {
  const { result, deploy, reads } = setup({ getRoleProvider: 1n })
  deploy()
  await waitFor(() => expect(result.current.isError).toBe(true))
  expect(result.current.kycErrorMessage).toBe("borrower.kyc.readError")
  reads.getPushProviders = []
  act(() => result.current.retryKyc())
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(mockSafe.submitSafeTransaction).toHaveBeenCalledTimes(1)
})

it("authorizes KYC before removing the borrower and resumes a pending Safe request", async () => {
  const { result, deploy } = setup({
    getHooksAuthorization: {
      borrower: zeroAddress,
      approvedMarketCount: 0,
      reclaimedMarketCount: 0,
    },
    usedSlots: 0,
  })
  mockSafe.resumeSafeTransaction
    .mockReturnValueOnce(undefined)
    .mockResolvedValueOnce("0x5678")
  deploy()
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(
    mockSafe.resumeSafeTransaction.mock.calls.map(([intent]) => intent[0]),
  ).toEqual(["kycAuthorize", "removeRoleProvider"])
  expect(mockSafe.submitSafeTransaction).toHaveBeenCalledTimes(1)
  expect(mockClient.waitForTransactionReceipt).toHaveBeenLastCalledWith(
    expect.objectContaining({ hash: "0x5678" }),
  )
})

it.each([
  { getMarketsForHooksInstance: [market, toHex(5, { size: 20 })] },
  { getPullProviders: [99n * 2n ** 64n] },
  { isHooksAuthorized: false },
])(
  "avoids automatic removal when the deployed policy has changed (%p)",
  async (overrides) => {
    const { result, deploy } = setup(overrides)
    deploy()
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.isRemovingBorrower).toBe(true)
    expect(mockSafe.submitSafeTransaction).not.toHaveBeenCalled()
  },
)

it("never removes the borrower from reused hooks", async () => {
  const { result, deploy } = setup()
  deploy(hooks)
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(mockRead).not.toHaveBeenCalled()
  expect(mockSafe.submitSafeTransaction).not.toHaveBeenCalled()
})
