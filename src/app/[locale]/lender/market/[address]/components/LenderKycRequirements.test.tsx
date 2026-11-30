import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
// eslint-disable-next-line import/no-extraneous-dependencies
import { fireEvent, render, screen } from "@testing-library/react"
import { KycMasks, SupportedChainId } from "@wildcatfi/wildcat-sdk"
import type { Address, PublicClient } from "viem"

import { initTestEnglishTranslations } from "@/locales/testEnglishTranslations"

import { LenderKycRequirements } from "./LenderKycRequirements"

const offshore = "0x0000000000000000000000000000000000000001"
const institutional = "0x0000000000000000000000000000000000000002"
const wallet = "0x0000000000000000000000000000000000000003"
const hooks = "0x0000000000000000000000000000000000000004"
const secondWallet = "0x0000000000000000000000000000000000000005"

beforeAll(initTestEnglishTranslations)

function setup(account?: Address, authorized = true) {
  const matches = jest.fn().mockResolvedValue([false, true])
  const getBlockNumber = jest.fn().mockResolvedValue(91n)
  const readContract = jest.fn().mockResolvedValue(authorized)
  const multicall = jest.fn((input) => {
    switch (input.contracts[0].functionName) {
      case "name":
        return Promise.resolve(["Non-US Verified", "Global Institutional"])
      case "policies":
        return Promise.resolve([
          [
            {
              bank: 0,
              requiredMask: KycMasks.verified + KycMasks.countryNonUS,
              forbiddenMask: KycMasks.countryUS,
            },
          ],
          [
            {
              bank: 0,
              requiredMask: KycMasks.verified + KycMasks.institutional,
              forbiddenMask: 0n,
            },
          ],
        ])
      case "getFlags":
        return Promise.resolve([
          KycMasks.verified + KycMasks.countryUS + KycMasks.institutional,
        ])
      // A stored institutional flag may have expired at the comparison block.
      case "meetsBank":
        return Promise.resolve(
          input.contracts.map(
            ({ args }: { args: readonly unknown[] }) =>
              args[2] === KycMasks.verified,
          ),
        )
      default:
        return matches(input)
    }
  })
  const client = {
    getBlockNumber,
    readContract,
    multicall,
  } as unknown as PublicClient
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const view = (address?: Address) => (
    <QueryClientProvider client={queryClient}>
      <LenderKycRequirements
        chainId={SupportedChainId.Sepolia}
        client={client}
        hooks={hooks}
        policies={[offshore, institutional]}
        deposits
        withdrawals={false}
        account={address}
      />
    </QueryClientProvider>
  )
  const result = render(view(account))
  return {
    matches,
    multicall,
    readContract,
    connect: (address: Address) => result.rerender(view(address)),
  }
}

it("shows public alternatives and checks the connected wallet at the hooks authorization block", async () => {
  const { matches, multicall, readContract, connect } = setup()
  expect(multicall).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole("button", { name: "View requirements" }))
  expect(
    await screen.findByText("Non-US Verified or Global Institutional"),
  ).toBeTruthy()
  expect(
    screen.getByText("Connect a wallet to check whether it matches."),
  ).toBeTruthy()
  expect(matches).not.toHaveBeenCalled()
  connect(wallet)
  expect(
    await screen.findByText("Your wallet matches Global Institutional."),
  ).toBeTruthy()
  expect(readContract).toHaveBeenCalledWith(
    expect.objectContaining({
      functionName: "isHooksAuthorized",
      args: [hooks],
      blockNumber: 91n,
    }),
  )
  expect(matches).toHaveBeenCalledWith(
    expect.objectContaining({
      blockNumber: 91n,
      contracts: [offshore, institutional].map((address) =>
        expect.objectContaining({
          address,
          functionName: "meetsPolicy",
          args: [wallet],
        }),
      ),
    }),
  )
  matches.mockResolvedValue([false, false])
  connect(secondWallet)
  expect(
    await screen.findByText("Your wallet does not match a listed policy."),
  ).toBeTruthy()
  expect(
    screen.queryByText("Your wallet matches Global Institutional."),
  ).toBeNull()
})

it("shows a policy match while market authorization is still pending", async () => {
  setup(wallet, false)
  fireEvent.click(screen.getByRole("button", { name: "View requirements" }))
  expect(
    await screen.findByText("Your wallet matches Global Institutional."),
  ).toBeTruthy()
  expect(
    screen.getByText(
      "The borrower still needs to authorize KYC for this market.",
    ),
  ).toBeTruthy()
})

it("explains missing or excluded flags per alternative only when the lender opens requirements", async () => {
  const { matches, multicall, connect } = setup()
  matches.mockResolvedValue([false, false])
  connect(wallet)
  const show = await screen.findByRole("button", { name: "View requirements" })
  expect(
    multicall.mock.calls.some(
      ([input]) => input.contracts[0].functionName === "getFlags",
    ),
  ).toBe(false)
  fireEvent.click(show)
  expect(await screen.findByText("Missing Non-US jurisdiction.")).toBeTruthy()
  expect(screen.getByText("Missing Institutional investor.")).toBeTruthy()
  expect(
    screen.getByText("Your wallet has an excluded flag (US jurisdiction)."),
  ).toBeTruthy()
  expect(multicall).toHaveBeenCalledWith(
    expect.objectContaining({
      blockNumber: 91n,
      contracts: [
        expect.objectContaining({
          functionName: "getFlags",
          args: [wallet, 0],
        }),
      ],
    }),
  )
  fireEvent.click(screen.getByRole("button", { name: "Hide requirements" }))
  expect(screen.queryByText("Missing Institutional investor.")).toBeNull()
})

it("keeps the policy names visible after a failed wallet read and retries it", async () => {
  const { matches, connect } = setup()
  fireEvent.click(screen.getByRole("button", { name: "View requirements" }))
  await screen.findByText("Non-US Verified or Global Institutional")
  matches.mockRejectedValueOnce(Error("RPC unavailable"))
  connect(wallet)
  expect(
    await screen.findByText("Wallet KYC status is unavailable."),
  ).toBeTruthy()
  expect(
    screen.queryByText("Your wallet does not match a listed policy."),
  ).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Retry" }))
  expect(
    await screen.findByText("Your wallet matches Global Institutional."),
  ).toBeTruthy()
})
