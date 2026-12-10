import { useNetworkGate } from "./useNetworkGate"
import { useSelectedNetwork } from "./useSelectedNetwork"

export const useCurrentNetwork = () => {
  const selectedNetwork = useSelectedNetwork()
  const {
    selectedChainId,
    walletChainId,
    walletNetworkName,
    isWalletChainSupported,
    isConnected,
    isWrongNetwork,
    isSafeConnected,
    safeChainId,
  } = useNetworkGate({ includeAgreementStatus: false })

  return {
    chainId: selectedChainId,
    targetChainId: selectedChainId,
    networkName: selectedNetwork.name,
    isWrongNetwork,
    isTestnet: selectedNetwork.isTestnet,
    explorerUrl: selectedNetwork.blockExplorerUrl,
    hasV1Deployment: selectedNetwork.hasV1Deployment,
    walletChainId,
    walletNetworkName,
    isWalletChainSupported,
    isConnected,
    isSafeConnected,
    safeChainId,
  }
}
