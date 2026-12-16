import { useCallback, useMemo } from "react"

import { SupportedChainId } from "@wildcatfi/wildcat-sdk"

import { BlockExplorerBaseUrl, getBlockExplorerBaseUrl } from "@/config/network"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"

const normalizeBaseUrl = (url: string) => url.replace(/\/+$/, "")

const buildUrl = (baseUrl: string, path: string) =>
  `${baseUrl}/${path.replace(/^\/+/, "")}`

export type UseBlockExplorerOptions = {
  chainId?: number
}

export const useBlockExplorer = (options?: UseBlockExplorerOptions) => {
  const { chainId: overrideChainId } = options ?? {}

  const { blockExplorerUrl: selectedExplorerUrl, chainId: targetChainId } =
    useSelectedNetwork()

  const baseUrl = useMemo(() => {
    if (overrideChainId) {
      return normalizeBaseUrl(
        getBlockExplorerBaseUrl(overrideChainId as SupportedChainId),
      )
    }

    const normalizedSelected = selectedExplorerUrl
      ? normalizeBaseUrl(selectedExplorerUrl)
      : undefined

    const fallbackTarget = targetChainId
      ? normalizeBaseUrl(getBlockExplorerBaseUrl(targetChainId))
      : undefined

    return (
      normalizedSelected ??
      fallbackTarget ??
      normalizeBaseUrl(BlockExplorerBaseUrl)
    )
  }, [overrideChainId, selectedExplorerUrl, targetChainId])

  const build = useCallback(
    (path: string) => buildUrl(baseUrl, path),
    [baseUrl],
  )

  const getTxUrl = useCallback((hash: string) => build(`tx/${hash}`), [build])

  const getAddressUrl = useCallback(
    (address: string) => build(`address/${address}`),
    [build],
  )

  const getTokenUrl = useCallback(
    (address: string) => build(`token/${address}`),
    [build],
  )

  return {
    baseUrl,
    buildUrl: build,
    getTxUrl,
    getAddressUrl,
    getTokenUrl,
  }
}
