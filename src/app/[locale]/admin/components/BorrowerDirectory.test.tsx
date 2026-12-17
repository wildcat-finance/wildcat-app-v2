/* eslint-disable import/no-extraneous-dependencies */
import { fireEvent, render, screen, within } from "@testing-library/react"

import { BorrowerDirectory } from "./BorrowerDirectory"

// jsdom's CSS parser predates container queries. Layout is checked in a browser.
jest.mock("../style", () => ({
  directoryStyle: {},
  detailStyle: {},
  dialogStyle: {},
}))

jest.mock("@/assets/icons/check_icon.svg", () => () => null)
jest.mock("@/assets/icons/clock_icon.svg", () => () => null)
jest.mock("@/assets/icons/downArrow_icon.svg", () => () => null)
jest.mock("@/assets/icons/plus_icon.svg", () => () => null)
jest.mock("@/assets/icons/search_icon.svg", () => () => null)
jest.mock("@/assets/icons/stack_icon.svg", () => () => null)
jest.mock("@/components/LinkComponent", () => ({ LinkGroup: () => null }))
jest.mock("@/hooks/useBlockExplorer", () => ({
  useBlockExplorer: () => ({ getAddressUrl: () => "" }),
}))

const sepolia = { name: "Sepolia", chainId: 11155111, isTestnet: true }
let mockNetwork = sepolia
const wallet = (digit: string) => `0x${digit.repeat(40)}`
const signed = {
  address: wallet("a"),
  chainId: 11155111,
  name: "Northline",
  registeredOnChain: false,
  timeInvited: "2026-11-01T09:00:00Z",
  timeSigned: "2026-12-01T09:00:00Z",
}
const unsigned = {
  ...signed,
  name: "Borrower 1",
  address: wallet("b"),
  timeSigned: undefined,
  registeredOnChain: true,
}
const registered = {
  ...signed,
  name: "Kepler",
  address: wallet("c"),
  registeredOnChain: true,
  timeInvited: undefined,
  timeSigned: "2026-10-20T09:00:00Z",
}
const mockInvitations = jest.fn()
const mockProfiles = jest.fn()
const mockRegister = jest.fn()
const mockCancel = jest.fn()
const mockUpdate = jest.fn()
const mockInvite = jest.fn()
const mockProfile = {
  ...registered,
  alias: "KTP",
  jurisdiction: "US-DE",
  entityKind: "HZEH",
  physicalAddress: "41 Birch Road",
}

jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: () => mockNetwork,
}))
jest.mock("../hooks/useAllBorrowerInvitations", () => ({
  useAllBorrowerInvitations: () => mockInvitations(),
}))
jest.mock("../hooks/useAllBorrowerProfiles", () => ({
  useAllBorrowerProfiles: () => mockProfiles(),
}))
jest.mock("@/app/[locale]/borrower/hooks/useBorrowerNames", () => ({
  useBorrowerNames: () => ({ data: [mockProfile] }),
}))
jest.mock("../hooks/useRegisterTestnetBorrower", () => ({
  useRegisterTestnetBorrower: () => ({ mutate: mockRegister }),
}))
jest.mock("../hooks/useCancelInvite", () => ({
  useCancelInvite: () => ({ mutate: mockCancel }),
}))
jest.mock("../hooks/useInviteBorrower", () => ({
  useInviteBorrower: () => ({ mutate: mockInvite, reset: jest.fn() }),
}))
jest.mock(
  "@/app/[locale]/borrower/profile/edit/hooks/useUpdateBorrowerProfile",
  () => ({
    useUpdateBorrowerProfile: () => ({ mutate: mockUpdate, reset: jest.fn() }),
  }),
)
jest.mock(
  "@/app/[locale]/borrower/profile/hooks/useGetBorrowerProfile",
  () => ({
    useGetBorrowerProfile: (address?: string) => ({
      data: address === mockProfile.address ? mockProfile : undefined,
    }),
    useInvalidateBorrowerProfile: () => jest.fn(),
  }),
)
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

const button = (name: RegExp | string) => screen.getByRole("button", { name })
const click = (name: RegExp | string) => fireEvent.click(button(name))
const search = (value: string) =>
  fireEvent.change(screen.getByRole("searchbox"), { target: { value } })

beforeEach(() => {
  jest.clearAllMocks()
  mockNetwork = sepolia
  mockInvitations.mockReturnValue({ data: [signed, unsigned] })
  mockProfiles.mockReturnValue({ data: [registered] })
})

it("searches across stages, then restores the filter and distinguishes unsigned onchain wallets", () => {
  render(<BorrowerDirectory />)
  click(/Awaiting signature 1/)
  expect(screen.queryByText(/onchain/i)).toBeNull()
  click(/Details for Borrower/)
  expect(screen.getByText("Registered onchain")).toBeTruthy()
  expect(screen.queryByRole("button", { name: /Register on/ })).toBeNull()
  search(" ktp ")
  expect(button(/Edit profile Kepler/)).toBeTruthy()
  search("0xAAAA...AAAA")
  expect(button(/Register Northline/)).toBeTruthy()
  search("")
  expect(button(/Awaiting signature 1/).getAttribute("aria-pressed")).toBe(
    "true",
  )
})

it("finds a signed borrower by either their invitation name or their current name", () => {
  mockInvitations.mockReturnValue({
    data: [{ ...signed, address: mockProfile.address, name: "Original name" }],
  })
  mockProfiles.mockReturnValue({ data: [] })
  render(<BorrowerDirectory />)
  search("Original name")
  click(/Details for Kepler/)
  expect(screen.getByText("Invitation details")).toBeTruthy()
  expect(screen.getByText("Original name")).toBeTruthy()
  search("Kepler")
  expect(button(/Register Kepler/)).toBeTruthy()
})

