/* eslint-disable import/no-extraneous-dependencies */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import {
  getDeploymentAddress,
  iOpenTermHooksAbi,
  KycMasks,
  kycRegistryAbi,
  kycRoleProviderFactoryAbi,
  SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import {
  type Address,
  decodeFunctionData,
  type Hex,
  numberToHex,
  zeroAddress,
} from "viem"

import { BorrowerAllowancesSection } from "@/app/[locale]/admin/components/BorrowerAllowancesSection"
import { KycAdminSection } from "@/app/[locale]/admin/components/KycAdminSection"
import { LenderRegistrySection } from "@/app/[locale]/admin/components/LenderRegistrySection"
import { useEthersProvider } from "@/hooks/useEthersSigner"

import { MarketRoleProviders } from "./MarketRoleProviders"

const chainId = SupportedChainId.Sepolia
const admin = "0x1111111111111111111111111111111111111111"
const lender = "0x2222222222222222222222222222222222222222"
const hooks = "0x3333333333333333333333333333333333333333"
const openProvider = getDeploymentAddress(chainId, "OpenAccessRoleProvider")
const factory = getDeploymentAddress(chainId, "KYCRoleProviderFactory")
const registry = getDeploymentAddress(chainId, "KYCRegistry")
const mockWallet = jest.fn()
const mockSafe = jest.fn()
const mockSelected = jest.fn()

jest.mock("wagmi", () => ({ useAccount: () => mockWallet() }))
jest.mock("@/hooks/useScreenedSafeAppsSDK", () => ({
  useScreenedSafeAppsSDK: () => mockSafe(),
}))
jest.mock("@/hooks/useEthersSigner", () => ({ useEthersProvider: jest.fn() }))
jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: () => mockSelected(),
  useIsSelectedNetworkRehydrated: () => true,
}))
jest.mock("@/providers/SubgraphProvider", () => ({
  useSubgraphClient: () => ({}),
}))
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
const mockBytecode = jest.fn()
const mockRead = jest.fn()
const mockSend = jest.fn()
const mockReceipt = jest.fn()
const mockCall = jest.fn()
const mockWait = jest.fn()
const mockEstimate = jest.fn()
const mockMulticall = jest.fn()
const mockRpc = jest.fn()
const originalFetch = global.fetch
const mockFetch = jest.fn()
const connected = useEthersProvider as jest.MockedFunction<
  typeof useEthersProvider
>

function mount(element: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>{element}</QueryClientProvider>,
  )
}

// jsdom and Node use different Uint8Array constructors. Keep viem's real ABI codec.
const { encode } = TextEncoder.prototype
beforeAll(() => {
  jest
    .spyOn(TextEncoder.prototype, "encode")
    .mockImplementation(function encodeInRealm(this: TextEncoder, input) {
      return Uint8Array.from(encode.call(this, input))
    })
})
afterAll(() => {
  global.fetch = originalFetch
  jest.restoreAllMocks()
})

beforeEach(() => {
  jest.clearAllMocks()
  mockSelected.mockReturnValue({ chainId })
  mockSafe.mockReturnValue({ connected: false, sdk: {} })
  mockWallet.mockReturnValue({ address: admin, chainId })
  mockRead
    .mockReset()
    .mockImplementation(async ({ functionName }) =>
      functionName === "getRegisteredBorrowers" ? [] : admin,
    )
  global.fetch = mockFetch
  mockFetch.mockReset().mockResolvedValue({ ok: true, json: async () => [] })
  mockBytecode.mockReset().mockResolvedValue("0x6000")
  mockSend.mockReset().mockResolvedValue("0xabc")
  mockReceipt.mockResolvedValue({ status: "success" })
  mockEstimate.mockReset().mockResolvedValue(BigInt(31000))
  mockMulticall.mockReset().mockResolvedValue([])
  mockRpc.mockReset()
  connected.mockReturnValue({
    publicClient: {
      getBytecode: mockBytecode,
      getBlockNumber: async () => 7n,
      readContract: mockRead,
      multicall: mockMulticall,
      estimateGas: mockEstimate,
      waitForTransactionReceipt: mockReceipt,
      call: mockCall,
    },
    walletClient: {
      account: { address: admin },
      chain: { id: chainId },
      sendTransaction: mockSend,
    },
    provider: { request: mockRpc, waitForTransaction: mockWait },
    targetChainId: chainId,
  } as unknown as ReturnType<typeof useEthersProvider>)
})

