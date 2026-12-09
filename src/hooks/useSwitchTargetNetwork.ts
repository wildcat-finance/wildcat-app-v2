import { useCallback } from "react"

import { SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { useSwitchChain } from "wagmi"

import { toastError } from "@/components/Toasts"
import { isAppSupportedChainId, NETWORKS_BY_ID } from "@/config/network"
import { useActiveWalletNetwork } from "@/hooks/useOptionalSafeAppsSDK"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useAppDispatch } from "@/store/hooks"
import { setSelectedNetwork } from "@/store/slices/selectedNetworkSlice/selectedNetworkSlice"

const isUserRejectedSwitchError = (error: unknown): boolean => {
  if (!error || typeof error !== "object") return false
  const err = error as {
    code?: number | string
    name?: string
    shortMessage?: string
    message?: string
    cause?: { code?: number | string; name?: string; message?: string }
  }
  const code = err.code ?? err.cause?.code
  if (code === 4001 || code === "ACTION_REJECTED") return true
  const name = err.name ?? err.cause?.name ?? ""
  if (name === "UserRejectedRequestError") return true
  const msg = `${err.shortMessage ?? ""} ${err.message ?? ""} ${
    err.cause?.message ?? ""
  }`
  return /user rejected|rejected the request|user denied|cancelled/i.test(msg)
}

const getSafeNetworkLabel = (chainId?: number): string => {
  if (typeof chainId === "number" && isAppSupportedChainId(chainId)) {
    return NETWORKS_BY_ID[chainId].name
  }
  return typeof chainId === "number" ? `chain ${chainId}` : "another network"
}

export const useSwitchTargetNetwork = () => {
  const dispatch = useAppDispatch()
  const { chainId: selectedChainId } = useSelectedNetwork()
  const { isConnected, walletChainId, isSafeConnected, safeChainId } =
    useActiveWalletNetwork()
  const { switchChainAsync, isPending: isSwitching } = useSwitchChain()

  const switchTargetNetwork = useCallback(
    async (
      requestedChainId?: number,
      options?: { silent?: boolean },
    ): Promise<boolean> => {
      const targetChainId = requestedChainId ?? selectedChainId
      if (!isAppSupportedChainId(targetChainId)) {
        return false
      }

      const targetNetworkName = NETWORKS_BY_ID[targetChainId].name

      if (isSafeConnected) {
        if (safeChainId === targetChainId) {
          if (targetChainId !== selectedChainId) {
            dispatch(setSelectedNetwork(targetChainId))
          }
          return true
        }
        if (!options?.silent) {
          toastError(
            `Safe Apps are pinned to ${getSafeNetworkLabel(
              safeChainId,
            )}. Open Wildcat from a Safe on ${targetNetworkName} to switch networks.`,
          )
        }
        return false
      }

      if (!isConnected) {
        if (targetChainId !== selectedChainId) {
          dispatch(setSelectedNetwork(targetChainId))
        }
        return true
      }

      if (walletChainId !== targetChainId) {
        if (!switchChainAsync) {
          if (!options?.silent) {
            toastError(
              `Unable to switch your wallet automatically. Please switch to ${targetNetworkName} in your wallet.`,
            )
          }
          return false
        }

        try {
          await switchChainAsync({ chainId: targetChainId })
        } catch (error) {
          if (!options?.silent) {
            toastError(
              isUserRejectedSwitchError(error)
                ? `Network switch to ${targetNetworkName} was rejected in your wallet.`
                : `Failed to switch your wallet to ${targetNetworkName}. Please switch networks in your wallet.`,
            )
          }
          return false
        }
      }

      if (targetChainId !== selectedChainId) {
        dispatch(setSelectedNetwork(targetChainId))
      }

      return true
    },
    [
      dispatch,
      isConnected,
      isSafeConnected,
      safeChainId,
      selectedChainId,
      switchChainAsync,
      walletChainId,
    ],
  )

  const selectAppNetwork = useCallback(
    (chainId: SupportedChainId, options?: { silent?: boolean }): boolean => {
      if (!isAppSupportedChainId(chainId)) return false

      if (isSafeConnected && safeChainId !== chainId) {
        if (!options?.silent) {
          toastError(
            `Safe Apps are pinned to ${getSafeNetworkLabel(
              safeChainId,
            )}. Switch networks from your Safe workspace instead.`,
          )
        }
        return false
      }

      if (chainId !== selectedChainId) {
        dispatch(setSelectedNetwork(chainId))
      }

      return true
    },
    [dispatch, isSafeConnected, safeChainId, selectedChainId],
  )

  return {
    switchTargetNetwork,
    selectAppNetwork,
    isSwitching,
    isSafeConnected,
    safeChainId,
  }
}
