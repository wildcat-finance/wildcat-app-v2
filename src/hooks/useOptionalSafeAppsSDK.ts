import { useSafeAppsSDK } from "@safe-global/safe-apps-react-sdk"
import { useAccount } from "wagmi"

type SafeAppsContextValue = ReturnType<typeof useSafeAppsSDK>

type OptionalSafeAppsResult = {
  connected: boolean
  safe?: SafeAppsContextValue["safe"]
  sdk?: SafeAppsContextValue["sdk"]
}

const DISCONNECTED_SAFE: OptionalSafeAppsResult = {
  connected: false,
  safe: undefined,
  sdk: undefined,
}

/**
 * Reads the Safe Apps SDK context when wrapped in `<SafeProvider>`,
 * falling back to disconnected state in isolated component/hook tests.
 */
export const useOptionalSafeAppsSDK = (): OptionalSafeAppsResult => {
  try {
    return useSafeAppsSDK()
  } catch {
    return DISCONNECTED_SAFE
  }
}

/**
 * Single source of truth for the active wallet / Safe connection and chain ID.
 */
export const useActiveWalletNetwork = () => {
  const {
    address: wagmiAddress,
    chain: walletChain,
    chainId: rawWalletChainId,
    isConnected: isWagmiConnected,
  } = useAccount()
  const { connected: isSafeConnected, safe } = useOptionalSafeAppsSDK()

  const safeChainId = isSafeConnected ? safe?.chainId : undefined
  const address =
    wagmiAddress ??
    (isSafeConnected
      ? (safe?.safeAddress as `0x${string}` | undefined)
      : undefined)
  const isConnected = isWagmiConnected || isSafeConnected
  const walletChainId =
    isSafeConnected && typeof safeChainId === "number"
      ? safeChainId
      : rawWalletChainId

  return {
    address,
    isConnected,
    walletChain,
    walletChainId,
    isSafeConnected,
    safeChainId,
  }
}
