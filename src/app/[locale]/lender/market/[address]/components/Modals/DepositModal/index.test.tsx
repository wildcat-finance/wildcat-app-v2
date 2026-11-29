/* eslint-disable import/no-extraneous-dependencies */
// Real modal, numeric input, SDK amounts and transaction hooks; simulated wallet/RPC I/O.
import React from "react"

import { ThemeProvider } from "@mui/material"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import "@testing-library/jest-dom"
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import {
  Market,
  MarketAccount,
  MarketVersion,
  HooksKind,
  Signer,
  Token,
} from "@wildcatfi/wildcat-sdk"
import { BigNumber, utils } from "ethers"

import { DepositModal } from "@/app/[locale]/lender/market/[address]/components/Modals/DepositModal"
import { theme } from "@/theme/theme"

import { useDeposit } from "../../../hooks/useDeposit"

// jsdom has no ResizeObserver; the modal measures its form height with one.
globalThis.ResizeObserver ??= function ResizeObserverStub() {
  return { observe() {}, unobserve() {}, disconnect() {} }
} as unknown as typeof ResizeObserver

const mockAddress = "0x0000000000000000000000000000000000000011"
const mockReceipts = new Map<string, { status: string }>()
let approveTx: jest.Mock
const tokenInterface = new utils.Interface([
  "function approve(address spender, uint256 amount)",
])
let exactDepositTx: jest.Mock
let cappedDepositTx: jest.Mock
const marketInterface = new utils.Interface([
  "function deposit(uint256 amount)",
  "function depositUpTo(uint256 amount)",
])

const mockSigner = {
  _isSigner: true,
  chainId: 1,
  getAddress: jest.fn(async () => mockAddress),
  call: jest.fn(),
  sendTransaction: async ({ data }: { data: string }) => {
    if (data.slice(0, 10) === tokenInterface.getSighash("approve")) {
      const [spender, amount] = tokenInterface.decodeFunctionData(
        "approve",
        data,
      )
      return { hash: await approveTx(spender, amount) }
    }
    const { name, args } = marketInterface.parseTransaction({ data })
    return name === "deposit"
      ? exactDepositTx(args.amount.toBigInt())
      : cappedDepositTx(args.amount.toBigInt())
  },
  provider: {
    waitForTransaction: async () => ({ status: "success" }),
    request: async ({
      method,
      params,
    }: {
      method: string
      params: unknown[]
    }) =>
      method === "eth_getTransactionReceipt"
        ? mockReceipts.get(String(params[0])) ?? null
        : null,
  },
}
let mockConnectedAddress = mockAddress
let mockMobile = false
let mockSafeConnected = false
const mockSafeSend = jest.fn()
const mockSafeStatus = jest.fn(async () => ({
  txStatus: "SUCCESS",
  txHash: "0xsafe" as string | null,
}))

