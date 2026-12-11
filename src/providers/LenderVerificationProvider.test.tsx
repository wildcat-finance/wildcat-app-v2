import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
// eslint-disable-next-line import/no-extraneous-dependencies
import { render, screen, waitFor } from "@testing-library/react"
import { KycBanks, KycMasks, SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { usePathname } from "next/navigation"
import { useAccount, usePublicClient } from "wagmi"

import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"

import { useLenderVerificationStatus } from "./lenderVerificationContext"
import { LenderVerificationProvider } from "./LenderVerificationProvider"

jest.mock("wagmi", () => ({
  useAccount: jest.fn(),
  usePublicClient: jest.fn(),
}))
jest.mock("next/navigation", () => ({ usePathname: jest.fn() }))
jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: jest.fn(),
}))
jest.mock("@/hooks/useWagmiHydrated", () => ({ useWagmiHydrated: () => true }))
const mockSignedWallets = new Set<string>()
jest.mock("@/app/[locale]/lender/hooks/useLenderKyc", () => ({
  useLenderKycWalletStatus: (address?: string) =>
    address
      ? { data: { hasSigned: mockSignedWallets.has(address) }, isError: false }
      : { data: undefined, isError: false },
}))

const first = "0x0000000000000000000000000000000000000001"
const second = "0x0000000000000000000000000000000000000002"
const third = "0x0000000000000000000000000000000000000003"
const sepolia = SupportedChainId.Sepolia

function Status() {
  return <output>{useLenderVerificationStatus() ?? "unknown"}</output>
}

function setup() {
  const multicall = jest.fn()
  jest
    .mocked(usePublicClient)
    .mockReturnValue({ multicall } as unknown as ReturnType<
      typeof usePublicClient
    >)
  jest.mocked(usePathname).mockReturnValue("/lender")
  jest
    .mocked(useSelectedNetwork)
    .mockReturnValue({ chainId: sepolia } as ReturnType<
      typeof useSelectedNetwork
    >)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const view = () => (
    <QueryClientProvider client={client}>
      <LenderVerificationProvider>
        <Status />
      </LenderVerificationProvider>
    </QueryClientProvider>
  )
  const wallet = (address?: string, chainId: number = sepolia) => {
    jest.mocked(useAccount).mockReturnValue({
      address,
      chainId,
      status: address ? "connected" : "disconnected",
    } as ReturnType<typeof useAccount>)
  }
  wallet()
  const { rerender } = render(view())
  return {
    client,
    multicall,
    connect: (address?: string, chainId?: number) => {
      wallet(address, chainId)
      rerender(view())
    },
  }
}

it("distinguishes enrollment with no active Verified flag from an unknown wallet", async () => {
  const { multicall, connect } = setup()
  expect(screen.getByText("unknown")).toBeTruthy()
  expect(multicall).not.toHaveBeenCalled()
  multicall.mockResolvedValueOnce([false, false])
  connect(first)
  await screen.findByText("notStarted")
  expect(multicall).toHaveBeenCalledWith({
    allowFailure: false,
    contracts: [
      expect.objectContaining({ functionName: "isRegistered", args: [first] }),
      expect.objectContaining({
        functionName: "meetsBank",
        args: [first, KycBanks.core, KycMasks.verified, 0n],
      }),
    ],
  })
  multicall.mockResolvedValueOnce([true, false])
  connect(second)
  await screen.findByText("pending")
  multicall.mockResolvedValueOnce([true, true])
  connect(third)
  await screen.findByText("verified")
  connect(third, SupportedChainId.Mainnet)
  expect(screen.getByText("unknown")).toBeTruthy()
  connect()
  expect(screen.getByText("unknown")).toBeTruthy()
  expect(multicall).toHaveBeenCalledTimes(3)
})

it("treats a signed verification without the Verified flag as pending", async () => {
  const { multicall, connect } = setup()
  mockSignedWallets.add(first)
  multicall.mockResolvedValueOnce([false, false])
  connect(first)
  await screen.findByText("pending")
  mockSignedWallets.clear()
})

it("keeps a failed registry read unknown", async () => {
  const { client, multicall, connect } = setup()
  multicall.mockRejectedValueOnce(Error("Registry unavailable"))
  connect(first)
  await waitFor(() =>
    expect(
      client.getQueryState(["lenderVerification", sepolia, first])?.status,
    ).toBe("error"),
  )
  expect(screen.getByText("unknown")).toBeTruthy()
})
