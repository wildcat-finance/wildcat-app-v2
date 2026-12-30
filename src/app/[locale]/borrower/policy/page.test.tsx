/* eslint-disable import/no-extraneous-dependencies */
import createCache from "@emotion/cache"
import { CacheProvider } from "@emotion/react"
import { configureStore } from "@reduxjs/toolkit"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { HooksKind, typechain } from "@wildcatfi/wildcat-sdk"
import i18n from "i18next"
import { I18nextProvider } from "react-i18next"
import { Provider } from "react-redux"
import { getAddress } from "viem"

import {
  credentialLifetime,
  decodeProvider,
  isBorrowerGrant,
} from "@/components/RoleProviders/providerData"
import en from "@/locales/en/en.json"
import policyLenders from "@/store/slices/policyLendersSlice/policyLendersSlice"

import PolicyPage from "./page"

// Sepolia kycalpha, block 12358899. No RPC or signing during tests.
const address = "0x0a65d8830f6586e75272d799c260a2262dd21345"
const borrower = "0xca732651410e915090d7a7d889a1e44ef4575fce"
const kyc = "0x7ac8928a8584AA34FE3376DCfB9DA640c5A15187"
const pull = 0x000000007ac8928a8584aa34fe3376dcfb9da640c5a15187000000ffffff0000n
const push = 0xffffffffca732651410e915090d7a7d889a1e44ef4575fceffffff0000000000n
const hooks = {
  name: "kycalpha",
  chainId: 11155111,
  address,
  borrower,
  kind: HooksKind.OpenTerm,
  roleProviders: [decodeProvider(pull)],
}
const market = {
  name: "kycalpha USDC",
  hooksConfig: { flags: { useOnDeposit: true }, depositRequiresAccess: true },
}
const response = { hooksInstance: hooks, lenders: [], markets: [market] }
const mockPolicy = jest.fn()
const mockCopy = jest.fn()
const mockSubmit = jest.fn()
const mockNavigate = jest.fn()
const mockClient = {
  getBlockNumber: jest.fn(async () => 12358899n),
  multicall: jest.fn(),
  readContract: jest.fn(),
  getBytecode: jest.fn(),
}
const mockSend = { mutate: jest.fn(), reset: jest.fn(), isPending: false }
const mockTx = {
  canWrite: true,
  sender: borrower,
  authority: { data: borrower },
  send: mockSend,
}
jest.mock("./style", () => ({ policyStyle: {} }))
jest.mock("./components/MarketsTab", () => ({
  MarketsTab: () => <div>Market data</div>,
}))
jest.mock("./hooks/useSubmitUpdates", () => ({
  useSubmitUpdates: () => ({ isSubmitting: false, submitUpdates: mockSubmit }),
}))
jest.mock("./components/LendersTab/components/Modals/FinalModal", () => ({
  FinalModal: () => null,
}))
jest.mock(
  "@/app/[locale]/borrower/market/[address]/components/MarketAuthorisedLenders/components/LenderName",
  () => ({ LenderName: () => null }),
)
jest.mock("@/utils/formatters", () => ({
  trimAddress: (value: string) => value,
}))
jest.mock("@/assets/icons/cross_icon.svg", () => () => null)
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
jest.mock("@/assets/icons/copy_icon.svg", () => () => null)
jest.mock("@/assets/icons/link_icon.svg", () => () => null)
jest.mock("@/components/TooltipButton", () => ({ TooltipButton: () => null }))
jest.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams({ policy: address }),
  useRouter: () => ({ push: mockNavigate }),
}))
jest.mock("wagmi", () => ({
  useAccount: () => ({ address: borrower }),
  usePublicClient: () => mockClient,
}))
jest.mock("@/hooks/useOptionalSafeAppsSDK", () => ({
  useOptionalSafeAppsSDK: () => ({ connected: false }),
}))
jest.mock("@/hooks/useCurrentNetwork", () => ({
  useCurrentNetwork: () => ({ chainId: 11155111, networkName: "Sepolia" }),
}))
jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: () => ({ chainId: 11155111, name: "Sepolia" }),
}))
jest.mock("@/hooks/useHooksTransaction", () => ({
  useHooksTransaction: () => mockTx,
}))
jest.mock("@/hooks/useBlockExplorer", () => ({
  useBlockExplorer: () => ({
    getAddressUrl: (value: string) =>
      `https://sepolia.etherscan.io/address/${value}`,
  }),
}))
jest.mock("@/app/[locale]/borrower/hooks/useGetPolicy", () => ({
  useGetPolicy: () => mockPolicy(),
}))
jest.mock("@/app/[locale]/borrower/hooks/useGetBorrowerHooksData", () => ({
  useGetBorrowerHooksDataWithSubgraph: () => ({
    data: { hooksInstances: [hooks, { address: kyc, name: "Second policy" }] },
  }),
}))

