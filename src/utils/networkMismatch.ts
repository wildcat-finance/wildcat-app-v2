import { isSupportedChainId } from "@wildcatfi/wildcat-sdk"

import { NETWORKS_BY_ID } from "@/config/network"

export const getNetworkDisplayName = (
  chainId: number | undefined,
  fallback = "the selected network",
) =>
  typeof chainId === "number" && isSupportedChainId(chainId)
    ? NETWORKS_BY_ID[chainId].name
    : fallback

export const getWrongNetworkDescription = ({
  targetNetworkName,
  walletNetworkName,
  isSafeConnected,
  canSwitchApp = false,
  action = "continue",
}: {
  targetNetworkName: string
  walletNetworkName?: string
  isSafeConnected?: boolean
  canSwitchApp?: boolean
  action?: string
}) => {
  const walletLabel = walletNetworkName ?? "an unsupported network"
  if (isSafeConnected) {
    return `Your Safe is connected to ${walletLabel}. Open Wildcat from a Safe on ${targetNetworkName} to ${action}.`
  }
  if (canSwitchApp && walletNetworkName) {
    return `Your wallet is connected to ${walletNetworkName}, while the app is viewing ${targetNetworkName}. Switch your wallet to ${targetNetworkName}, or switch the app to ${walletNetworkName}.`
  }
  return `Your wallet is connected to ${walletLabel}, while the app is viewing ${targetNetworkName}. Switch your wallet to ${targetNetworkName} to ${action}.`
}
