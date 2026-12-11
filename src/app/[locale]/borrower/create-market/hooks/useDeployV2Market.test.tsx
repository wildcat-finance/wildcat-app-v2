/* eslint-disable import/no-extraneous-dependencies */
import type { PropsWithChildren } from "react"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import {
  DepositAccess,
  DeployMarketStatus,
  getHooksFactoryAddress,
  SupportedChainId,
  TransferAccess,
} from "@wildcatfi/wildcat-sdk"
import { zeroAddress } from "viem"

import { authorizeDeployedKycMarket } from "@/lib/kyc/marketAuthorization"

import {
  type DeployNewV2MarketParams,
  useDeployV2Market,
} from "./useDeployV2Market"

const chainId = SupportedChainId.Sepolia
const borrower = "0x0000000000000000000000000000000000000001"
const market = "0x0000000000000000000000000000000000000010"
const policy = "0x0000000000000000000000000000000000000012"
const mockToken = jest.fn()
const mockMarket = jest.fn()
const mockWrapper = jest.fn()
const mockGetCode = jest.fn()
const mockStore = jest.fn()
let mockInSafe = false
const originalFetch = global.fetch

jest.mock("@wildcatfi/wildcat-sdk", () => {
  const sdk = jest.requireActual("@wildcatfi/wildcat-sdk")
  const factory = (kind: "standard" | "revolving") => ({
    address: sdk.getHooksFactoryAddress(chainId, kind),
    computeMarketAddress: async () => market,
    deployMarketAndHooks: mockMarket,
  })
  return {
    ...sdk,
    deployToken: () => mockToken(),
    getHooksFactoryContractForMarketKind: (
      _: number,
      kind: "standard" | "revolving",
    ) => factory(kind),
    getStandardHooksFactoryContract: () => factory("standard"),
    getRevolvingHooksFactoryContract: () => factory("revolving"),
    WrapperFactory: {
      getWrapperForMarket: async () => zeroAddress,
      createWrapper: () => mockWrapper(),
    },
  }
})
jest.mock("@/lib/kyc/marketAuthorization", () => ({
  ...jest.requireActual("@/lib/kyc/marketAuthorization"),
  checkNewKycMarket: jest.fn(),
  authorizeDeployedKycMarket: jest.fn(),
}))
jest.mock("@/hooks/useEthersSigner", () => ({
  useEthersSigner: () => ({
    chainId,
    getAddress: async () => borrower,
    provider: { getCode: mockGetCode },
  }),
}))
jest.mock("@/hooks/useRoleProviderAdmin", () => ({
  useRoleProviderTransaction: () => ({
    actor: borrower,
    publicClient: {},
    submit: jest.fn(),
  }),
}))
jest.mock("@/hooks/useScreenedSafeAppsSDK", () => ({
  useScreenedSafeAppsSDK: () => ({ connected: mockInSafe }),
}))
jest.mock("@/hooks/useCurrentNetwork", () => ({
  useCurrentNetwork: () => ({ targetChainId: chainId, isTestnet: true }),
}))
jest.mock("@/store/hooks", () => ({
  useAppDispatch: () => jest.fn(),
  useAppStore: () => ({ getState: mockStore }),
}))
jest.mock("@/components/Toasts", () => ({
  toastRequest: (promise: Promise<unknown>) => promise,
}))

const authorize = jest.mocked(authorizeDeployedKycMarket)
function mount() {
  const client = new QueryClient()
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return renderHook(useDeployV2Market, { wrapper })
}

function newMarket(
  kind: "standard" | "revolving",
  deployWrapper: boolean,
  kyc = true,
) {
  return {
    marketKind: kind,
    salt: "salt",
    deployFingerprint: "draft",
    deployWrapper,
    assetData: { name: "Test Asset", symbol: "TEST" },
    maxTotalSupply: 100,
    depositAccess: DepositAccess.RequiresCredential,
    transferAccess: TransferAccess.Open,
    kycPolicies: kyc ? [{ address: policy, name: "Verified" }] : undefined,
    hooksTemplate: {
      chainId,
      isRegisteredBorrower: true,
      signerAddress: borrower,
      previewDeployMarket: () => ({
        status: DeployMarketStatus.Ready,
        marketKind: kind,
        fn: "deployMarketAndHooks",
        args: [],
      }),
    },
  } as unknown as DeployNewV2MarketParams
}

