import { useMemo } from "react"

import { JsonRpcSigner } from "@ethersproject/providers"
import { isSupportedChainId } from "@wildcatfi/wildcat-sdk"
import { providers } from "ethers"
import type {
  Account,
  Chain,
  Client,
  Transport,
  WalletClient,
  PublicClient,
} from "viem"
import { usePublicClient, useWalletClient } from "wagmi"

import { NetworkInfo, NETWORKS_BY_ID } from "@/config/network"
import { useActiveWalletNetwork } from "@/hooks/useOptionalSafeAppsSDK"
import { useAppSelector } from "@/store/hooks"
import { guardWalletTransport } from "@/utils/sanctionsAccess"

export type JsonRpcSignerWithChainId = JsonRpcSigner & { chainId: number }

export function clientToSigner(
  client: Client<Transport, Chain, Account>,
): JsonRpcSignerWithChainId {
  const { account, chain, transport } = client
  const network = {
    chainId: chain.id,
    name: chain.name,
    ensAddress: chain.contracts?.ensRegistry?.address,
  }
  const provider = new providers.Web3Provider(
    guardWalletTransport(transport, account.address, chain.id),
    network,
  )

  const signer = provider.getSigner(account.address)
  if (!("chainId" in signer) || signer.chainId !== chain.id) {
    Object.assign(signer, { chainId: chain.id })
  }
  return signer as JsonRpcSignerWithChainId
}

/**
 * Hook to convert a Viem Client to an ethers.js Signer bound strictly to the
 * target chain (defaults to the app's selected network). Returns `undefined`
 * whenever the connected wallet/Safe is on a different chain.
 */
export function useEthersSigner({ chainId }: { chainId?: number } = {}) {
  const { chainId: targetChainId } = useAppSelector(
    (state) => state.selectedNetwork,
  )
  const effectiveChainId = chainId ?? targetChainId
  const { isConnected, walletChainId } = useActiveWalletNetwork()

  const { data: client } = useWalletClient({ chainId: effectiveChainId })

  return useMemo(() => {
    if (!isConnected || !client?.chain) return undefined
    if (
      typeof effectiveChainId === "number" &&
      (walletChainId !== effectiveChainId ||
        client.chain.id !== effectiveChainId)
    ) {
      return undefined
    }
    return clientToSigner(client)
  }, [client, effectiveChainId, isConnected, walletChainId])
}

export function clientToWalletInfo(
  client: WalletClient | (PublicClient & { account?: undefined }),
  targetChainId: number,
) {
  const { account, chain, transport } = client

  if (!chain) {
    throw Error("No network provided")
  }

  const network = {
    chainId: chain.id,
    name: chain.name,
    ensAddress: chain.contracts?.ensRegistry?.address,
  }

  const provider = new providers.Web3Provider(
    account
      ? guardWalletTransport(transport, account.address, chain.id)
      : transport,
    network,
  )
  const signer =
    provider instanceof providers.JsonRpcProvider && account
      ? provider.getSigner(account.address)
      : undefined

  if (signer && (!("chainId" in signer) || signer.chainId !== chain.id)) {
    Object.assign(signer, { chainId: chain.id })
  }
  const networkInfo = isSupportedChainId(chain.id)
    ? (NETWORKS_BY_ID[chain.id as keyof typeof NETWORKS_BY_ID] as NetworkInfo)
    : undefined

  return {
    provider,
    signer: signer as JsonRpcSignerWithChainId,
    isTestnet: networkInfo?.isTestnet,
    isWrongNetwork: chain?.id !== targetChainId,
    address: account?.address,
    chain,
    chainId: chain?.id,
    targetChainId,
    hasV1Deployment: networkInfo?.hasV1Deployment,
  }
}

type UseEthersProviderResult = {
  provider?: providers.Provider
  signer?: JsonRpcSignerWithChainId
  address?: string
  isTestnet?: boolean
  isWrongNetwork?: boolean
  chain?: Chain
  chainId?: number
  targetChainId: number
  hasV1Deployment?: boolean
}

/**
 * Returns a provider for the selected network, first using the connected wallet, then the
 * public client if no wallet is connected.
 */
export function useEthersProvider({
  chainId,
}: { chainId?: number } = {}): UseEthersProviderResult {
  const { chainId: targetChainId } = useAppSelector(
    (state) => state.selectedNetwork,
  )

  const effectiveChainId = chainId || targetChainId
  const { isConnected, walletChainId } = useActiveWalletNetwork()

  const isWrongNetwork = Boolean(
    isConnected &&
      typeof effectiveChainId === "number" &&
      typeof walletChainId === "number" &&
      walletChainId !== effectiveChainId,
  )

  const { data: walletClient } = useWalletClient({
    chainId: effectiveChainId,
  })
  const publicClient = usePublicClient({
    chainId: effectiveChainId,
  })

  const walletClientForChain =
    !isWrongNetwork &&
    walletClient?.chain &&
    (typeof effectiveChainId !== "number" ||
      walletClient.chain.id === effectiveChainId)
      ? walletClient
      : undefined

  const client = walletClientForChain ?? publicClient

  return useMemo(() => {
    if (!client?.chain) {
      return {
        targetChainId: effectiveChainId,
        isWrongNetwork,
      }
    }
    const walletInfo = clientToWalletInfo(client, effectiveChainId)
    return {
      ...walletInfo,
      signer: isWrongNetwork ? undefined : walletInfo.signer,
      isWrongNetwork,
    }
  }, [client, effectiveChainId, isWrongNetwork])
}