jest.mock("viem", () => ({
  ...jest.requireActual("viem"),
  getAddress: (value: string) => value,
  isAddress: (value: string) => /^0x[0-9a-f]{40}$/i.test(value),
}))
jest.mock("@/assets/icons/arrowLeft_icon.svg", () => () => null)
jest.mock("@/assets/icons/cross_icon.svg", () => () => null)
jest.mock("@/assets/icons/check_icon.svg", () => () => null)
jest.mock("@/assets/icons/link_icon.svg", () => () => null)
jest.mock("@/assets/icons/circledCrossRed_icon.svg", () => () => null)
jest.mock("@/assets/icons/clock_icon.svg", () => () => null)
jest.mock("@/assets/icons/circledAlert_icon.svg", () => () => null)
jest.mock("wagmi", () => ({
  useAccount: () => ({ address: mockConnectedAddress }),
}))
jest.mock("@/hooks/useScreenedSafeAppsSDK", () => ({
  useScreenedSafeAppsSDK: () => ({
    connected: mockSafeConnected,
    safe: { chainId: 1, safeAddress: mockAddress },
    sdk: {
      txs: {
        send: (...args: unknown[]) => mockSafeSend(...args),
        getBySafeTxHash: mockSafeStatus,
      },
      eth: {
        getTransactionReceipt: async () => ({
          transactionHash: "0xsafe",
          status: "0x1",
        }),
      },
    },
  }),
}))
jest.mock("@/hooks/useEthersSigner", () => ({
  useEthersSigner: () => mockSigner,
}))
jest.mock("@/hooks/useCurrentNetwork", () => ({
  useCurrentNetwork: () => ({ targetChainId: 1 }),
}))
jest.mock("@/hooks/useNetworkGate", () => ({
  useNetworkGate: () => ({
    touGateState: "unblocked",
    isWrongNetwork: false,
    isSelectionMismatch: false,
  }),
}))
jest.mock("@/hooks/useDepositAgreementGate", () => ({
  useDepositAgreementGate: () => ({ state: "satisfied" }),
}))
jest.mock("@/hooks/useMobileResolution", () => ({
  useMobileResolution: () => mockMobile,
}))
jest.mock("@/hooks/useBlockExplorer", () => ({
  useBlockExplorer: () => ({
    getTxUrl: () => "#tx",
    getAddressUrl: () => "#address",
  }),
}))
jest.mock("@/app/[locale]/lender/profile/hooks/useGetBorrowerProfile", () => ({
  useGetBorrowerProfile: () => ({ data: { name: "Test Borrower" } }),
}))
jest.mock("@/components/Toasts", () => ({
  toastRequest: (promise: Promise<unknown>) => promise,
  toastError: jest.fn(),
}))
jest.mock("@/components/TooltipButton", () => ({ TooltipButton: () => null }))
jest.mock("@/components/LinkComponent", () => ({ LinkGroup: () => null }))
jest.mock(
  "@/app/[locale]/lender/market/[address]/components/Modals/NonMlaAcknowledgementModal",
  () => ({ NonMlaAcknowledgementModal: () => null }),
)
jest.mock(
  "@/app/[locale]/borrower/market/[address]/components/Modals/FinalModals/LoadingModal",
  () => ({ LoadingModal: () => <div>Pending transaction</div> }),
)
jest.mock(
  "@/app/[locale]/borrower/market/[address]/components/Modals/FinalModals/SuccessModal",
  () => ({
    SuccessModal: ({ onClose }: { onClose: () => void }) => (
      <button onClick={onClose}>Success close</button>
    ),
  }),
)
jest.mock("react-i18next", () => {
  const translations: Record<string, string> = {
    "marketDetails.lender.transactions.deposit.button": "Deposit",
    "common.buttons.tryAgain": "Try again",
    "common.buttons.max": "Max",
    "common.buttons.approve": "Approve",
  }
  const t = (key: string) => translations[key] || key
  return {
    useTranslation: () => ({ t }),
    Trans: ({ i18nKey }: { i18nKey: string }) => t(i18nKey),
  }
})

let client: QueryClient
let token: Token
let market: Market
let account: MarketAccount
let depositTx: jest.Mock

let rerender: () => void
let defaultStatusUnknown = false

