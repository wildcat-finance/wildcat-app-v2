/* eslint-disable import/no-extraneous-dependencies, no-bitwise */
import type { ReactNode } from "react"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, within } from "@testing-library/react"
import {
  KycMasks,
  KycSources,
  kycRegistryAbi,
  kycRoleProviderFactoryAbi,
} from "@wildcatfi/wildcat-sdk"
import i18n from "i18next"
import { I18nextProvider } from "react-i18next"
import { decodeFunctionData, zeroAddress } from "viem"

import { NETWORKS } from "@/config/network"
import { buildSyncCoreFlagsTx } from "@/lib/kyc/lenderRegistry"
import type { LenderKycWalletRow } from "@/lib/lenderKyc/types"
import en from "@/locales/en/en.json"

import { BorrowerAllowancesSection } from "./BorrowerAllowancesSection"
import { KycAdminSection } from "./KycAdminSection"
import { downloadCsv } from "./lenderProfilesCsv"
import { LenderProfilesSection } from "./LenderProfilesSection"
import OpsPage from "../page"

// jsdom cannot parse CSS container queries. Check the layout in the browser.
jest.mock("../style", () => ({ panelStyle: {}, switcherStyle: {} }))

// jsdom lacks the codecs needed for viem's real calldata encoding.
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
jest.mock("@/assets/icons/downArrow_icon.svg", () => () => null)
jest.mock("@/assets/icons/search_icon.svg", () => () => null)
jest.mock("@/components/LinkComponent", () => ({ LinkGroup: () => null }))
jest.mock("@/components/Alert", () => ({
  Alert: ({ text }: { text: string }) => <div>{text}</div>,
}))
jest.mock("@/components/TooltipButton", () => ({ TooltipButton: () => null }))
jest.mock("@/hooks/useBlockExplorer", () => ({
  useBlockExplorer: () => ({ getAddressUrl: () => "" }),
}))
jest.mock("@/utils/formatters", () => ({
  DATE_FORMAT_WITH_TIME: "DD-MMM-YYYY HH:mm",
}))
jest.mock("./lenderProfilesCsv", () => ({
  ...jest.requireActual("./lenderProfilesCsv"),
  downloadCsv: jest.fn(),
}))

const contract = "0x1111111111111111111111111111111111111111"
const wallet = "0x2222222222222222222222222222222222222222"
const other = "0x3333333333333333333333333333333333333333"
const mockClient = {
  getBlockNumber: jest.fn(async () => 24n),
  readContract: jest.fn(),
  multicall: jest.fn(),
}
const mockSend = { reset: jest.fn(), mutate: jest.fn(), isPending: false }
const mockTx = {
  send: mockSend,
  canWrite: true,
  sender: wallet,
  authority: { data: wallet },
}
jest.mock("wagmi", () => ({ usePublicClient: () => mockClient }))
jest.mock("@/hooks/useHooksTransaction", () => ({
  useHooksTransaction: () => mockTx,
}))
jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: () => ({
    chainId: 11155111,
    stringID: "sepolia",
    name: "Sepolia",
  }),
}))
const mockVerifications = jest.fn()
jest.mock("../hooks/useOpsLenderKyc", () => ({
  useOpsLenderKyc: () => mockVerifications(),
}))
jest.mock("@/components/AuthWrapper", () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => children,
}))
jest.mock("@/app/[locale]/borrower/hooks/useBorrowerNames", () => ({
  useBorrowerNames: () => ({
    data: [{ address: wallet, name: "Example Ltd", alias: "Alpha" }],
  }),
}))

const instance = i18n.createInstance()
beforeAll(async () => {
  await instance.init({ resources: { en: { translation: en } }, lng: "en" })
})
function mount(component: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <I18nextProvider i18n={instance}>
      <QueryClientProvider client={client}>{component}</QueryClientProvider>
    </I18nextProvider>,
  )
}
const search = (value: string) =>
  fireEvent.change(screen.getByRole("searchbox"), { target: { value } })