const translations = i18n.createInstance()
beforeAll(async () => {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: mockCopy },
  })
  await translations.init({ lng: "en", resources: { en: { translation: en } } })
})
beforeEach(() => {
  jest.clearAllMocks()
  mockCopy.mockResolvedValue(undefined)
  mockTx.canWrite = true
  mockPolicy.mockReturnValue({ data: response })
  mockClient.multicall.mockImplementation(
    async ({ contracts, allowFailure }) => {
      if (!allowFailure && contracts[0].functionName === "name") return ["US"]
      if (!allowFailure && contracts[0].functionName === "policies")
        return [
          [
            {
              bank: 0,
              requiredMask: 18446744078004518912n,
              forbiddenMask: 4294967295n,
            },
          ],
        ]
      switch (contracts[0].functionName) {
        case "getPullProviders":
          return [[pull], [push]]
        case "isProviderAttachmentEnabled":
          return [true]
        case "isRoleProvider":
          return [{ status: "success", result: true }]
        case "name":
          return [{ status: "success", result: "US" }]
        case "policies":
          return [
            {
              status: "success",
              result: [
                {
                  bank: 0,
                  requiredMask: 18446744078004518912n,
                  forbiddenMask: 4294967295n,
                },
              ],
            },
          ]
        default:
          throw Error(contracts[0].functionName)
      }
    },
  )
  mockClient.readContract.mockImplementation(async ({ functionName, args }) => {
    if (functionName === "isHooksAuthorized") return true
    if (functionName === "getRoleProviders") return [kyc]
    return args[0].toLowerCase() === borrower ? push : pull
  })
})
function mount() {
  const store = configureStore({ reducer: { policyLenders } })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  // jsdom's CSS parser does not support container queries.
  const cache = createCache({ key: "policy-test" })
  const insert = cache.sheet.insert.bind(cache.sheet)
  cache.sheet.insert = (rule) => {
    if (!rule.startsWith("@container")) insert(rule)
  }
  render(
    <CacheProvider value={cache}>
      <I18nextProvider i18n={translations}>
        <Provider store={store}>
          <QueryClientProvider client={client}>
            <PolicyPage />
          </QueryClientProvider>
        </Provider>
      </I18nextProvider>
    </CacheProvider>,
  )
  return store
}
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }))

