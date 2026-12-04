/* eslint-disable import/no-extraneous-dependencies */
import { useState } from "react"

import { fireEvent, render, screen } from "@testing-library/react"
import { SupportedChainId } from "@wildcatfi/wildcat-sdk"

import { NETWORKS } from "@/config/network"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useSwitchTargetNetwork } from "@/hooks/useSwitchTargetNetwork"

import { NetworkMismatchGate, WrongNetworkAlert } from "."

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) =>
      key === "dashboard.markets.noMarkets.wrongNetwork"
        ? "Wallet Network Mismatch"
        : key,
  }),
}))
jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: jest.fn(),
}))
jest.mock("@/hooks/useCurrentNetwork", () => ({
  useCurrentNetwork: jest.fn(),
}))
jest.mock("@/hooks/useSwitchTargetNetwork", () => ({
  useSwitchTargetNetwork: jest.fn(),
}))

describe("WrongNetworkAlert", () => {
  const switchTargetNetwork = jest.fn()
  const selectAppNetwork = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    jest
      .mocked(useSelectedNetwork)
      .mockReturnValue(
        NETWORKS.PlasmaMainnet as unknown as ReturnType<
          typeof useSelectedNetwork
        >,
      )
    jest.mocked(useSwitchTargetNetwork).mockReturnValue({
      switchTargetNetwork,
      selectAppNetwork,
      isSwitching: false,
      isSafeConnected: false,
      safeChainId: undefined,
    })
  })

  it("shows both Switch Wallet and Switch App buttons when wallet is on another supported Wildcat network", () => {
    jest.mocked(useCurrentNetwork).mockReturnValue({
      walletChainId: SupportedChainId.Mainnet,
      walletNetworkName: "Ethereum Mainnet",
      isWalletChainSupported: true,
    } as ReturnType<typeof useCurrentNetwork>)

    render(<WrongNetworkAlert />)

    expect(screen.getByText("Wallet Network Mismatch")).toBeTruthy()
    expect(
      screen.getByText(/Your wallet is connected to Ethereum Mainnet.*Plasma/i),
    ).toBeTruthy()

    fireEvent.click(
      screen.getByRole("button", { name: "Switch Wallet to Plasma" }),
    )
    expect(switchTargetNetwork).toHaveBeenCalledWith(
      SupportedChainId.PlasmaMainnet,
    )

    fireEvent.click(
      screen.getByRole("button", { name: "Switch App to Ethereum Mainnet" }),
    )
    expect(selectAppNetwork).toHaveBeenCalledWith(SupportedChainId.Mainnet)
  })

  it("shows only Switch Wallet button when wallet is on an unsupported network", () => {
    jest.mocked(useCurrentNetwork).mockReturnValue({
      walletChainId: 42161,
      walletNetworkName: undefined,
      isWalletChainSupported: false,
    } as ReturnType<typeof useCurrentNetwork>)

    render(<WrongNetworkAlert />)

    expect(screen.getByText(/an unsupported network/i)).toBeTruthy()
    expect(
      screen.getByRole("button", { name: "Switch Wallet to Plasma" }),
    ).toBeTruthy()
    expect(screen.queryByRole("button", { name: /Switch App to/i })).toBeNull()
  })

  it("hides switch buttons and shows Safe guidance when connected via Safe", () => {
    jest.mocked(useCurrentNetwork).mockReturnValue({
      walletChainId: SupportedChainId.Mainnet,
      walletNetworkName: "Ethereum Mainnet",
      isWalletChainSupported: true,
    } as ReturnType<typeof useCurrentNetwork>)
    jest.mocked(useSwitchTargetNetwork).mockReturnValue({
      switchTargetNetwork,
      selectAppNetwork,
      isSwitching: false,
      isSafeConnected: true,
      safeChainId: SupportedChainId.Mainnet,
    })

    render(<WrongNetworkAlert />)

    expect(screen.getByText(/Open Wildcat from a Safe on Plasma/i)).toBeTruthy()
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("NetworkMismatchGate preserves child form state across mismatch and recovery", () => {
    const DraftInput = () => {
      const [value, setValue] = useState("")
      return (
        <input
          aria-label="Market name"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      )
    }

    jest.mocked(useCurrentNetwork).mockReturnValue({
      isWrongNetwork: false,
      walletChainId: SupportedChainId.PlasmaMainnet,
      walletNetworkName: "Plasma",
      isWalletChainSupported: true,
    } as ReturnType<typeof useCurrentNetwork>)

    const { rerender } = render(
      <NetworkMismatchGate>
        <DraftInput />
      </NetworkMismatchGate>,
    )

    fireEvent.change(screen.getByLabelText("Market name"), {
      target: { value: "Acme Treasury" },
    })
    expect(screen.queryByText("Wallet Network Mismatch")).toBeNull()

    jest.mocked(useCurrentNetwork).mockReturnValue({
      isWrongNetwork: true,
      walletChainId: SupportedChainId.Mainnet,
      walletNetworkName: "Ethereum Mainnet",
      isWalletChainSupported: true,
    } as ReturnType<typeof useCurrentNetwork>)
    rerender(
      <NetworkMismatchGate>
        <DraftInput />
      </NetworkMismatchGate>,
    )
    expect(screen.getByText("Wallet Network Mismatch")).toBeTruthy()

    jest.mocked(useCurrentNetwork).mockReturnValue({
      isWrongNetwork: false,
      walletChainId: SupportedChainId.PlasmaMainnet,
      walletNetworkName: "Plasma",
      isWalletChainSupported: true,
    } as ReturnType<typeof useCurrentNetwork>)
    rerender(
      <NetworkMismatchGate>
        <DraftInput />
      </NetworkMismatchGate>,
    )
    expect(
      (screen.getByLabelText("Market name") as HTMLInputElement).value,
    ).toBe("Acme Treasury")
  })
})