function setup({
  decimals = 6,
  maximum = "100.123456",
  balance = "1000",
  allowance = "1000",
  mobile = false,
  safe = false,
} = {}) {
  mockMobile = mobile
  mockSafeConnected = safe
  token = new Token(
    1,
    "0x0000000000000000000000000000000000000022",
    "Test token",
    "TEST",
    decimals,
    false,
    mockSigner as unknown as Signer,
  )
  mockReceipts.clear()
  approveTx = jest.fn(async (_spender, raw) => {
    account.underlyingApproval = BigInt(raw.toString())
    mockReceipts.set("0xapprove", { status: "0x1" })
    return "0xapprove"
  })
  jest
    .spyOn(token, "allowance")
    .mockImplementation(async () => token.getAmount(account.underlyingApproval))
  Reflect.set(token, "_contract", {
    allowance: async () => account.underlyingApproval,
    interface: tokenInterface,
  })
  market = new Market({
    provider: mockSigner,
    chainId: 1,
    version: MarketVersion.V2,
    marketToken: {
      address: "0x0000000000000000000000000000000000000033",
      name: "Test market",
      symbol: "wmTEST",
      decimals,
    },
    borrower: "0x0000000000000000000000000000000000000044",
    underlyingToken: token,
    maxTotalSupply: token.parseAmount(maximum),
    totalSupply: token.getAmount(0),
    annualInterestBips: 1000,
    isClosed: false,
    hooksConfig: {
      kind: HooksKind.OpenTerm,
      flags: { useOnDeposit: false },
      minimumDeposit: token.getAmount(0),
    },
  } as unknown as ConstructorParameters<typeof Market>[0])
  jest.spyOn(market, "update").mockResolvedValue(undefined)
  depositTx = jest.fn(async () => ({
    hash: "0xdeposit",
    wait: async () => ({ status: 1 }),
  }))
  exactDepositTx = jest.fn((raw: BigNumber) => depositTx(raw))
  cappedDepositTx = jest.fn((raw: BigNumber) => depositTx(raw))
  Reflect.set(market, "_contract", {
    deposit: exactDepositTx,
    depositUpTo: cappedDepositTx,
    interface: marketInterface,
  })
  account = new MarketAccount({
    market,
    account: mockAddress,
    underlyingBalance: token.parseAmount(balance),
    underlyingApproval: token.parseAmount(allowance).raw,
  } as unknown as ConstructorParameters<typeof MarketAccount>[0])
  jest.spyOn(account, "update").mockResolvedValue(undefined)
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
}
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={client}>
    <ThemeProvider theme={theme}>{children}</ThemeProvider>
  </QueryClientProvider>
)
async function mount(
  options: Parameters<typeof setup>[0] = {},
  warning: "clear" | "default" = "clear",
) {
  setup(options)
  const tree = () => (
    <DepositModal
      marketAccount={account}
      isMobileOpen={mockMobile}
      setIsMobileOpen={() => undefined}
      borrowerPenaltyWarningState={warning}
      refreshBorrowerPenaltyWarning={async () => warning}
      isDefaultStatusUnknown={defaultStatusUnknown}
    />
  )
  const rendered = render(tree(), { wrapper })
  rerender = () => rendered.rerender(tree())
  if (!mockMobile)
    fireEvent.click(screen.getByRole("button", { name: "Deposit" }))
  await screen.findByRole(warning === "default" ? "checkbox" : "textbox")
}
const max = () => fireEvent.click(screen.getByRole("button", { name: "Max" }))
const input = () => screen.getByRole("textbox") as HTMLInputElement
const submit = () =>
  fireEvent.click(
    mockMobile
      ? screen.getByRole("button", { name: "Deposit" })
      : within(screen.getByRole("dialog")).getByRole("button", {
          name: "Deposit",
        }),
  )
const setMaximum = (value: string) => {
  market.maxTotalSupply = token.parseAmount(value)
  rerender()
}
const drain = async () => {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 20)
    })
  })
}

afterEach(() => {
  cleanup()
  client?.clear()
  jest.clearAllMocks()
  mockMobile = false
  mockSafeConnected = false
  mockConnectedAddress = mockAddress
  defaultStatusUnknown = false
  mockSigner.getAddress.mockReset().mockResolvedValue(mockAddress)
})

it.each([false, true])(
  "requires acknowledgement of a borrower's other defaulted market (mobile=%s)",
  async (mobile) => {
    await mount({ mobile }, "default")
    expect(
      screen.getByText("marketDetails.defaults.borrowerNotice.title"),
    ).toBeVisible()
    const proceed = screen.getByRole("button", {
      name: "marketDetails.lender.modals.deposit.gate.button",
    })
    expect(proceed).toBeDisabled()
    fireEvent.click(screen.getByRole("checkbox"))
    fireEvent.click(proceed)
    await screen.findByRole("textbox")
    expect(depositTx).not.toHaveBeenCalled()
  },
)

it.each([false, true])(
  "blocks an open deposit until default status recovers (mobile=%s)",
  async (mobile) => {
    await mount({ mobile })
    max()
    const amountInput = input()
    defaultStatusUnknown = true
    rerender()
    expect(input()).toBe(amountInput)
    expect(input().value).toBe("100.12345")
    const depositButton = mockMobile
      ? screen.getByRole("button", { name: "Deposit" })
      : within(screen.getByRole("dialog")).getByRole("button", {
          name: "Deposit",
        })
    expect(depositButton).toBeDisabled()
    submit()
    expect(depositTx).not.toHaveBeenCalled()

    defaultStatusUnknown = false
    rerender()
    expect(input()).toBe(amountInput)
    expect(input().value).toBe("100.12345")
    expect(depositButton).toBeEnabled()
    submit()
    await waitFor(() => expect(depositTx).toHaveBeenCalledTimes(1))
  },
)