const button = (name: string | RegExp) => screen.getByRole("button", { name })
const click = (name: string | RegExp) => fireEvent.click(button(name))
const ok = (result: number | bigint | boolean) => ({
  status: "success",
  result,
})
const row: LenderKycWalletRow = {
  address: wallet,
  chainId: 11155111,
  firstSignedAt: "2026-07-01T14:00:00Z",
  lastSignedAt: "2026-11-10T15:00:00Z",
  termsLabel: "v2.1",
  details: {
    fullName: "Test Contact",
    email: "test@example.test",
    companyName: "=company",
    lenderTypes: ["defiAllocatorDaoTreasury", "individual"],
  },
}

beforeEach(() => {
  jest.clearAllMocks()
  mockTx.canWrite = true
  mockClient.readContract.mockImplementation(async ({ functionName, args }) => {
    switch (functionName) {
      case "getRegisteredBorrowers":
        return [wallet, other]
      case "getRegisteredLenders":
        return [wallet, other]
      case "isRegistered":
        return true
      case "getFlags":
        if (args[0] === other) return 0n
        return KycMasks.verified | KycMasks.sourceSoma | KycMasks.sanctioned
      case "getExpiringMask":
        return 0n
      case "getRoleProvidersCount":
        return 0n
      case "policyProvider":
        return zeroAddress
      default:
        throw Error(functionName)
    }
  })
  mockClient.multicall.mockImplementation(
    async ({ contracts, allowFailure }) => {
      if (!allowFailure) return [5, 2]
      if (contracts[0].functionName === "borrowerAllowance")
        return [ok(5), ok(2), ok(0), { status: "failure" }]
      return [
        ok(KycMasks.verified | KycMasks.sourceSoma | KycMasks.sanctioned),
        ok(0n),
        ok(0n),
        ok(KycMasks.retail),
      ]
    },
  )
})

it("opens one directory per network with each wallet once and contact details behind a click", async () => {
  const address = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  mockClient.readContract.mockResolvedValueOnce([address, other])
  mockVerifications.mockReturnValue({
    data: [
      { ...row, address: "0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" },
      { ...row, address: contract, details: undefined },
      { ...row, address: other, chainId: 1 },
    ],
  })
  mount(<OpsPage />)
  const tabs = within(
    screen.getByRole("group", { name: "Ops Panel" }),
  ).getAllByRole("button")
  expect(tabs.map((tab) => tab.textContent)).toEqual([
    "Lender profiles",
    "Borrower allowances",
    "KYC policies",
  ])
  expect(tabs[0].getAttribute("aria-pressed")).toBe("true")
  await screen.findByText("Sanctioned")
  expect(button("Opted in 2").getAttribute("aria-pressed")).toBe("true")
  expect(screen.queryByText(/\d+ opted in/i)).toBeNull()
  expect(button("All wallets 3")).toBeTruthy()
  expect(screen.queryByText("No signature")).toBeNull()
  expect(button("Unverified 1")).toBeTruthy()
  expect(button("Restricted 1")).toBeTruthy()
  expect(button("No details 1")).toBeTruthy()
  expect(screen.getByRole("table").outerHTML).not.toMatch(
    /Test Contact|test@example.test|=company/,
  )
  expect(button("Edit flags 0xaaaa…aaaa")).toBeTruthy()
  click("All wallets 3")
  click("Export CSV")
  const [, csv] = jest.mocked(downloadCsv).mock.calls[0]
  expect(csv.trim().split("\r\n")).toHaveLength(4)
  expect(csv).toContain(
    '"Registered","Verified","Investor flags","Jurisdiction","Restrictions","Sanctioned","Data sources"',
  )
  const lines = csv.split("\r\n")
  expect(lines.find((line) => line.startsWith(`"${address}"`))).toContain(
    '"Yes","Yes","","","","Yes","Soma"',
  )
  expect(lines.find((line) => line.startsWith(`"${contract}"`))).toContain(
    '"No","No","","","","No"',
  )
  expect(lines.find((line) => line.startsWith(`"${other}"`))).toContain(
    '"Yes","No","","","","No"',
  )
  click("Restricted 1")
  expect(screen.getByText("Sanctioned")).toBeTruthy()
  fireEvent.change(screen.getByRole("combobox", { name: "More filters" }), {
    target: { value: "registry" },
  })
  expect(screen.getByText("No signature")).toBeTruthy()
  expect(screen.getByText("No flags")).toBeTruthy()
  click("Unverified 1")
  expect(screen.getByText("Not registered")).toBeTruthy()
  search("contact soma")
  expect(screen.getByText("1–1 of 1")).toBeTruthy()
  search("company")
  expect(screen.getByRole("table").outerHTML).not.toMatch(
    /Test Contact|=company/,
  )
  click("Details for 0xaaaa…aaaa")
  expect(screen.getByText("Test Contact")).toBeTruthy()
  expect(screen.getByText("test@example.test")).toBeTruthy()
  expect(screen.getByText("Data sources")).toBeTruthy()
  expect(button("Export CSV").title).toContain("1 matching")
  click("Edit flags")
  expect(await screen.findByRole("dialog")).toBeTruthy()
  expect(mockSend.mutate).not.toHaveBeenCalled()
})