beforeEach(() => {
  jest.clearAllMocks()
  mockInSafe = false
  mockStore.mockReturnValue({ createMarketSigningDrafts: { records: {} } })
  mockGetCode.mockResolvedValue("0x01").mockResolvedValueOnce("0x")
  mockToken.mockResolvedValue({ result: { parseAmount: BigInt } })
  mockMarket.mockResolvedValue({ wait: async () => ({ logs: [] }) })
  mockWrapper.mockResolvedValue({ result: {} })
  global.fetch = jest.fn().mockResolvedValue({ status: 200 })
})
afterEach(() => {
  global.fetch = originalFetch
})

it.each([
  ["standard", false],
  ["revolving", true],
] as const)(
  "automatically requests KYC on a %s market and retries only the unfinished steps",
  async (kind, wrapper) => {
    let reject: (error: Error) => void
    authorize
      .mockImplementationOnce(
        () =>
          new Promise<void>((_, no) => {
            reject = no
          }),
      )
      .mockResolvedValueOnce(undefined)
    const { result } = mount()
    act(() => result.current.deployNewMarket(newMarket(kind, wrapper)))
    await waitFor(() => expect(authorize).toHaveBeenCalledTimes(1))
    expect(authorize).toHaveBeenCalledWith(
      expect.anything(),
      market,
      borrower,
      getHooksFactoryAddress(chainId, kind),
      expect.any(Function),
    )
    expect(result.current.kycStep).toEqual({
      marketAddress: market,
      current: 3,
      total: wrapper ? 4 : 3,
    })
    expect(result.current.isSuccess).toBe(false)
    expect(mockWrapper).not.toHaveBeenCalled()
    act(() => reject(Error("User rejected the request.")))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.kycStep?.marketAddress).toBe(market)
    act(() => result.current.retryKyc())
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.kycAuthorized).toBe(true)
    expect(authorize).toHaveBeenCalledTimes(2)
    expect(mockToken).toHaveBeenCalledTimes(1)
    expect(mockMarket).toHaveBeenCalledTimes(1)
    expect(global.fetch).toHaveBeenCalledTimes(1)
    expect(mockWrapper).toHaveBeenCalledTimes(Number(wrapper))
  },
)

it("keeps ordinary Sepolia deployments at two wallet transactions", async () => {
  const { result } = mount()
  act(() => result.current.deployNewMarket(newMarket("standard", false, false)))
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(result.current.kycAuthorized).toBe(false)
  expect(mockToken).toHaveBeenCalledTimes(1)
  expect(mockMarket).toHaveBeenCalledTimes(1)
  expect(authorize).not.toHaveBeenCalled()
})

it("resumes KYC from the saved Safe deployment against the mined market", async () => {
  mockInSafe = true
  mockGetCode.mockReset().mockResolvedValue("0x01")
  mockStore.mockReturnValue({
    createMarketSigningDrafts: {
      records: {
        [`${chainId}:${borrower}`]: {
          id: "draft",
          salt: "salt",
          deployedMarket: market,
          deploymentIdentity: { predictedMarket: market },
          formValues: {
            policy: "createNewPolicy",
            accessControl: "kycPolicies",
          },
        },
      },
    },
  })
  let confirm: () => void
  authorize.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        confirm = resolve
      }),
  )
  const { result } = mount()
  act(() =>
    result.current.completeDeployedMarket({
      borrowerAddress: borrower,
      draftId: "draft",
      marketAddress: market,
      marketKind: "revolving",
      salt: "salt",
      transferAccess: TransferAccess.Open,
      timeSigned: 1000,
      mlaTemplateId: undefined,
      mlaSignature: "signed",
    }),
  )
  await waitFor(() =>
    expect(result.current.kycStep).toEqual({
      marketAddress: market,
      current: 2,
      total: 2,
    }),
  )
  act(() => confirm())
  await waitFor(() => expect(result.current.kycAuthorized).toBe(true))
  expect(authorize).toHaveBeenCalledTimes(1)
  expect(mockToken).not.toHaveBeenCalled()
  expect(mockMarket).not.toHaveBeenCalled()
})
