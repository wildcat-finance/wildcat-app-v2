/* eslint-disable import/no-extraneous-dependencies */
import { fireEvent, render, screen } from "@testing-library/react"

import type { ServiceAgreementPartyInput } from "@/app/api/service-agreement/interface"
import { useNetworkGate } from "@/hooks/useNetworkGate"

import { ToUReacceptanceModal } from "."

const mockPush = jest.fn()
const mockDispatch = jest.fn()
let mockForcedOpen = true
let mockIsRegisteredBorrower: boolean | undefined
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => "/lender",
}))
jest.mock("wagmi", () => ({ useAccount: () => ({ address: "0x1234" }) }))
jest.mock("@/hooks/useNetworkGate", () => ({ useNetworkGate: jest.fn() }))
jest.mock("@/hooks/useIsRegisteredBorrower", () => ({
  useGetIsRegisteredBorrower: () => ({
    data: mockIsRegisteredBorrower,
    isPlaceholderData: false,
    isError: false,
    refetch: jest.fn(),
  }),
}))
jest.mock("@/hooks/useToUReacceptance", () => ({
  useAcceptToU: () => ({ isPending: false, isReady: true, mutate: jest.fn() }),
  useDeclineToU: () => ({ isPending: false, isReady: true, mutate: jest.fn() }),
}))
jest.mock("@/store/hooks", () => ({
  useAppDispatch: () => mockDispatch,
  useAppSelector: (select: (state: unknown) => unknown) =>
    select({
      touModal: { forcedOpen: mockForcedOpen },
      pendingSafeMessages: { records: {} },
    }),
}))
jest.mock("@/components/TxModalComponents/TxModalHeader", () => ({
  TxModalHeader: () => <div>Terms of Use</div>,
}))
jest.mock("@/components/Loader", () => ({ Loader: () => <div>Loading</div> }))

const accepted = {
  version: "terms-of-use-v2-2025-02-12",
  plaintextSha256: "previous-hash",
  effectiveDate: "2025-02-12T00:00:00Z",
}
const current = {
  version: "terms-of-use-v3-2026-10-22",
  plaintextSha256: "current-hash",
  effectiveDate: "2026-10-22T00:00:00Z",
}

beforeEach(() => {
  jest.clearAllMocks()
  mockForcedOpen = true
  mockIsRegisteredBorrower = undefined
  sessionStorage.clear()
})

it.each(["Borrower", "Lender"] as ServiceAgreementPartyInput[])(
  "%s status exposes keyboard-accessible links to accepted and current terms",
  (party) => {
    jest.mocked(useNetworkGate).mockReturnValue({
      touState: "staleWithinGrace",
      touCurrentVersion: current,
      touAcceptedVersion: accepted,
      touParty: party,
      touDeadline: new Date("2026-11-21T00:00:00Z"),
      selectedChainId: 1,
    } as unknown as ReturnType<typeof useNetworkGate>)
    render(<ToUReacceptanceModal />)
    const path = `/${party.toLowerCase()}/agreement`
    const signed = screen.getByRole("button", { name: /Signed Version 2/ })
    expect(signed.tabIndex).toBe(0)
    fireEvent.click(signed)
    expect(mockPush).toHaveBeenLastCalledWith(
      `${path}?version=${accepted.version}`,
    )
    fireEvent.click(screen.getByRole("button", { name: /New Version 3/ }))
    expect(mockPush).toHaveBeenLastCalledWith(
      `${path}?version=${current.version}`,
    )
    fireEvent.click(screen.getByRole("button", { name: "View full terms" }))
    expect(mockPush).toHaveBeenLastCalledWith(path)
  },
)

it("the up-to-date status row opens the exact accepted version", () => {
  jest.mocked(useNetworkGate).mockReturnValue({
    touState: "signedCurrent",
    touCurrentVersion: current,
    touAcceptedVersion: current,
    touParty: "Lender",
    selectedChainId: 1,
  } as unknown as ReturnType<typeof useNetworkGate>)
  render(<ToUReacceptanceModal />)
  fireEvent.click(screen.getByRole("button", { name: /Signed Version 3/ }))
  expect(mockPush).toHaveBeenCalledWith(
    `/lender/agreement?version=${current.version}`,
  )
})

it("does not auto-open during a network mismatch even when staleExpired", () => {
  mockForcedOpen = false
  jest.mocked(useNetworkGate).mockReturnValue({
    touState: "staleExpired",
    touCurrentVersion: current,
    touAcceptedVersion: accepted,
    touParty: "Lender",
    selectedChainId: 1,
    isWrongNetwork: true,
    walletNetworkName: "Plasma",
  } as unknown as ReturnType<typeof useNetworkGate>)
  const { container } = render(<ToUReacceptanceModal />)
  expect(container.innerHTML).toBe("")
})

it("shows a Switch Wallet action when manually opened during a network mismatch", () => {
  const requestSwitchNetwork = jest.fn()
  jest.mocked(useNetworkGate).mockReturnValue({
    touState: "staleExpired",
    touCurrentVersion: current,
    touAcceptedVersion: accepted,
    touParty: "Lender",
    selectedChainId: 1,
    isWrongNetwork: true,
    walletNetworkName: "Plasma",
    isSafeConnected: false,
    requestSwitchNetwork,
    isSwitching: false,
  } as unknown as ReturnType<typeof useNetworkGate>)
  render(<ToUReacceptanceModal />)
  const switchButton = screen.getByRole("button", {
    name: "Switch Wallet to Ethereum Mainnet",
  })
  fireEvent.click(switchButton)
  expect(requestSwitchNetwork).toHaveBeenCalled()
  expect(screen.queryByRole("button", { name: "Sign Terms of Use" })).toBeNull()
})

it("renders read-only view for an unregistered wallet manually opening Borrower terms", () => {
  mockIsRegisteredBorrower = false
  jest.mocked(useNetworkGate).mockReturnValue({
    touState: "neverSigned",
    touCurrentVersion: current,
    touAcceptedVersion: null,
    touParty: "Borrower",
    selectedChainId: 1,
  } as unknown as ReturnType<typeof useNetworkGate>)
  render(<ToUReacceptanceModal />)
  expect(screen.queryByRole("button", { name: "Sign Terms of Use" })).toBeNull()
  expect(screen.queryByRole("button", { name: "Decline" })).toBeNull()
  expect(
    screen.getByRole("button", { name: "Review Terms of Use" }),
  ).toBeTruthy()
})

it("does not stamp session dismissal when closing a manually opened modal on the wrong network", () => {
  jest.mocked(useNetworkGate).mockReturnValue({
    touState: "staleWithinGrace",
    touCurrentVersion: current,
    touAcceptedVersion: accepted,
    touParty: "Lender",
    selectedChainId: 1,
    isWrongNetwork: true,
    walletNetworkName: "Plasma",
    isSafeConnected: true,
  } as unknown as ReturnType<typeof useNetworkGate>)
  render(<ToUReacceptanceModal />)
  fireEvent.click(screen.getByRole("button", { name: "Close" }))
  expect(sessionStorage.length).toBe(0)
})