it("includes unverified registered signers and checks only timed grants at the same block", async () => {
  mockClient.readContract.mockResolvedValueOnce([wallet, other, contract])
  const flags =
    KycMasks.verified |
    KycMasks.sourceSoma |
    KycMasks.retail |
    KycMasks.countryUS
  mockClient.multicall
    .mockResolvedValueOnce([
      ok(flags | KycMasks.locked),
      ok(KycMasks.verified),
      ok(flags),
      ok(KycMasks.verified),
      ok(0n),
      ok(0n),
    ])
    .mockResolvedValueOnce([ok(false), ok(true)])
  mount(
    <LenderProfilesSection
      chainId={11155111}
      registry={contract}
      data={[row, { ...row, address: other }, { ...row, address: contract }]}
    />,
  )
  await screen.findByText("Verification expired")
  expect(mockClient.multicall).toHaveBeenNthCalledWith(
    2,
    expect.objectContaining({
      blockNumber: 24n,
      contracts: [wallet, other].map((address) =>
        expect.objectContaining({
          functionName: "meetsBank",
          args: [address, 0, KycMasks.verified, 0n],
        }),
      ),
    }),
  )
  expect(button("Restricted 1")).toBeTruthy()
  click("Unverified 2")
  expect(screen.getByText("No flags")).toBeTruthy()
  expect(screen.getByText("Locked")).toBeTruthy()
  expect(screen.queryByText("Verified")).toBeNull()
  click("Export CSV")
  const [, csv] = jest.mocked(downloadCsv).mock.calls[0]
  expect(csv.trim().split("\r\n")).toHaveLength(3)
  expect(csv).not.toContain(other)
  expect(csv).toContain(
    '"Yes","No","Retail","US","Locked","No","Soma","Verified"',
  )
})

it("counts signed wallets once even when sanctioned and finds registry-only sanctions outside the default view", async () => {
  mockClient.multicall.mockResolvedValueOnce([
    ok(KycMasks.sanctioned),
    ok(0n),
    ok(KycMasks.sanctioned),
    ok(0n),
  ])
  mount(
    <LenderProfilesSection
      chainId={11155111}
      registry={contract}
      data={[row, { ...row }, { ...row, address: other, chainId: 1 }]}
    />,
  )
  await screen.findByRole("button", { name: "Restricted 2" })
  expect(button("Opted in 1").getAttribute("aria-pressed")).toBe("true")
  expect(button("Unverified 1")).toBeTruthy()
  expect(button("No details 0")).toBeTruthy()
  expect(screen.queryByText("No signature")).toBeNull()
  click("Export CSV")
  const [file, csv] = jest.mocked(downloadCsv).mock.calls[0]
  expect(file).toMatch(/^lender-profiles-sepolia-opted-in-/)
  expect(csv.trim().split("\r\n")).toHaveLength(2)
  expect(csv).toContain(wallet)
  expect(csv).not.toContain(other)

  search(other)
  expect(button("All wallets 1").getAttribute("aria-pressed")).toBe("true")
  expect(button("Opted in 0")).toBeTruthy()
  expect(screen.getByText("No signature")).toBeTruthy()
  expect(screen.getByText("Sanctioned")).toBeTruthy()
  click("Export CSV")
  const [, searchCsv] = jest.mocked(downloadCsv).mock.calls[1]
  expect(searchCsv).toContain(other)
  expect(searchCsv).not.toContain(wallet)

  search("")
  expect(button("Opted in 1").getAttribute("aria-pressed")).toBe("true")
  fireEvent.change(screen.getByRole("combobox", { name: "More filters" }), {
    target: { value: "sanctioned" },
  })
  expect(screen.getAllByText("Sanctioned")).toHaveLength(2)
  expect(button("Opted in 1")).toBeTruthy()
})