it("keeps undated records last and collapses a polling overlap into a single registered wallet", () => {
  mockInvitations.mockReturnValue({
    data: [
      signed,
      unsigned,
      { ...signed, address: wallet("C") },
      { ...signed, chainId: 1, address: wallet("d") },
    ],
  })
  render(<BorrowerDirectory />)
  const order = () =>
    screen
      .getAllByRole("button", { name: /Details for/ })
      .map((b) => b.getAttribute("aria-label")?.split(" ")[2])
  click("Last signed")
  expect(order()).toEqual(["Kepler", "Northline", "Borrower"])
  click("Last signed")
  expect(order()).toEqual(["Northline", "Kepler", "Borrower"])
  expect(button(/Edit profile Kepler/)).toBeTruthy()
})

it("pages through all matches and resets to the first page when searching", () => {
  mockInvitations.mockReturnValue({
    data: Array.from({ length: 30 }, (_, i) => ({
      ...signed,
      name: `Name ${i}`,
      address: `0x${i.toString(16).padStart(40, "0")}`,
    })),
  })
  render(<BorrowerDirectory />)
  expect(screen.getAllByRole("button", { name: /Details for/ })).toHaveLength(
    15,
  )
  click("Next page")
  expect(screen.getByText("16–30 of 31")).toBeTruthy()
  search("Kepler")
  expect(screen.getByText("1–1 of 1")).toBeTruthy()
})

it("only sends the selected signed wallet to the testnet hook after confirmation", () => {
  render(<BorrowerDirectory />)
  click(/Register Northline/)
  expect(screen.getByText(/^Confirm in your wallet.*Sepolia\.$/)).toBeTruthy()
  expect(mockRegister).not.toHaveBeenCalled()
  click("Register on Sepolia")
  expect(mockRegister).toHaveBeenCalledWith(signed.address, expect.anything())
})

it("shows the mainnet handoff without a wallet transaction", () => {
  mockNetwork = { name: "Ethereum Mainnet", chainId: 1, isTestnet: false }
  mockInvitations.mockReturnValue({ data: [{ ...signed, chainId: 1 }] })
  render(<BorrowerDirectory />)
  click(/Review Northline/)
  click("Registration details")
  expect(screen.getByText(/Northline · Ethereum Mainnet/)).toBeTruthy()
  expect(
    within(screen.getByRole("dialog")).getByText(/outside the app/),
  ).toBeTruthy()
  click("Done")
  expect(mockRegister).not.toHaveBeenCalled()
})

it("warns about signed cancellation and prevents acting on a stale invitation after polling", () => {
  const { rerender } = render(<BorrowerDirectory />)
  click(/Details for Northline/)
  click("Cancel invitation")
  expect(
    screen.getByText(/borrower profile from Wildcat’s database/),
  ).toBeTruthy()
  expect(
    screen.getByText(/signatures and refusals for all versions/),
  ).toBeTruthy()
  mockInvitations.mockReturnValue({ data: [unsigned] })
  rerender(<BorrowerDirectory />)
  click("Delete signed records")
  expect(mockCancel).not.toHaveBeenCalled()
  expect(screen.getByRole("alert").textContent).toMatch(/status changed/)
})

it("reviews only changed fields and keeps the registered wallet fixed", () => {
  render(<BorrowerDirectory />)
  click(/Edit profile Kepler/)
  fireEvent.change(screen.getByRole("textbox", { name: "Alias" }), {
    target: { value: "New alias" },
  })
  click("Review changes")
  expect(mockUpdate).not.toHaveBeenCalled()
  expect(screen.getByText("KTP")).toBeTruthy()
  click("Save profile")
  expect(mockUpdate).toHaveBeenCalledWith(
    {
      address: registered.address,
      chainId: registered.chainId,
      alias: "New alias",
    },
    expect.anything(),
  )
})

it("shows all invitation requirements upfront and reviews the codes used by the existing invitation hook", () => {
  render(<BorrowerDirectory />)
  click("Invite borrower")
  const enter = (name: RegExp, value: string) =>
    fireEvent.change(screen.getByRole("textbox", { name }), {
      target: { value },
    })
  const choose = (name: RegExp, value: string) => {
    fireEvent.change(screen.getByRole("combobox", { name }), {
      target: { value },
    })
    fireEvent.click(screen.getByRole("option", { name: value }))
  }
  enter(/Legal name/, "Sample Holdings")
  enter(/Wallet address/, "invalid")
  expect(button("Review invitation").hasAttribute("disabled")).toBe(true)
  enter(/Wallet address/, wallet("e"))
  choose(/country\.title/, "United States of America")
  choose(/jurisdiction\.title/, "Delaware")
  choose(/entityKind\.title/, "Limited Liability Company")
  enter(/Physical address/, "14 Birch Road")
  click("Review invitation")
  expect(mockInvite).not.toHaveBeenCalled()
  click("Create invitation")
  expect(mockInvite).toHaveBeenCalledWith(
    {
      chainId: 11155111,
      address: wallet("e"),
      name: "Sample Holdings",
      jurisdiction: "US-DE",
      entityKind: "HZEH",
      physicalAddress: "14 Birch Road",
    },
    expect.anything(),
  )
})

it("cancels an unsigned invitation only after confirmation and explains that onchain registration is unchanged", () => {
  render(<BorrowerDirectory />)
  click(/Review Borrower 1/)
  click("Cancel invitation")
  expect(screen.getByText(/will stay registered onchain/)).toBeTruthy()
  expect(mockCancel).not.toHaveBeenCalled()
  click("Delete invitation")
  expect(mockCancel).toHaveBeenCalledWith(unsigned.address, expect.anything())
})
