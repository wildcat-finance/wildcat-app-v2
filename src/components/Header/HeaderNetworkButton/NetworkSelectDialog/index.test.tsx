/* eslint-disable import/no-extraneous-dependencies */
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { SupportedChainId } from "@wildcatfi/wildcat-sdk"

import { NETWORKS } from "@/config/network"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useSwitchTargetNetwork } from "@/hooks/useSwitchTargetNetwork"

import { NetworkSelectDialog } from "."

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
jest.mock("@/hooks/useMobileResolution", () => ({
  useMobileResolution: () => false,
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
jest.mock("@/components/NetworkIcon", () => ({
  NetworkIcon: () => <span data-testid="network-icon" />,
}))

describe("NetworkSelectDialog", () => {
  const handleClose = jest.fn()
  const switchTargetNetwork = jest.fn()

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
      selectAppNetwork: jest.fn(),
      isSwitching: false,
      isSafeConnected: false,
      safeChainId: undefined,
    })
  })

  it("keeps the currently selected app network clickable when wallet is on a mismatched chain", async () => {
    jest.mocked(useCurrentNetwork).mockReturnValue({
      isConnected: true,
      isWrongNetwork: true,
      walletChainId: SupportedChainId.Mainnet,
      walletNetworkName: "Ethereum Mainnet",
    } as ReturnType<typeof useCurrentNetwork>)
    switchTargetNetwork.mockResolvedValueOnce(true)

    render(<NetworkSelectDialog open handleClose={handleClose} />)

    const plasmaButton = screen.getByRole("button", { name: /^Plasma$/ })
    expect((plasmaButton as HTMLButtonElement).disabled).toBe(false)

    fireEvent.click(plasmaButton)

    await waitFor(() => {
      expect(switchTargetNetwork).toHaveBeenCalledWith(
        SupportedChainId.PlasmaMainnet,
      )
      expect(handleClose).toHaveBeenCalled()
    })
  })

  it("does not close the dialog when the wallet rejects a network switch", async () => {
    jest.mocked(useCurrentNetwork).mockReturnValue({
      isConnected: true,
      isWrongNetwork: false,
      walletChainId: SupportedChainId.PlasmaMainnet,
      walletNetworkName: "Plasma",
    } as ReturnType<typeof useCurrentNetwork>)
    switchTargetNetwork.mockResolvedValueOnce(false)

    render(<NetworkSelectDialog open handleClose={handleClose} />)

    const mainnetButton = screen.getByRole("button", {
      name: /Ethereum Mainnet/,
    })
    fireEvent.click(mainnetButton)

    await waitFor(() => {
      expect(switchTargetNetwork).toHaveBeenCalledWith(SupportedChainId.Mainnet)
    })
    expect(handleClose).not.toHaveBeenCalled()
  })

  it("locks non-Safe networks when connected inside a Safe App", () => {
    jest
      .mocked(useSelectedNetwork)
      .mockReturnValue(
        NETWORKS.Mainnet as unknown as ReturnType<typeof useSelectedNetwork>,
      )
    jest.mocked(useCurrentNetwork).mockReturnValue({
      isConnected: true,
      isWrongNetwork: false,
      walletChainId: SupportedChainId.Mainnet,
      walletNetworkName: "Ethereum Mainnet",
    } as ReturnType<typeof useCurrentNetwork>)
    jest.mocked(useSwitchTargetNetwork).mockReturnValue({
      switchTargetNetwork,
      selectAppNetwork: jest.fn(),
      isSwitching: false,
      isSafeConnected: true,
      safeChainId: SupportedChainId.Mainnet,
    })

    render(<NetworkSelectDialog open handleClose={handleClose} />)

    expect(
      (screen.getByRole("button", { name: /^Plasma$/ }) as HTMLButtonElement)
        .disabled,
    ).toBe(true)
    expect(screen.getByText(/Connected via Safe/i)).toBeTruthy()
  })
})