it.each([false, true])(
  "submits the precise Max through depositUpTo (mobile=%s)",
  async (mobile) => {
    await mount({ mobile })
    max()
    expect(input().value).toBe("100.12345")
    submit()
    await waitFor(() => expect(depositTx).toHaveBeenCalledTimes(1))
    expect(depositTx.mock.calls[0][0].toString()).toBe("100123456")
    expect(cappedDepositTx).toHaveBeenCalledTimes(1)
    expect(exactDepositTx).not.toHaveBeenCalled()
  },
)
it("clears the exact fill on manual edits and stops following the maximum", async () => {
  await mount()
  max()
  fireEvent.change(input(), { target: { value: "5.5" } })
  setMaximum("200")
  expect(input().value).toBe("5.5")
  submit()
  await waitFor(() => expect(depositTx).toHaveBeenCalledTimes(1))
  expect(depositTx.mock.calls[0][0].toString()).toBe("5500000")
  expect(exactDepositTx).toHaveBeenCalledTimes(1)
  expect(cappedDepositTx).not.toHaveBeenCalled()
})
it("tracks changes below display precision", async () => {
  await mount()
  max()
  setMaximum("100.123455")
  expect(input().value).toBe("100.12345")
  submit()
  await waitFor(() => expect(depositTx).toHaveBeenCalledTimes(1))
  expect(depositTx.mock.calls[0][0].toString()).toBe("100123455")
})
it("limits Max to the wallet balance", async () => {
  await mount({ balance: "2.123456" })
  max()
  submit()
  await waitFor(() => expect(depositTx).toHaveBeenCalledTimes(1))
  expect(depositTx.mock.calls[0][0].toString()).toBe("2123456")
})
it("sends the same exact value in the Safe approval/deposit batch", async () => {
  mockSafeSend.mockResolvedValueOnce({ safeTxHash: "0xsafe" })
  await mount({ safe: true, allowance: "0" })
  max()
  submit()
  await waitFor(() => expect(mockSafeSend).toHaveBeenCalledTimes(1))
  const { txs } = mockSafeSend.mock.calls[0][0]
  expect(tokenInterface.parseTransaction(txs[0]).args[1].toString()).toBe(
    "100123456",
  )
  const depositCall = marketInterface.parseTransaction(txs[1])
  expect(depositCall.name).toBe("depositUpTo")
  expect(depositCall.args[0].toString()).toBe("100123456")
})
it("freezes the chosen amount while approving and synchronizes after approval", async () => {
  await mount({ allowance: "0" })
  max()
  let finish: () => void = () => undefined
  approveTx.mockImplementationOnce(async () => {
    finish = () => {
      account.underlyingApproval = token.parseAmount("100.123456").raw
      mockReceipts.set("0xapprove", { status: "0x1" })
    }
    return "0xapprove"
  })
  fireEvent.click(screen.getByRole("button", { name: "Approve" }))
  await waitFor(() => expect(approveTx).toHaveBeenCalledTimes(1))
  setMaximum("50.123456")
  expect(input().value).toBe("100.12345")
  expect(screen.getByRole("button", { name: "Max" })).toBeDisabled()
  await act(async () => finish())
  await waitFor(() => expect(input().value).toBe("50.12345"), {
    timeout: 3000,
  })
})
it("blocks a Max value below the minimum deposit", async () => {
  await mount()
  market.hooksConfig!.minimumDeposit = token.parseAmount("200")
  rerender()
  max()
  await drain()
  expect(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Deposit" }),
  ).toBeDisabled()
})
it.each([false, true])(
  "does not change the amount behind a hidden error screen before retry (mobile=%s)",
  async (mobile) => {
    await mount({ maximum: "100", mobile })
    max()
    depositTx.mockRejectedValueOnce(new Error("User rejected transaction"))
    submit()
    await screen.findByRole("button", { name: "Try again" })
    setMaximum("200")
    await drain()
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    await waitFor(() => expect(depositTx).toHaveBeenCalledTimes(2))
    expect(depositTx.mock.calls[0][0].toString()).toBe("100000000")
    expect(depositTx.mock.calls[1][0].toString()).toBe("100000000")
    await screen.findByText("marketDetails.borrower.modals.success.title")
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
  },
)
it.each([0, 2, 8, 18])(
  "keeps Max parser-safe with %s token decimals",
  async (decimals) => {
    const value = decimals === 0 ? "1234" : `1234.${"1".repeat(decimals)}`
    await mount({
      decimals,
      maximum: value,
      balance: "10000",
      allowance: "10000",
    })
    max()
    submit()
    await waitFor(() => expect(depositTx).toHaveBeenCalledTimes(1))
    expect(depositTx.mock.calls[0][0].toString()).toBe(
      token.parseAmount(value).raw.toString(),
    )
  },
)
it("clears a standing Max when available capacity becomes zero", async () => {
  await mount()
  max()
  setMaximum("0")
  expect(input().value).toBe("")
  expect(screen.queryByRole("button", { name: "Max" })).toBeNull()
  expect(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Deposit" }),
  ).toBeDisabled()
})
it("reopening the modal clears the standing Max", async () => {
  await mount()
  max()
  fireEvent.keyDown(screen.getByRole("dialog"), {
    key: "Escape",
    code: "Escape",
  })
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  fireEvent.click(screen.getByRole("button", { name: "Deposit" }))
  await screen.findByRole("textbox")
  expect(input().value).toBe("")
})
it("preserves the old retry amount after a manually entered deposit fails", async () => {
  await mount({ maximum: "100" })
  fireEvent.change(input(), { target: { value: "100" } })
  depositTx.mockRejectedValueOnce(new Error("User rejected transaction"))
  submit()
  await screen.findByRole("button", { name: "Try again" })
  setMaximum("200")
  await drain()
  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  await waitFor(() => expect(depositTx).toHaveBeenCalledTimes(2))
  expect(depositTx.mock.calls[1][0].toString()).toBe("100000000")
})