it("reads both hooks lists, identifies the borrower and exposes exact copy and explorer targets", async () => {
  mount()
  await screen.findByText("Borrower access list")
  expect(
    screen.getByText(/kycalpha USDC requires a deposit credential/),
  ).toBeTruthy()
  expect(screen.getByText("Protocol maximum")).toBeTruthy()
  expect(screen.getByText("Checked on use")).toBeTruthy()
  await screen.findByText("US")
  expect(screen.getByText(/These hooks are authorized/)).toBeTruthy()
  expect(screen.getByText(/7 February 2106/)).toBeTruthy()
  expect(screen.getAllByRole("listitem")).toHaveLength(2)
  const addresses = [
    ["policy", address],
    ["Borrower access list", borrower],
    ["KYC policy", kyc],
  ]
  addresses.forEach(([label, raw]) => {
    const value = getAddress(raw)
    expect(screen.getByText(value)).toBeTruthy()
    click(`Copy ${label} address`)
    expect(mockCopy).toHaveBeenLastCalledWith(value)
    expect(
      screen
        .getByRole("link", { name: `View ${label} on block explorer` })
        .getAttribute("href"),
    ).toBe(`https://sepolia.etherscan.io/address/${value}`)
  })
  await screen.findAllByText("Copied")
  click(/Lenders/)
  expect(screen.queryByRole("button", { name: "Add lender" })).toBeNull()
})
it("does not turn a different push provider into the borrower list or trust the indexed pull boolean", () => {
  const data = {
    ...decodeProvider(push),
    pullProviderIndex: -1,
    isPullProvider: true,
  }
  expect(isBorrowerGrant(data, borrower)).toBe(true)
  expect(isBorrowerGrant({ ...data, providerAddress: kyc }, borrower)).toBe(
    false,
  )
  expect(isBorrowerGrant({ ...data, isApproved: false }, borrower)).toBe(false)
  expect(isBorrowerGrant(decodeProvider(pull), kyc)).toBe(false)
  expect(credentialLifetime(-1, false)).toBe("Protocol maximum")
  expect(credentialLifetime(0, false)).toBe("Grant timestamp only")
})
it("shows a stale read and disables writes if the live lists fail", async () => {
  mockClient.multicall.mockRejectedValue(new Error("unavailable"))
  mount()
  await screen.findByText(/Could not refresh/)
  expect(screen.getByText(kyc)).toBeTruthy()
  expect(screen.queryByText("Borrower access list")).toBeNull()
  expect(
    screen
      .getByRole("button", { name: "Attach provider" })
      .hasAttribute("disabled"),
  ).toBe(true)
  click(/Lenders/)
  expect(screen.queryByRole("button", { name: "Add lender" })).toBeNull()
})
it("does not render transaction controls to a reader", async () => {
  mockTx.canWrite = false
  mount()
  await screen.findByText("Borrower access list")
  expect(
    screen.queryByRole("button", { name: /Manage|Attach provider/ }),
  ).toBeNull()
})
it("warns before removing the built-in borrower and targets the selected hooks only after confirmation", async () => {
  mount()
  fireEvent.click(
    await screen.findByRole("button", { name: /Manage Borrower access list/ }),
  )
  await screen.findByText(/Current lifetime/)
  click("Remove provider")
  expect(screen.getByText(/cannot be reattached/)).toBeTruthy()
  expect(mockSend.mutate).not.toHaveBeenCalled()
  click("Confirm removal")
  const { data, to } = mockSend.mutate.mock.calls[0][0]
  expect(to).toEqual(getAddress(address))
  const abi = typechain.IOpenTermHooks__factory.createInterface()
  expect(abi.decodeFunctionData("removeRoleProvider", data)[0]).toBe(
    getAddress(borrower),
  )
})
it("checks the TTL range and encodes a lifetime update for the selected KYC provider", async () => {
  mount()
  fireEvent.click(
    await screen.findByRole("button", { name: /Manage KYC policy/ }),
  )
  const field = await screen.findByRole("textbox", {
    name: /Credential lifetime/,
  })
  const invalid = ["0", "-1", "1.5", "4294967296"]
  invalid.forEach((value) => {
    fireEvent.change(field, { target: { value } })
    click("Update lifetime")
    expect(mockSend.mutate).not.toHaveBeenCalled()
  })
  fireEvent.change(field, { target: { value: "3600" } })
  click("Update lifetime")
  const { data } = mockSend.mutate.mock.calls[0][0]
  const abi = typechain.IOpenTermHooks__factory.createInterface()
  expect(Array.from(abi.decodeFunctionData("addRoleProvider", data))).toEqual([
    kyc,
    3600,
  ])
})
it("filters by address and navigates once, directly to the newly selected policy", async () => {
  mount()
  await screen.findByText("Borrower access list")
  click("Switch policy")
  const dialog = within(screen.getByRole("dialog"))
  fireEvent.change(dialog.getByRole("searchbox"), {
    target: { value: "7ac89" },
  })
  expect(dialog.queryByText("kycalpha")).toBeNull()
  fireEvent.click(dialog.getByText("Second policy"))
  expect(mockNavigate).toHaveBeenCalledTimes(1)
  expect(mockNavigate).toHaveBeenCalledWith(`/borrower/policy?policy=${kyc}`)
})
it("keeps the legacy controller flow free of V2 provider reads", () => {
  mockPolicy.mockReturnValue({
    data: {
      ...response,
      hooksInstance: undefined,
      controller: { address, chainId: 11155111, borrower },
    },
  })
  mount()
  expect(screen.getByText("V1 controller")).toBeTruthy()
  expect(screen.queryByText("Providers")).toBeNull()
  expect(mockClient.multicall).not.toHaveBeenCalled()
  click(/Lenders/)
  expect(screen.getByRole("button", { name: "Add lender" })).toBeTruthy()
})

