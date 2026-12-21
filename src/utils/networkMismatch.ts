import { isAppSupportedChainId, NETWORKS_BY_ID } from "@/config/network"

export const getNetworkDisplayName = (
  chainId: number | undefined,
  fallback = "the selected network",
) =>
  typeof chainId === "number" && isAppSupportedChainId(chainId)
    ? NETWORKS_BY_ID[chainId].name
    : fallback