it("keeps the original retry bound when capacity increases during the failed attempt", async () => {
  await mount({ maximum: "100" })
  max()
  let fail: (error: Error) => void = () => undefined
  depositTx.mockReturnValueOnce(
    new Promise((_, reject) => {
      fail = reject
    }),
  )
  submit()
  await waitFor(() => expect(depositTx).toHaveBeenCalledTimes(1))
  setMaximum("200")
  await act(async () => fail(new Error("Transaction rejected")))
  await screen.findByRole("button", { name: "Try again" })
  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  await waitFor(() => expect(depositTx).toHaveBeenCalledTimes(2))
  expect(cappedDepositTx.mock.calls[1][0].toString()).toBe("100000000")
})

it.each(["account", "market"])(
  "invalidates the retry when the %s changes",
  async (change) => {
    await mount({ maximum: "100" })
    max()
    depositTx.mockRejectedValueOnce(new Error("Transaction rejected"))
    submit()
    await screen.findByRole("button", { name: "Try again" })
    if (change === "account")
      mockConnectedAddress = "0x0000000000000000000000000000000000000055"
    else market.address = "0x0000000000000000000000000000000000000066"
    rerender()
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull(),
    )
    expect(depositTx).toHaveBeenCalledTimes(1)
  },
)

it("uses depositUpTo for a Safe with sufficient allowance", async () => {
  mockSafeSend.mockResolvedValueOnce({ safeTxHash: "0xsafe" })
  await mount({ safe: true })
  max()
  submit()
  await waitFor(() => expect(mockSafeSend).toHaveBeenCalledTimes(1))
  const [{ txs }] = mockSafeSend.mock.calls[0]
  expect(txs).toHaveLength(1)
  expect(marketInterface.parseTransaction(txs[0]).name).toBe("depositUpTo")
})

it("keeps a manually entered Safe deposit exact", async () => {
  mockSafeSend.mockResolvedValueOnce({ safeTxHash: "0xsafe" })
  await mount({ safe: true, allowance: "0" })
  fireEvent.change(input(), { target: { value: "5" } })
  submit()
  await waitFor(() => expect(mockSafeSend).toHaveBeenCalledTimes(1))
  const { txs } = mockSafeSend.mock.calls[0][0]
  expect(marketInterface.parseTransaction(txs[1]).name).toBe("deposit")
})