it("keeps the other lenders when removing and restoring one filtered result", async () => {
  mockClient.multicall.mockResolvedValue([[], [push]])
  const lenders = [address, kyc].map((wallet) => ({
    address: wallet,
    credential: { lastProvider: decodeProvider(push) },
  }))
  mockPolicy.mockReturnValue({
    data: {
      ...response,
      hooksInstance: { ...hooks, roleProviders: [] },
      lenders,
    },
  })
  const store = mount()
  await screen.findByText("Borrower access list")
  click(/Lenders/)
  const search = screen.getByRole("searchbox")
  fireEvent.change(search, { target: { value: "7ac8928" } })
  click(`Remove ${kyc}`)
  expect(screen.getByText("1 pending change")).toBeTruthy()
  expect(
    store.getState().policyLenders.lenders.map((row) => row.status),
  ).toEqual(["old", "deleted"])
  fireEvent.change(search, { target: { value: "" } })
  expect(screen.getByRole("button", { name: `Remove ${address}` })).toBeTruthy()
  fireEvent.change(search, { target: { value: "7ac8928" } })
  click(/Undo/i)
  fireEvent.change(search, { target: { value: "" } })
  // The grid virtualizes offscreen rows. Check the complete draft after undo.
  expect(
    store.getState().policyLenders.lenders.map((row) => row.address),
  ).toEqual([address, kyc])
  expect(screen.queryByText("1 pending change")).toBeNull()
})
it("disables updates when an attachment has changed since the list was read", async () => {
  mockClient.readContract.mockResolvedValue(push)
  mount()
  fireEvent.click(
    await screen.findByRole("button", { name: /Manage KYC policy/ }),
  )
  await screen.findByText(/This attachment has changed/)
  click("Update lifetime")
  click("Remove provider")
  expect(mockSend.mutate).not.toHaveBeenCalled()
})

it("shows the open access consequence before attaching and defaults a pull provider to zero TTL", async () => {
  mockClient.readContract.mockImplementation(async ({ functionName }) => {
    if (functionName === "getRoleProviders") return [kyc]
    if (functionName === "getRoleProvider") return 0n
    return true
  })
  mockClient.getBytecode.mockResolvedValue("0x1234")
  mount()
  await screen.findByText("Borrower access list")
  click("Attach provider")
  const dialog = within(screen.getByRole("dialog"))
  fireEvent.mouseDown(dialog.getByRole("combobox"))
  const existing = await screen.findByRole("option", { name: /US.*attached/ })
  expect(existing.getAttribute("aria-disabled")).toBe("true")
  fireEvent.click(screen.getByRole("option", { name: "Open access" }))
  expect(dialog.getByText(/even if it fails KYC/)).toBeTruthy()
  await dialog.findByRole("textbox", { name: /Credential lifetime/ })
  expect(mockSend.mutate).not.toHaveBeenCalled()
  fireEvent.click(dialog.getByRole("button", { name: "Attach provider" }))
  const { data, to } = mockSend.mutate.mock.calls[0][0]
  const abi = typechain.IOpenTermHooks__factory.createInterface()
  expect(to).toBe(getAddress(address))
  expect(Array.from(abi.decodeFunctionData("addRoleProvider", data))).toEqual([
    getAddress("0x9acde253f7a51456c48604185c0cea4fc9e58e3a"),
    0,
  ])
})

