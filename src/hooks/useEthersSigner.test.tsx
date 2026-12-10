/* eslint-disable import/no-extraneous-dependencies */
import { useSafeAppsSDK } from "@safe-global/safe-apps-react-sdk"
import { renderHook } from "@testing-library/react"
import { useAccount, usePublicClient, useWalletClient } from "wagmi"

import { useAppSelector } from "@/store/hooks"

import { useEthersProvider, useEthersSigner } from "./useEthersSigner"

jest.mock("wagmi", () => ({
  useAccount: jest.fn(),
  useWalletClient: jest.fn(),
  usePublicClient: jest.fn(),
}))

jest.mock("@/store/hooks", () => ({
  useAppSelector: jest.fn(),
}))

jest.mock("@safe-global/safe-apps-react-sdk", () => ({
  useSafeAppsSDK: jest.fn(),
}))

jest.mock("@/utils/sanctionsAccess", () => ({
  guardWalletTransport: (transport: unknown) => transport,
}))

const makeClient = (chainId: number, withAccount: boolean) => ({
  chain: { id: chainId, name: chainId === 1 ? "Ethereum" : "Plasma" },
  transport: { request: jest.fn() },
  account: withAccount
    ? { address: "0x1111111111111111111111111111111111111111" }
    : undefined,
})

describe("useEthersSigner and useEthersProvider", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(useAppSelector).mockImplementation((selector) =>
      selector({
        selectedNetwork: { chainId: 9745 },
      } as never),
    )
    jest.mocked(useSafeAppsSDK).mockReturnValue({
      connected: false,
      safe: undefined,
      sdk: undefined,
    } as unknown as ReturnType<typeof useSafeAppsSDK>)
  })

  it("returns undefined signer when wallet is connected on a different chain than selectedNetwork", () => {
    jest.mocked(useAccount).mockReturnValue({
      isConnected: true,
      chainId: 1,
    } as ReturnType<typeof useAccount>)
    jest.mocked(useWalletClient).mockReturnValue({
      data: makeClient(1, true),
    } as unknown as ReturnType<typeof useWalletClient>)

    const { result } = renderHook(() => useEthersSigner())
    expect(useWalletClient).toHaveBeenCalledWith({ chainId: 9745 })
    expect(result.current).toBeUndefined()
  })

  it("returns a signer bound to selectedNetwork when wallet chain matches", () => {
    jest.mocked(useAccount).mockReturnValue({
      isConnected: true,
      chainId: 9745,
    } as ReturnType<typeof useAccount>)
    jest.mocked(useWalletClient).mockReturnValue({
      data: makeClient(9745, true),
    } as unknown as ReturnType<typeof useWalletClient>)

    const { result } = renderHook(() => useEthersSigner())
    expect(result.current).toBeDefined()
    expect(result.current?.chainId).toBe(9745)
  })

  it("returns undefined signer when Safe is connected on a mismatched chain", () => {
    jest.mocked(useAccount).mockReturnValue({
      isConnected: true,
      chainId: 9745,
    } as ReturnType<typeof useAccount>)
    jest.mocked(useSafeAppsSDK).mockReturnValue({
      connected: true,
      safe: { chainId: 1 },
      sdk: undefined,
    } as unknown as ReturnType<typeof useSafeAppsSDK>)
    jest.mocked(useWalletClient).mockReturnValue({
      data: makeClient(9745, true),
    } as unknown as ReturnType<typeof useWalletClient>)

    const { result } = renderHook(() => useEthersSigner())
    expect(result.current).toBeUndefined()
  })

  it("reports isWrongNetwork=true and strips signer while preserving read-only provider on mismatch", () => {
    jest.mocked(useAccount).mockReturnValue({
      isConnected: true,
      chainId: 1,
    } as ReturnType<typeof useAccount>)
    jest.mocked(useWalletClient).mockReturnValue({
      data: makeClient(1, true),
    } as unknown as ReturnType<typeof useWalletClient>)
    jest
      .mocked(usePublicClient)
      .mockReturnValue(
        makeClient(9745, false) as unknown as ReturnType<
          typeof usePublicClient
        >,
      )

    const { result } = renderHook(() => useEthersProvider())
    expect(result.current.isWrongNetwork).toBe(true)
    expect(result.current.signer).toBeUndefined()
    expect(result.current.provider).toBeDefined()
    expect(result.current.chainId).toBe(9745)
    expect(result.current.targetChainId).toBe(9745)
  })

  it("reports isWrongNetwork=false when disconnected and falls back to publicClient", () => {
    jest.mocked(useAccount).mockReturnValue({
      isConnected: false,
      chainId: undefined,
    } as ReturnType<typeof useAccount>)
    jest.mocked(useWalletClient).mockReturnValue({
      data: undefined,
    } as unknown as ReturnType<typeof useWalletClient>)
    jest
      .mocked(usePublicClient)
      .mockReturnValue(
        makeClient(9745, false) as unknown as ReturnType<
          typeof usePublicClient
        >,
      )

    const { result } = renderHook(() => useEthersProvider())
    expect(result.current.isWrongNetwork).toBe(false)
    expect(result.current.signer).toBeUndefined()
    expect(result.current.provider).toBeDefined()
  })
})