it("offers retry when the Safe cancels an approval and deposit", async () => {
  mockSafeSend.mockResolvedValueOnce({ safeTxHash: "0xsafe" })
  mockSafeStatus.mockResolvedValueOnce({ txStatus: "CANCELLED", txHash: null })
  await mount({ safe: true, allowance: "0" })
  max()
  submit()
  expect(await screen.findByRole("button", { name: "Try again" })).toBeEnabled()
  expect(mockSafeSend).toHaveBeenCalledTimes(1)
})

it("resets a USDT-like Safe allowance before approving the capped amount", async () => {
  mockSafeSend.mockResolvedValueOnce({ safeTxHash: "0xsafe" })
  await mount({ safe: true, allowance: "1" })
  token.address = "0xdac17f958d2ee523a2206206994597c13d831ec7"
  max()
  submit()
  await waitFor(() => expect(mockSafeSend).toHaveBeenCalledTimes(1))
  const { txs } = mockSafeSend.mock.calls[0][0]
  expect(txs).toHaveLength(3)
  expect(tokenInterface.parseTransaction(txs[0]).args[1].isZero()).toBe(true)
  expect(tokenInterface.parseTransaction(txs[1]).args[1].toString()).toBe(
    "100123456",
  )
  expect(marketInterface.parseTransaction(txs[2]).name).toBe("depositUpTo")
})

it.each(["capacity", "balance"])(
  "reduces a captured Max to the current %s before sending",
  async (limit) => {
    setup({ maximum: "100" })
    const { result } = renderHook(() => useDeposit(account, () => undefined), {
      wrapper,
    })
    const request = {
      amount: token.parseAmount("100"),
      mode: "maximum" as const,
    }
    if (limit === "capacity") market.maxTotalSupply = token.parseAmount("50")
    else account.underlyingBalance = token.parseAmount("50")
    await act(async () => {
      await result.current.mutateAsync(request)
    })
    expect(cappedDepositTx.mock.calls[0][0].toString()).toBe("50000000")
  },
)

it.each(["zero", "minimum"])(
  "rejects a Safe Max reduced below the %s limit before proposing approval",
  async (limit) => {
    setup({ maximum: "100", allowance: "0", safe: true })
    const { result } = renderHook(() => useDeposit(account, () => undefined), {
      wrapper,
    })
    const request = {
      amount: token.parseAmount("100"),
      mode: "maximum" as const,
    }
    market.maxTotalSupply = token.parseAmount(limit === "zero" ? "0" : "40")
    market.hooksConfig!.minimumDeposit = token.parseAmount("50")
    await act(async () => {
      await expect(result.current.mutateAsync(request)).rejects.toThrow(
        limit === "zero" ? "No amount available" : "below the market minimum",
      )
    })
    expect(mockSafeSend).not.toHaveBeenCalled()
    expect(depositTx).not.toHaveBeenCalled()
  },
)

it("retains the transaction signer check on the direct capped-deposit path", async () => {
  setup()
  Reflect.set(market, "_provider", {
    ...mockSigner,
    getAddress: async () => "0x0000000000000000000000000000000000000055",
  })
  const { result } = renderHook(() => useDeposit(account, () => undefined), {
    wrapper,
  })
  await act(async () => {
    await expect(
      result.current.mutateAsync({
        amount: token.parseAmount("100"),
        mode: "maximum",
      }),
    ).rejects.toThrow("Market signer does not match")
  })
  expect(depositTx).not.toHaveBeenCalled()
})

it("rejects a captured amount for a different asset", async () => {
  setup()
  const other = new Token(
    1,
    "0x0000000000000000000000000000000000000077",
    "Other",
    "OTHER",
    18,
    false,
    mockSigner as unknown as Signer,
  )
  const { result } = renderHook(() => useDeposit(account, () => undefined), {
    wrapper,
  })
  await act(async () => {
    await expect(
      result.current.mutateAsync({
        amount: other.parseAmount("100"),
        mode: "maximum",
      }),
    ).rejects.toThrow("Deposit asset does not match")
  })
  expect(depositTx).not.toHaveBeenCalled()
})