it("keeps unknown flags out of Unverified and refuses an incomplete export", async () => {
  mockVerifications.mockReturnValue({ data: [row, { ...row, address: other }] })
  mockClient.multicall
    .mockResolvedValueOnce([
      { status: "failure" },
      ok(0n),
      ok(KycMasks.verified | KycMasks.sanctioned),
      ok(KycMasks.verified),
    ])
    .mockResolvedValueOnce([{ status: "failure" }])
  mount(<OpsPage />)
  await screen.findByText("Verification unavailable")
  expect(button("Unverified 0")).toBeTruthy()
  expect(button("Restricted 1")).toBeTruthy()
  expect(button("Export CSV").hasAttribute("disabled")).toBe(true)
  expect(
    within(screen.getByRole("table")).queryByText(/Not registered|No flags/),
  ).toBeNull()
})

it("still shows signatures during registry outages and recovers on retry", async () => {
  mockVerifications.mockReturnValue({ data: [row] })
  mockClient.readContract.mockRejectedValueOnce(Error("unavailable"))
  mount(<OpsPage />)
  await screen.findByText(/Registry unavailable/)
  expect(button("Opted in 1")).toBeTruthy()
  expect(button(/Unverified/).hasAttribute("disabled")).toBe(true)
  expect(screen.queryByText("Not registered")).toBeNull()
  expect(button("Export CSV").hasAttribute("disabled")).toBe(true)
  click("Details for 0x2222…2222")
  expect(screen.getByText("Test Contact")).toBeTruthy()
  click("Retry")
  await screen.findByRole("button", { name: "Restricted 1" })
  expect(button("Export CSV").hasAttribute("disabled")).toBe(false)
})

it("keeps signed rows and their export on networks without a registry", () => {
  mount(<LenderProfilesSection chainId={11155111} data={[row]} />)
  expect(button("Opted in 1")).toBeTruthy()
  expect(screen.queryByRole("button", { name: /Edit flags/ })).toBeNull()
  expect(mockClient.readContract).not.toHaveBeenCalled()
  click("Export CSV")
  expect(jest.mocked(downloadCsv).mock.calls[0][1]).toContain("Test Contact")
})

it("searches the full saved profile and exports all filtered pages with complete labels and CSV escaping", async () => {
  const data = Array.from({ length: 17 }, (_, i) => ({
    ...row,
    address: `0x${String(i + 1).padStart(40, "0")}`,
  }))
  mount(
    <LenderProfilesSection
      chainId={11155111}
      registry={contract}
      data={[...data, { ...row, details: undefined }]}
    />,
  )
  await screen.findByRole("button", { name: "Restricted 1" })
  click("Next page")
  click("No details 1")
  search("test@example.test")
  expect(screen.getByText("1–15 of 17")).toBeTruthy()
  click("Unverified 17")
  click("Export CSV")
  const [file, text] = jest.mocked(downloadCsv).mock.calls[0]
  expect(file).toMatch(/^lender-profiles-sepolia-unverified-/)
  expect(text.trim().split("\r\n")).toHaveLength(18)
  expect(text).toContain('"2026-07-01 14:00:00"')
  expect(text).toContain('"Test Contact"')
  expect(text).toContain('"DeFi Allocator / DAO Treasury, Individual"')
  expect(text).toContain('"\'=company"')
  expect(text).not.toContain(wallet)
  search("")
  expect(button("No details 1").getAttribute("aria-pressed")).toBe("true")
  expect(screen.getByText("1–1 of 1")).toBeTruthy()
})