const demoPolicy = [
  {
    bank: 0,
    requiredMask: KycMasks.verified,
    // eslint-disable-next-line no-bitwise -- Both restriction classes are forbidden.
    forbiddenMask: KycMasks.allRestrictions | KycMasks.countryUS,
  },
]

function mockCatalog(registered = false) {
  let deployed = registered
  mockRead.mockImplementation(async ({ functionName }) => {
    switch (functionName) {
      case "administrator":
        return admin
      case "getRoleProvidersCount":
        return deployed ? 1n : 0n
      case "getRoleProviders":
        return deployed ? [hooks] : []
      case "policyProvider":
        return deployed ? hooks : zeroAddress
      default:
        throw Error(functionName)
    }
  })
  mockMulticall.mockResolvedValue(["Verified investors", demoPolicy, true])
  mockSend.mockImplementation(
    async ({ to, data }: { to: Address; data: Hex }) => {
      expect(to.toLowerCase()).toBe(factory.toLowerCase())
      expect(
        decodeFunctionData({ abi: kycRoleProviderFactoryAbi, data }),
      ).toEqual({
        functionName: "deployRoleProvider",
        args: ["Verified investors", demoPolicy],
      })
      deployed = true
      return "0xabc"
    },
  )
}

const policyCheckbox = (column: "require" | "exclude", flag: string) =>
  screen.getByRole<HTMLInputElement>("checkbox", {
    name: `admin.kyc.${column} admin.kyc.flags.${flag}`,
  })

async function fillPolicyForm() {
  fireEvent.click(
    await screen.findByRole("button", { name: "admin.kyc.create" }),
  )
  await screen.findByRole("dialog")
  fireEvent.change(screen.getByLabelText("admin.kyc.name"), {
    target: { value: "Verified investors" },
  })
  const deploy = screen.getByRole("button", {
    name: "admin.kyc.deploy",
  }) as HTMLButtonElement
  expect(deploy.disabled).toBe(true)
  fireEvent.click(policyCheckbox("exclude", "countryUS"))
  expect(deploy.disabled).toBe(true)
  fireEvent.click(policyCheckbox("require", "verified"))
  return deploy
}

it("shows the current draft and switches conflicting rules in one click", async () => {
  mockCatalog()
  mount(<KycAdminSection />)
  await screen.findByText("admin.kyc.empty")
  const deploy = await fillPolicyForm()
  const preview = within(
    screen.getByRole("region", { name: "admin.kyc.preview" }),
  )
  expect(
    screen.queryByRole("checkbox", {
      name: "admin.kyc.exclude admin.kyc.flags.verified",
    }),
  ).toBeNull()
  fireEvent.click(policyCheckbox("require", "countryUS"))
  expect(policyCheckbox("exclude", "countryUS").checked).toBe(false)
  fireEvent.click(policyCheckbox("require", "countryNonUS"))
  expect(policyCheckbox("require", "countryUS").checked).toBe(false)
  fireEvent.click(policyCheckbox("exclude", "countryUS"))
  expect(
    preview.getByText("admin.kyc.flags.verified, admin.kyc.flags.countryNonUS"),
  ).toBeTruthy()
  expect(
    preview.getByText(
      "admin.kyc.flags.allRestrictions, admin.kyc.flags.countryUS",
    ),
  ).toBeTruthy()
  fireEvent.click(policyCheckbox("exclude", "countryNonUS"))
  expect(policyCheckbox("exclude", "countryUS").checked).toBe(false)
  expect(policyCheckbox("require", "countryNonUS").checked).toBe(false)
  fireEvent.click(policyCheckbox("require", "verified"))
  expect(preview.getByText("admin.kyc.chooseRequired")).toBeTruthy()
  expect(deploy.disabled).toBe(true)
  expect(mockSend).not.toHaveBeenCalled()
})

