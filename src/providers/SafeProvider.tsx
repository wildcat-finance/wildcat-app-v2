"use client"

import { useEffect } from "react"

import GlobalSafeProvider, {
  useSafeAppsSDK,
} from "@safe-global/safe-apps-react-sdk"

import { isAppSupportedChainId } from "@/config/network"
import {
  useIsSelectedNetworkRehydrated,
  useSelectedNetwork,
} from "@/hooks/useSelectedNetwork"
import { GenericProviderProps } from "@/providers/interface"
import { useAppDispatch } from "@/store/hooks"
import { setSelectedNetwork } from "@/store/slices/selectedNetworkSlice/selectedNetworkSlice"

import { useAutoConnect } from "./WagmiQueryProviders"

export const SafeNetworkSync = () => {
  const dispatch = useAppDispatch()
  const { connected: safeConnected, safe } = useSafeAppsSDK()
  const { chainId: selectedChainId } = useSelectedNetwork()
  const isRehydrated = useIsSelectedNetworkRehydrated()

  useEffect(() => {
    if (!isRehydrated || !safeConnected) return
    const safeChainId = safe?.chainId
    if (
      typeof safeChainId === "number" &&
      isAppSupportedChainId(safeChainId) &&
      selectedChainId !== safeChainId
    ) {
      dispatch(setSelectedNetwork(safeChainId))
    }
  }, [dispatch, isRehydrated, safe?.chainId, safeConnected, selectedChainId])

  return null
}

export const SafeProvider = ({ children }: GenericProviderProps) => {
  useAutoConnect()

  return <GlobalSafeProvider>{children}</GlobalSafeProvider>
}