it("separates unreadable and missing details and blocks stale CSV export", async () => {
  mockVerifications.mockReturnValue({
    data: [{ ...row, details: undefined, detailsUnreadable: true }],
    isError: true,
    dataUpdatedAt: 1,
  })
  mount(<OpsPage />)
  await screen.findByText("Sanctioned")
  expect(button("No details 0")).toBeTruthy()
  expect(screen.getByText("Can't decrypt")).toBeTruthy()
  expect(screen.getByText(/Couldn't refresh/)).toBeTruthy()
  expect(button("Export CSV").hasAttribute("disabled")).toBe(true)
})

it("opens an unlisted wallet directly from search without a signature or registry row", async () => {
  mount(
    <LenderProfilesSection
      chainId={11155111}
      registry={contract}
      data={[row]}
    />,
  )
  await screen.findByText("Sanctioned")
  search(zeroAddress)
  expect(screen.queryByText("Open wallet")).toBeNull()
  search(contract)
  click("Open wallet")
  expect(await screen.findByText(contract)).toBeTruthy()
  expect(mockSend.mutate).not.toHaveBeenCalled()
})

it("keeps failed reads out of zero totals, searches aliases and checks the selected allowance before saving", async () => {
  mount(<BorrowerAllowancesSection chainId={11155111} factory={contract} />)
  await screen.findByRole("button", { name: "Available 1" })
  expect(button("No allowance 0")).toBeTruthy()
  expect(screen.getByRole("alert").textContent).toMatch(/could not be read/)
  search("example ltd")
  click(/Edit allowance Alpha/)
  const field = await screen.findByRole("textbox", {
    name: "New total allowance",
  })
  expect(button("Set allowance").hasAttribute("disabled")).toBe(true)
  fireEvent.change(field, { target: { value: "4294967296" } })
  expect(button("Set allowance").hasAttribute("disabled")).toBe(true)
  fireEvent.change(field, { target: { value: "1" } })
  expect(screen.getByText(/Existing slots stay active/)).toBeTruthy()
  click("Set allowance")
  const { data } = mockSend.mutate.mock.calls[0][0]
  expect(
    decodeFunctionData({ abi: kycRoleProviderFactoryAbi, data }).args,
  ).toEqual([wallet, 1])
})

it("shows over-limit usage once and keeps the borrower name visible", async () => {
  mockClient.multicall.mockResolvedValueOnce([ok(1), ok(2), ok(0), ok(0)])
  mount(<BorrowerAllowancesSection chainId={11155111} factory={contract} />)
  await screen.findByText("Over limit")
  click(/Details for Alpha/)
  expect(screen.getByText("2 of 1 in use across all policies")).toBeTruthy()
  expect(screen.queryByText(/Existing slots stay active/)).toBeNull()
})

it("opens an unlisted wallet but keeps editing disabled without contract authority", async () => {
  mockTx.canWrite = false
  mount(<BorrowerAllowancesSection chainId={11155111} factory={contract} />)
  await screen.findByRole("button", { name: "Available 1" })
  search(zeroAddress)
  expect(screen.queryByText("Open wallet")).toBeNull()
  search(contract)
  click("Open wallet")
  expect(await screen.findByText(contract)).toBeTruthy()
  expect(screen.queryByText("Set allowance")).toBeNull()
  expect(mockSend.mutate).not.toHaveBeenCalled()
})

it.each(Object.values(NETWORKS))(
  "shows flags inline and enforces source editing rules on $name",
  async ({ chainId, isTestnet }) => {
    mount(
      <LenderProfilesSection
        chainId={chainId}
        registry={contract}
        data={[{ ...row, chainId }]}
      />,
    )
    await screen.findByText("Sanctioned")
    expect(screen.getByRole("option", { name: "With expiry (0)" })).toBeTruthy()
    search("soma")
    expect(screen.getByText("1–1 of 1")).toBeTruthy()
    click("Edit flags 0x2222…2222")
    const soma = await screen.findByRole("checkbox", { name: "Data from Soma" })
    const wildcat = screen.getByRole("checkbox", { name: "Data from Wildcat" })
    expect(soma.hasAttribute("disabled")).toBe(!isTestnet)
    expect(wildcat.hasAttribute("disabled")).toBe(!isTestnet)
    const sanctions = screen.queryByRole("checkbox", { name: "Sanctioned" })
    expect(!!sanctions).toBe(isTestnet)
    if (!isTestnet) {
      expect(screen.getByText(/Protocol sanctions flag is set/)).toBeTruthy()
      const masks = [
        KycMasks.sanctioned,
        KycMasks.sourceSoma,
        KycMasks.sourceWildcat,
      ]
      masks.forEach((mask) => {
        expect(() =>
          buildSyncCoreFlagsTx(chainId, contract, wallet, mask, 0n),
        ).toThrow(/testnet only/)
        expect(() =>
          buildSyncCoreFlagsTx(chainId, contract, wallet, 0n, mask),
        ).toThrow(/testnet only/)
      })
    }
    if (isTestnet) fireEvent.click(wildcat)
    fireEvent.click(screen.getByRole("checkbox", { name: "Retail investor" }))
    click("Save flags")
    const { data } = mockSend.mutate.mock.calls[0][0]
    const decoded = decodeFunctionData({ abi: kycRegistryAbi, data })
    if (decoded.functionName !== "syncFlags")
      throw Error("Unexpected registry call")
    expect(decoded.args[1][0]).toMatchObject({
      account: wallet,
      setMask: KycMasks.retail | (isTestnet ? KycMasks.sourceWildcat : 0n),
      clearMask: 0n,
    })
  },
)

it.each([11155111, 9746] as const)(
  "lets keepers set and clear only the registry sanctions bit on chain %s",
  async (chainId) => {
    mount(
      <LenderProfilesSection chainId={chainId} registry={contract} data={[]} />,
    )
    fireEvent.click(
      await screen.findByRole("button", { name: "All wallets 2" }),
    )
    await screen.findByText("Sanctioned")
    const toggle = async (account: string) => {
      const setting = account === other
      click(setting ? "Edit flags 0x3333…3333" : "Edit flags 0x2222…2222")
      const checkbox = await screen.findByRole("checkbox", {
        name: "Sanctioned",
      })
      expect((checkbox as HTMLInputElement).checked).toBe(!setting)
      fireEvent.click(checkbox)
      expect(screen.getByRole("status").textContent).toContain(
        setting ? "Set · Sanctioned" : "Clear · Sanctioned",
      )
      click("Save flags")
      const { data } = mockSend.mutate.mock.calls.at(-1)![0]
      const decoded = decodeFunctionData({ abi: kycRegistryAbi, data })
      expect(decoded.functionName).toBe("syncFlags")
      expect(decoded.args).toEqual([
        [],
        [
          {
            account,
            bank: 0,
            setMask: setting ? 1n << 160n : 0n,
            clearMask: setting ? 0n : 1n << 160n,
            sourceId: KycSources.wildcat,
          },
        ],
        [],
      ])
      click("Close")
    }
    await toggle(other)
    await toggle(wallet)
  },
)

it("keeps testnet sanctions read only for wallets without keeper access", async () => {
  mockTx.canWrite = false
  mount(
    <LenderProfilesSection chainId={11155111} registry={contract} data={[]} />,
  )
  fireEvent.click(await screen.findByRole("button", { name: "All wallets 2" }))
  await screen.findByText("Sanctioned")
  click("View flags 0x2222…2222")
  const flag = await screen.findByRole("checkbox", { name: "Sanctioned" })
  expect(flag.hasAttribute("disabled")).toBe(true)
  expect(button("Save flags").hasAttribute("disabled")).toBe(true)
})

it.each([11155111, 9746] as const)(
  "preserves Soma as the only data source when editing a tier on chain %s",
  async (chainId) => {
    mount(
      <LenderProfilesSection chainId={chainId} registry={contract} data={[]} />,
    )
    fireEvent.click(
      await screen.findByRole("button", { name: "All wallets 2" }),
    )
    await screen.findByText("Sanctioned")
    click("Edit flags 0x2222…2222")
    const retail = await screen.findByRole("checkbox", {
      name: "Retail investor",
    })
    fireEvent.click(retail)
    click("Save flags")
    const { data } = mockSend.mutate.mock.calls[0][0]
    const decoded = decodeFunctionData({ abi: kycRegistryAbi, data })
    if (decoded.functionName !== "syncFlags")
      throw Error("Unexpected registry call")
    // sourceId is event metadata. Only the masks may change the wallet's flags.
    expect(decoded.args).toEqual([
      [],
      [
        {
          account: wallet,
          bank: 0,
          setMask: KycMasks.retail,
          clearMask: 0n,
          sourceId: KycSources.wildcat,
        },
      ],
      [],
    ])
  },
)

it("shows which policies borrowers can select and keeps legacy source rules visible", async () => {
  mockClient.readContract
    .mockResolvedValueOnce(3n)
    .mockResolvedValueOnce([wallet, other, contract])
  const banks = [
    {
      bank: 0,
      requiredMask: KycMasks.sourceSoma | KycMasks.verified,
      forbiddenMask: KycMasks.allRestrictions,
    },
  ]
  mockClient.multicall
    .mockResolvedValueOnce(["Latest", banks, true])
    .mockResolvedValueOnce(["Earlier", banks, false])
    .mockResolvedValueOnce([
      "Tier only",
      [{ ...banks[0], requiredMask: KycMasks.retail }],
      true,
    ])
  mount(<KycAdminSection chainId={11155111} factory={contract} />)
  const active = await screen.findByRole("row", { name: /Latest/ })
  expect(within(active).getByText("Shown")).toBeTruthy()
  const hidden = screen.getByRole("row", { name: /Earlier/ })
  expect(within(hidden).getByText("Hidden")).toBeTruthy()
  expect(within(hidden).getByText("Disabled by admin")).toBeTruthy()
  expect(within(hidden).getByText("Data from Soma")).toBeTruthy()
  const tier = screen.getByRole("row", { name: /Tier only/ })
  expect(within(tier).getByText("Hidden")).toBeTruthy()
  expect(within(tier).getByText("Doesn’t require Verified")).toBeTruthy()
})

it("warns when creating a policy the borrower list would hide", () => {
  mount(<KycAdminSection chainId={11155111} factory={contract} />)
  click("Create policy")
  const dialog = within(screen.getByRole("dialog"))
  fireEvent.click(
    dialog.getByRole("checkbox", { name: "Require Retail investor" }),
  )
  expect(dialog.getByText(/won’t appear in the borrower list/)).toBeTruthy()
  fireEvent.click(dialog.getByRole("checkbox", { name: "Require Verified" }))
  expect(dialog.queryByText(/won’t appear in the borrower list/)).toBeNull()
})

it.each([1, 11155111] as const)(
  "omits provenance from new policies on chain %s while keeping mandatory restrictions",
  async (chainId) => {
    mount(<KycAdminSection chainId={chainId} factory={contract} />)
    click("Create policy")
    const dialog = within(screen.getByRole("dialog"))
    expect(dialog.queryByText(/Data from/)).toBeNull()
    fireEvent.change(dialog.getByRole("textbox"), {
      target: { value: "Verified" },
    })
    fireEvent.click(dialog.getByRole("checkbox", { name: "Require Verified" }))
    fireEvent.click(
      await dialog.findByRole("button", { name: "Deploy policy" }),
    )
    const { data } = mockSend.mutate.mock.calls[0][0]
    const decoded = decodeFunctionData({ abi: kycRoleProviderFactoryAbi, data })
    expect(decoded.args).toEqual([
      "Verified",
      [
        {
          bank: 0,
          requiredMask: KycMasks.verified,
          forbiddenMask: KycMasks.allRestrictions,
        },
      ],
    ])
  },
)