it("deploys the chosen masks to the factory and refreshes the catalog after the receipt", async () => {
  mockCatalog()
  mount(<KycAdminSection />)
  await screen.findByText("admin.kyc.empty")
  const deploy = await fillPolicyForm()
  await waitFor(() => expect(deploy.disabled).toBe(false))
  const preview = within(
    screen.getByRole("region", { name: "admin.kyc.preview" }),
  )
  expect(preview.getByText("admin.kyc.flags.verified")).toBeTruthy()
  expect(
    preview.getByText(
      "admin.kyc.flags.allRestrictions, admin.kyc.flags.countryUS",
    ),
  ).toBeTruthy()
  fireEvent.click(deploy)
  await screen.findByRole("heading", { name: "Verified investors" })
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(
    screen.getByRole("link", { name: hooks }).getAttribute("href"),
  ).toContain(hooks)
  expect(mockSend).toHaveBeenCalledTimes(1)
  expect(mockReceipt).toHaveBeenCalledTimes(1)
})

it("identifies an existing policy by its masks even under a different name", async () => {
  mockCatalog(true)
  mount(<KycAdminSection />)
  await screen.findByRole("heading", { name: "Verified investors" })
  const deploy = await fillPolicyForm()
  fireEvent.change(screen.getByLabelText("admin.kyc.name"), {
    target: { value: "Another name" },
  })
  await screen.findByText("admin.kyc.existing")
  expect(
    screen
      .getByRole("link", { name: "admin.kyc.viewExisting" })
      .getAttribute("href"),
  ).toContain(hooks)
  expect(deploy.disabled).toBe(true)
  expect(mockSend).not.toHaveBeenCalled()
})

it("keeps the draft while retrying a failed policy lookup", async () => {
  mockCatalog()
  const read = mockRead.getMockImplementation()!
  let offline = true
  mockRead.mockImplementation((request) => {
    if (request.functionName === "policyProvider" && offline)
      return Promise.reject(Error("RPC unavailable"))
    return read(request)
  })
  mount(<KycAdminSection />)
  await screen.findByText("admin.kyc.empty")
  const deploy = await fillPolicyForm()
  const retry = await screen.findByRole("button", {
    name: "common.buttons.retry",
  })
  expect(deploy.disabled).toBe(true)
  offline = false
  fireEvent.click(retry)
  await waitFor(() => expect(deploy.disabled).toBe(false))
  expect(screen.getByDisplayValue("Verified investors")).toBeTruthy()
  expect(mockSend).not.toHaveBeenCalled()
})