it("distinguishes an attached KYC provider from authorized hooks", async () => {
  mockClient.readContract.mockResolvedValue(false)
  mount()
  await screen.findByText(/has not authorized these hooks/)
  expect(screen.getByText("KYC policy")).toBeTruthy()
  expect(screen.queryByText(/These hooks are authorized/)).toBeNull()
})

it("offers manual selection instead of claiming success when clipboard access fails", async () => {
  mockCopy.mockRejectedValueOnce(new Error("Permission denied"))
  mount()
  await screen.findByText("US")
  click("Copy KYC policy address")
  await screen.findByText("Select the address to copy")
  expect(screen.queryByText("Copied")).toBeNull()
})

it("uses the deposit hook flag even when the policy has two providers", async () => {
  mockPolicy.mockReturnValue({
    data: {
      ...response,
      markets: [
        {
          ...market,
          hooksConfig: {
            flags: { useOnDeposit: false },
            depositRequiresAccess: true,
          },
        },
      ],
    },
  })
  mount()
  await screen.findByText("Borrower access list")
  expect(screen.getByText(/does not require a deposit credential/)).toBeTruthy()
})

it("reviews all pending changes, including hidden results, before updating the policy", async () => {
  mockClient.multicall.mockResolvedValue([[], [push]])
  mockPolicy.mockReturnValue({
    data: {
      ...response,
      hooksInstance: { ...hooks, roleProviders: [] },
      lenders: [address, kyc].map((wallet) => ({
        address: wallet,
        credential: { lastProvider: decodeProvider(push) },
      })),
    },
  })
  mount()
  await screen.findByText("Borrower access list")
  click(/Lenders/)
  click(`Remove ${address}`)
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "7ac892" },
  })
  click(`Remove ${kyc}`)
  click("Review changes")
  const review = within(screen.getByRole("dialog"))
  expect(review.getAllByText("Block deposits")).toHaveLength(2)
  expect(review.getByText(getAddress(address))).toBeTruthy()
  expect(review.getByText(kyc)).toBeTruthy()
  expect(mockSubmit).not.toHaveBeenCalled()
  click("Confirm")
  expect(mockSubmit).toHaveBeenCalledWith({
    addLenders: [],
    removeLenders: [address, kyc],
  })
})

it("rejects duplicate wallets, then lets the borrower discard an unsent addition", async () => {
  mockClient.multicall.mockResolvedValue([[], [push]])
  mockPolicy.mockReturnValue({
    data: {
      ...response,
      hooksInstance: { ...hooks, roleProviders: [] },
      lenders: [
        { address, credential: { lastProvider: decodeProvider(push) } },
      ],
    },
  })
  const store = mount()
  await screen.findByText("Borrower access list")
  click(/Lenders/)
  click("Add lender")
  const field = screen.getByRole("textbox", { name: "Wallet address" })
  fireEvent.change(field, { target: { value: getAddress(address) } })
  await screen.findByText("This wallet is already on the lender list.")
  const add = screen.getByRole("button", { name: "Add to list" })
  expect(add.hasAttribute("disabled")).toBe(true)
  fireEvent.change(field, { target: { value: kyc } })
  await waitFor(() => expect(add.hasAttribute("disabled")).toBe(false))
  fireEvent.click(add)
  await screen.findByText("1 pending change")
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "7ac892" },
  })
  click(`Remove ${kyc.toLowerCase()}`)
  click("Discard")
  expect(
    store.getState().policyLenders.lenders.map((row) => row.address),
  ).toEqual([address])
  expect(mockSubmit).not.toHaveBeenCalled()
})
