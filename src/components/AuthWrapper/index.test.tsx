/* eslint-disable import/no-extraneous-dependencies */
import { fireEvent, render, screen } from "@testing-library/react"
import { SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { useAccount } from "wagmi"

import { NETWORKS } from "@/config/network"
import { useAuthToken, useLogin } from "@/hooks/useApiAuth"
import { useNetworkGate } from "@/hooks/useNetworkGate"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"

import AuthWrapper from "."

jest.mock("wagmi", () => ({
  useAccount: jest.fn(),
}))
jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: jest.fn(),
}))
jest.mock("@/hooks/useNetworkGate", () => ({
  useNetworkGate: jest.fn(),
}))
jest.mock("@/hooks/useApiAuth", () => ({
  useAuthToken: jest.fn(),
  useLogin: jest.fn(),
}))

describe("AuthWrapper", () => {
  const requestSwitchNetwork = jest.fn()
  const selectAppNetwork = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(useAccount).mockReturnValue({
      address: "0x1111111111111111111111111111111111111111",
    } as unknown as ReturnType<typeof useAccount>)
    jest
      .mocked(useSelectedNetwork)
      .mockReturnValue(
        NETWORKS.PlasmaMainnet as unknown as ReturnType<
          typeof useSelectedNetwork
        >,
      )
    jest.mocked(useLogin).mockReturnValue({
      mutate: jest.fn(),
    } as unknown as ReturnType<typeof useLogin>)
  })

  it("blocks protected content during network mismatch even when a cached JWT exists", () => {
    jest.mocked(useAuthToken).mockReturnValue({
      token: "cached-jwt",
      isAdmin: true,
      chainId: SupportedChainId.PlasmaMainnet,
      address: "0x1111111111111111111111111111111111111111",
    } as unknown as ReturnType<typeof useAuthToken>)
    jest.mocked(useNetworkGate).mockReturnValue({
      isWrongNetwork: true,
      walletChainId: SupportedChainId.Mainnet,
      walletNetworkName: "Ethereum Mainnet",
      isWalletChainSupported: true,
      isSafeConnected: false,
      requestSwitchNetwork,
      selectAppNetwork,
      isSwitching: false,
    } as unknown as ReturnType<typeof useNetworkGate>)

    render(
      <AuthWrapper requiresAdmin title="Admin Panel">
        <div>Secret Admin Controls</div>
      </AuthWrapper>,
    )

    expect(screen.queryByText("Secret Admin Controls")).toBeNull()
    fireEvent.click(
      screen.getByRole("button", { name: "Switch Wallet to Plasma" }),
    )
    expect(requestSwitchNetwork).toHaveBeenCalledWith(
      SupportedChainId.PlasmaMainnet,
    )
    fireEvent.click(
      screen.getByRole("button", { name: "Switch App to Ethereum Mainnet" }),
    )
    expect(selectAppNetwork).toHaveBeenCalledWith(SupportedChainId.Mainnet)
  })

  it("renders inline switch button when no title is provided and wallet is mismatched", () => {
    jest
      .mocked(useAuthToken)
      .mockReturnValue(undefined as unknown as ReturnType<typeof useAuthToken>)
    jest.mocked(useNetworkGate).mockReturnValue({
      isWrongNetwork: true,
      walletChainId: SupportedChainId.Mainnet,
      walletNetworkName: "Ethereum Mainnet",
      isWalletChainSupported: true,
      isSafeConnected: false,
      requestSwitchNetwork,
      selectAppNetwork,
      isSwitching: false,
    } as unknown as ReturnType<typeof useNetworkGate>)

    render(
      <AuthWrapper chainId={SupportedChainId.PlasmaMainnet}>
        <button type="button">Edit Description</button>
      </AuthWrapper>,
    )

    expect(
      screen.queryByRole("button", { name: "Edit Description" }),
    ).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Switch to Plasma" }))
    expect(requestSwitchNetwork).toHaveBeenCalledWith(
      SupportedChainId.PlasmaMainnet,
    )
  })
})