it.each([
  [lender, chainId, "common.kyc.adminOnly"],
  [admin, SupportedChainId.Mainnet, "common.kyc.network"],
])(
  "allows catalog reads while gating creation by factory authority and chain",
  async (address, walletChain, reason) => {
    mockCatalog()
    mockWallet.mockReturnValue({ address, chainId: walletChain })
    mount(<KycAdminSection />)
    await screen.findByText(String(reason))
    await screen.findByText("admin.kyc.empty")
    expect(
      (
        screen.getByRole("button", {
          name: "admin.kyc.create",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true)
  },
)

it("rechecks authority before submitting a policy", async () => {
  mockCatalog()
  mount(<KycAdminSection />)
  await screen.findByText("admin.kyc.empty")
  const deploy = await fillPolicyForm()
  await waitFor(() => expect(deploy.disabled).toBe(false))
  mockRead.mockResolvedValue(lender)
  fireEvent.click(deploy)
  await screen.findByRole("alert")
  expect(mockSend).not.toHaveBeenCalled()
})

it("reports a reverted Safe execution without adding a policy to the catalog", async () => {
  mockCatalog()
  const safeSend = jest.fn().mockResolvedValue({ safeTxHash: "0xsafe" })
  mockSafe.mockReturnValue({
    connected: true,
    safe: { chainId, safeAddress: admin },
    sdk: {
      txs: {
        send: safeSend,
        getBySafeTxHash: jest
          .fn()
          .mockResolvedValue({ txStatus: "SUCCESS", txHash: "0xexecuted" }),
      },
    },
  })
  mockWallet.mockReturnValue({ address: lender, chainId })
  mockWait.mockResolvedValue({ status: 0 })
  mount(<KycAdminSection />)
  await screen.findByText("admin.kyc.empty")
  const deploy = await fillPolicyForm()
  await waitFor(() => expect(deploy.disabled).toBe(false))
  fireEvent.click(deploy)
  await waitFor(() => expect(mockWait).toHaveBeenCalledWith("0xexecuted"))
  await screen.findByRole("alert")
  expect(screen.queryByText("common.kyc.confirmed")).toBeNull()
  expect(mockSend).not.toHaveBeenCalled()
  expect(mockCall).toHaveBeenCalledWith(
    expect.objectContaining({ account: admin }),
  )
})

function mockRegistryReads(
  wallets: Address[],
  flags = 0n,
  keeper = admin as Address,
) {
  mockRead.mockImplementation(async ({ functionName, args }) => {
    if (functionName === "isKeeper") return args[0] === keeper
    if (functionName === "getRegisteredLenders")
      return wallets.slice(Number(args[0]), Number(args[1]))
    throw Error(functionName)
  })
  mockRpc.mockImplementation(async ({ method, params }) => {
    if (method === "eth_blockNumber") return "0x7"
    const [call, block] = params
    expect(block).toBe("0x7")
    expect(call.to.toLowerCase()).toBe(registry.toLowerCase())
    const { functionName, args } = decodeFunctionData({
      abi: kycRegistryAbi,
      data: call.data,
    })
    let value: number | bigint
    if (functionName === "isRegistered")
      value = wallets.includes(args[0]) ? 1 : 0
    else if (functionName === "getFlags") value = flags
    else if (functionName === "getExpiringMask")
      value = flags === 0n ? 0n : KycMasks.verified
    else if (functionName === "getBitExpiry") value = 1893456000
    else throw Error(functionName)
    return numberToHex(value, { size: 32 })
  })
}

it("filters registered lenders and sends only the edited core flags with Wildcat provenance", async () => {
  const current =
    KycMasks.verified + KycMasks.countryUS + KycMasks.locked + 2n ** 200n
  mockRegistryReads([hooks, lender], current)
  mount(<LenderRegistrySection />)
  await screen.findByRole("button", { name: new RegExp(hooks) })
  fireEvent.change(screen.getByLabelText("admin.registry.search"), {
    target: { value: "22222" },
  })
  expect(screen.queryByRole("button", { name: new RegExp(hooks) })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: new RegExp(lender) }))
  const verified = await screen.findByLabelText("admin.kyc.flags.verified", {
    exact: false,
  })
  expect((verified as HTMLInputElement).checked).toBe(true)
  expect(screen.getByText("admin.registry.expiry")).toBeTruthy()
  const save = screen.getByRole("button", {
    name: "admin.registry.save",
  }) as HTMLButtonElement
  expect(save.disabled).toBe(true)
  fireEvent.click(screen.getByLabelText("admin.kyc.flags.countryNonUS"))
  expect(
    (screen.getByLabelText("admin.kyc.flags.countryUS") as HTMLInputElement)
      .checked,
  ).toBe(false)
  fireEvent.click(screen.getByLabelText("admin.kyc.flags.locked"))
  fireEvent.click(save)
  await screen.findByText("common.kyc.confirmed")
  const [{ to, data }] = mockSend.mock.calls[0]
  expect(to.toLowerCase()).toBe(registry.toLowerCase())
  expect(decodeFunctionData({ abi: kycRegistryAbi, data })).toEqual({
    functionName: "syncFlags",
    args: [
      [],
      [
        {
          account: lender,
          bank: 0,
          setMask: KycMasks.countryNonUS,
          clearMask: KycMasks.countryUS + KycMasks.locked,
          sourceId: 1,
        },
      ],
      [],
    ],
  })
})

it("opens a new demo wallet from an empty registry and lists it after its first flag confirms", async () => {
  const wallets: Address[] = []
  mockRegistryReads(wallets)
  mockReceipt.mockImplementationOnce(async () => {
    wallets.push(lender)
    return { status: "success" }
  })
  mount(<LenderRegistrySection />)
  await screen.findByText("admin.registry.empty")
  const search = screen.getByLabelText("admin.registry.search")
  fireEvent.change(search, { target: { value: zeroAddress } })
  await screen.findByText("common.kyc.invalidAddress")
  fireEvent.change(search, { target: { value: lender } })
  fireEvent.click(screen.getByRole("button", { name: "admin.registry.open" }))
  await screen.findByText("admin.registry.firstFlag")
  fireEvent.click(screen.getByLabelText("admin.kyc.flags.verified"))
  fireEvent.click(screen.getByRole("button", { name: "admin.registry.save" }))
  await screen.findByRole("button", { name: new RegExp(lender) })
  expect(screen.queryByRole("dialog")).toBeNull()
})

it("requires the actual registry keeper, including when a Safe is connected", async () => {
  mockRegistryReads([lender], 0n, admin)
  mockSafe.mockReturnValue({
    connected: true,
    safe: { chainId, safeAddress: hooks },
    sdk: {},
  })
  mount(<LenderRegistrySection />)
  await screen.findByText("admin.registry.keeperOnly")
  fireEvent.click(
    await screen.findByRole("button", { name: new RegExp(lender) }),
  )
  const verified = (await screen.findByLabelText(
    "admin.kyc.flags.verified",
  )) as HTMLInputElement
  expect(verified.disabled).toBe(true)
  expect(mockRead).toHaveBeenCalledWith(
    expect.objectContaining({ functionName: "isKeeper", args: [hooks] }),
  )
  expect(mockSend).not.toHaveBeenCalled()
})

it("rechecks keeper access before sending and keeps the edit on revocation", async () => {
  mockRegistryReads([lender])
  mount(<LenderRegistrySection />)
  fireEvent.click(
    await screen.findByRole("button", { name: new RegExp(lender) }),
  )
  const verified = (await screen.findByLabelText(
    "admin.kyc.flags.verified",
  )) as HTMLInputElement
  fireEvent.click(verified)
  mockRegistryReads([lender], 0n, hooks)
  fireEvent.click(screen.getByRole("button", { name: "admin.registry.save" }))
  await screen.findByRole("alert")
  expect(verified.checked).toBe(true)
  expect(mockSend).not.toHaveBeenCalled()
})

function mockAllowanceReads(
  slots: (borrower: Address) => { allowance: number; usedSlots: number },
) {
  mockRpc.mockImplementation(async ({ method, params }) => {
    if (method === "eth_blockNumber") return "0x7"
    expect(method).toBe("eth_call")
    const [call, block] = params
    expect(block).toBe("0x7")
    expect(call.to.toLowerCase()).toBe(factory.toLowerCase())
    const { functionName, args } = decodeFunctionData({
      abi: kycRoleProviderFactoryAbi,
      data: call.data,
    })
    if (functionName !== "borrowerAllowance" && functionName !== "usedSlots")
      throw Error(functionName)
    const current = slots(args[0])
    return numberToHex(
      functionName === "usedSlots" ? current.usedSlots : current.allowance,
      { size: 32 },
    )
  })
}

it("sets an absolute allowance below usage and refreshes it after the receipt", async () => {
  let allowance = 4
  mockAllowanceReads(() => ({ allowance, usedSlots: 2 }))
  mockSend.mockImplementation(async ({ to, data }) => {
    expect(to.toLowerCase()).toBe(factory.toLowerCase())
    expect(
      decodeFunctionData({ abi: kycRoleProviderFactoryAbi, data }),
    ).toEqual({
      functionName: "setBorrowerAllowance",
      args: [lender, 0],
    })
    return "0xabc"
  })
  mockReceipt.mockImplementationOnce(async () => {
    allowance = 0
    return { status: "success" }
  })
  mount(<BorrowerAllowancesSection />)
  const address = screen.getByLabelText("admin.allowances.search")
  fireEvent.change(address, { target: { value: zeroAddress } })
  expect(screen.getByText("common.kyc.invalidAddress")).toBeTruthy()
  expect(mockRpc).not.toHaveBeenCalled()
  fireEvent.change(address, { target: { value: lender } })
  const field = await screen.findByDisplayValue("4")
  const save = screen.getByRole("button", {
    name: "admin.allowances.save",
  }) as HTMLButtonElement
  expect(save.disabled).toBe(true)
  fireEvent.change(field, { target: { value: "4294967295" } })
  expect(save.disabled).toBe(false)
  const invalidTotals = ["4294967296", "-1", "0.5", "1e3", ""]
  invalidTotals.forEach((value) => {
    fireEvent.change(field, { target: { value } })
    expect(save.disabled).toBe(true)
  })
  fireEvent.change(field, { target: { value: "0" } })
  expect(screen.getByText("admin.allowances.belowUsage")).toBeTruthy()
  fireEvent.click(save)
  await screen.findByText("common.kyc.confirmed")
  expect(
    screen.getByText("admin.allowances.current").nextElementSibling
      ?.textContent,
  ).toBe("0")
  expect(
    screen.getByText("admin.allowances.used").nextElementSibling?.textContent,
  ).toBe("2")
  expect(
    screen.getByText("admin.allowances.available").nextElementSibling
      ?.textContent,
  ).toBe("0")
  expect(save.disabled).toBe(true)
  expect(mockSend).toHaveBeenCalledTimes(1)
})

it("clears the previous borrower's draft and retries a failed lookup for the new address", async () => {
  let offline = true
  mockAllowanceReads((borrower) => {
    if (borrower === hooks && offline) throw Error("RPC unavailable")
    return { allowance: borrower === hooks ? 7 : 4, usedSlots: 1 }
  })
  mount(<BorrowerAllowancesSection />)
  const address = screen.getByLabelText("admin.allowances.search")
  fireEvent.change(address, { target: { value: lender } })
  fireEvent.change(await screen.findByDisplayValue("4"), {
    target: { value: "50" },
  })
  fireEvent.change(address, { target: { value: hooks } })
  const retry = await screen.findByRole("button", {
    name: "common.buttons.retry",
  })
  expect(screen.queryByDisplayValue("50")).toBeNull()
  expect(
    screen.queryByRole("button", { name: "admin.allowances.save" }),
  ).toBeNull()
  offline = false
  fireEvent.click(retry)
  await screen.findByDisplayValue("7")
  expect(
    screen.getByText("admin.allowances.available").nextElementSibling
      ?.textContent,
  ).toBe("6")
  expect(mockSend).not.toHaveBeenCalled()
})

it("allows lookup while reserving allowance changes for the factory administrator", async () => {
  mockWallet.mockReturnValue({ address: lender, chainId })
  mockAllowanceReads(() => ({ allowance: 3, usedSlots: 1 }))
  mount(<BorrowerAllowancesSection />)
  fireEvent.change(screen.getByLabelText("admin.allowances.search"), {
    target: { value: lender },
  })
  const field = (await screen.findByDisplayValue("3")) as HTMLInputElement
  expect(field.disabled).toBe(true)
  await screen.findByText("common.kyc.adminOnly")
  expect(mockSend).not.toHaveBeenCalled()
})

it("lists registered wallets and filters every page by name, alias, and partial address without more requests", async () => {
  const firstPage = Array.from({ length: 10 }, (_, i) => ({
    address: `0x${(i + 1).toString(16).padStart(40, "0")}`,
    name: `Aster Desk ${i + 1}`,
  }))
  const unnamed = "0x4444444444444444444444444444444444444444"
  const addresses = [
    ...firstPage.map(({ address }) => address),
    lender,
    hooks,
    unnamed,
  ]
  const profiles = [
    ...firstPage,
    { address: lender, alias: "Zenith", name: "North Harbor LLC" },
    { address: hooks, alias: "Zenith", name: "South Harbor Ltd" },
    { address: admin, name: "Former borrower" },
  ]
  mockRead.mockImplementation(async ({ functionName }) =>
    functionName === "getRegisteredBorrowers" ? addresses : admin,
  )
  mockFetch.mockResolvedValue({ ok: true, json: async () => profiles })
  mockAllowanceReads(() => ({ allowance: 4, usedSlots: 1 }))
  mount(<BorrowerAllowancesSection />)
  await screen.findByRole("button", { name: /Aster Desk 1 / })
  expect(screen.queryByText("Zenith")).toBeNull()
  const search = screen.getByLabelText("admin.allowances.search")
  fireEvent.change(search, { target: { value: "Former borrower" } })
  expect(screen.getByText("admin.allowances.noMatches")).toBeTruthy()
  fireEvent.change(search, { target: { value: "44444444" } })
  expect(screen.getByRole("button", { name: unnamed })).toBeTruthy()
  fireEvent.change(search, { target: { value: "ZENITH" } })
  expect(screen.getAllByRole("button", { name: /Zenith/ })).toHaveLength(2)
  fireEvent.change(search, { target: { value: "  hArBoR north " } })
  const row = screen.getByRole("button", { name: /Zenith North Harbor LLC/ })
  expect(mockRpc).not.toHaveBeenCalled()
  fireEvent.click(row)
  await screen.findByDisplayValue("4")
  expect(screen.getByText("North Harbor LLC")).toBeTruthy()
  expect(screen.getByText(lender)).toBeTruthy()
  fireEvent.change(screen.getByLabelText("admin.allowances.newTotal"), {
    target: { value: "6" },
  })
  fireEvent.click(screen.getByRole("button", { name: "admin.allowances.back" }))
  expect(
    screen.getByRole("button", { name: /Zenith North Harbor LLC/ }),
  ).toBeTruthy()
  expect(screen.queryByDisplayValue("6")).toBeNull()
  expect(mockFetch).toHaveBeenCalledTimes(1)
  expect(mockFetch).toHaveBeenCalledWith(
    `/api/borrower-names?chainId=${chainId}`,
  )
  expect(
    mockRead.mock.calls.filter(
      ([req]) => req.functionName === "getRegisteredBorrowers",
    ),
  ).toHaveLength(1)
})

it("keeps direct address lookup usable when the registered list is unavailable", async () => {
  mockRead.mockImplementation(async ({ functionName }) => {
    if (functionName === "getRegisteredBorrowers")
      throw Error("Directory unavailable")
    return admin
  })
  mockAllowanceReads(() => ({ allowance: 2, usedSlots: 0 }))
  mount(<BorrowerAllowancesSection />)
  await screen.findByText("admin.allowances.directoryError")
  fireEvent.change(screen.getByLabelText("admin.allowances.search"), {
    target: { value: lender },
  })
  await screen.findByDisplayValue("2")
  expect(screen.getByText(lender)).toBeTruthy()
})

it("manages the market's shared policy and distinguishes a zero TTL from absence", async () => {
  let seconds: number | null = null
  mockRead.mockImplementation(async ({ address, functionName, args }) => {
    if (functionName === "isPullProvider") {
      expect(address.toLowerCase()).toBe(openProvider.toLowerCase())
      return true
    }
    expect(address).toBe(hooks)
    if (functionName === "borrower") return admin
    expect(functionName).toBe("getRoleProvider")
    expect(args[0].toLowerCase()).toBe(openProvider.toLowerCase())
    return seconds === null
      ? BigInt(0)
      : BigInt(seconds) * BigInt(2) ** BigInt(224) + BigInt(1)
  })
  mockSend.mockImplementation(
    async ({ to, data }: { to: Address; data: Hex }) => {
      expect(to).toBe(hooks)
      const call = decodeFunctionData({ abi: iOpenTermHooksAbi, data })
      if (call.functionName === "removeRoleProvider") seconds = null
      else if (call.functionName === "addRoleProvider")
        seconds = Number(call.args[1])
      else throw new Error("Unexpected policy call")
      return "0xabc"
    },
  )
  mount(
    <MarketRoleProviders
      policy={{ chainId, address: hooks, roleProviders: [] }}
    />,
  )
  await screen.findByText("borrower.kyc.detached")
  fireEvent.click(
    await screen.findByRole("button", { name: "borrower.kyc.attach" }),
  )
  await screen.findByText("borrower.kyc.attached")
  const input = screen.getByLabelText("borrower.kyc.ttl")
  fireEvent.change(input, { target: { value: "4294967296" } })
  expect(
    (
      screen.getByRole("button", {
        name: "borrower.kyc.updateTtl",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true)
  fireEvent.change(input, { target: { value: "600" } })
  fireEvent.click(
    screen.getByRole("button", { name: "borrower.kyc.updateTtl" }),
  )
  await waitFor(() => expect(seconds).toBe(600))
  await waitFor(() =>
    expect(
      (
        screen.getByRole("button", {
          name: "borrower.kyc.detach",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false),
  )
  fireEvent.click(screen.getByRole("button", { name: "borrower.kyc.detach" }))
  await screen.findByRole("dialog")
  expect(mockSend).toHaveBeenCalledTimes(2)
  fireEvent.click(screen.getByRole("button", { name: "common.buttons.cancel" }))
  expect(mockSend).toHaveBeenCalledTimes(2)
  fireEvent.click(
    await screen.findByRole("button", { name: "borrower.kyc.detach" }),
  )
  fireEvent.click(
    await screen.findByRole("button", { name: "common.buttons.confirm" }),
  )
  await screen.findByText("borrower.kyc.detached")
  expect(mockSend).toHaveBeenCalledTimes(3)
})

it("does not show a KYC deployment on an unsupported network", async () => {
  mockSelected.mockReturnValue({ chainId: SupportedChainId.Mainnet })
  mount(<KycAdminSection />)
  await screen.findByText("admin.kyc.unsupported")
  expect(mockRead).not.toHaveBeenCalled()
})

it.each(["no code", "invalid interface", "explicit push", "pull"])(
  "validates a custom contract before attachment: %s",
  async (kind) => {
    mockBytecode.mockImplementation(async ({ address }) =>
      address === lender && kind === "no code" ? undefined : "0x6000",
    )
    mockRead.mockImplementation(async ({ functionName, address }) => {
      if (functionName === "borrower") return admin
      if (functionName === "getRoleProvider") return BigInt(0)
      if (address === lender && kind === "invalid interface")
        throw Error("invalid response")
      return address !== lender || kind === "pull"
    })
    mount(
      <MarketRoleProviders
        policy={{ chainId, address: hooks, roleProviders: [] }}
      />,
    )
    fireEvent.mouseDown(
      await screen.findByRole("combobox", {
        name: /borrower\.kyc\.selectProvider/,
      }),
    )
    fireEvent.click(screen.getByRole("option", { name: "borrower.kyc.custom" }))
    fireEvent.change(screen.getByLabelText("borrower.kyc.provider"), {
      target: { value: lender },
    })
    const attach = screen.getByRole("button", {
      name: "borrower.kyc.attach",
    }) as HTMLButtonElement
    if (kind === "no code" || kind === "invalid interface") {
      await screen.findByRole("alert")
      expect(attach.disabled).toBe(true)
      expect(mockSend).not.toHaveBeenCalled()
      return
    }
    await screen.findByText("borrower.kyc.detached")
    if (kind === "explicit push") {
      expect(attach.disabled).toBe(true)
      expect(screen.getByText("borrower.kyc.pushNotice")).toBeTruthy()
      const ttl = screen.getByLabelText("borrower.kyc.ttl")
      fireEvent.change(ttl, { target: { value: "0" } })
      expect(attach.disabled).toBe(false)
      fireEvent.change(ttl, { target: { value: "60" } })
    }
    fireEvent.click(attach)
    await waitFor(() => expect(mockSend).toHaveBeenCalledTimes(1))
    const tx = mockSend.mock.calls[0][0]
    expect(tx.to).toBe(hooks)
    expect(
      decodeFunctionData({ abi: iOpenTermHooksAbi, data: tx.data }),
    ).toEqual({
      functionName: "addRoleProvider",
      args: [lender, kind === "explicit push" ? 60 : 0],
    })
  },
)
