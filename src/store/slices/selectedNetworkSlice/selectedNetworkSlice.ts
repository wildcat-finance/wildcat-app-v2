import { createSlice, PayloadAction } from "@reduxjs/toolkit"
import { SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { persistReducer } from "redux-persist"
import storage from "redux-persist/lib/storage"

import {
  isAppSupportedChainId,
  NETWORKS,
  NETWORKS_BY_ID,
} from "@/config/network"

export type SelectedChainType = {
  chainId: SupportedChainId
  stringID: string
  name: string
  blockExplorerUrl: string
  isTestnet: boolean
  hasV1Deployment: boolean
}

const reconcileSelectedNetwork = (
  inboundState: Partial<SelectedChainType> | undefined,
  originalState: SelectedChainType,
): SelectedChainType => {
  const chainId = inboundState?.chainId
  if (typeof chainId === "number" && isAppSupportedChainId(chainId)) {
    return { ...NETWORKS_BY_ID[chainId] }
  }
  return originalState
}

const persistConfig = {
  key: "selectedNetwork",
  storage,
  stateReconciler: reconcileSelectedNetwork,
}

const isValidNetwork = (network: string): network is keyof typeof NETWORKS =>
  network in NETWORKS

const TargetNetworkEnv = process.env.NEXT_PUBLIC_TARGET_NETWORK

const defaultNetwork =
  TargetNetworkEnv && isValidNetwork(TargetNetworkEnv)
    ? NETWORKS[TargetNetworkEnv]
    : NETWORKS.Mainnet

const initialState: SelectedChainType = {
  ...defaultNetwork,
}

const selectedNetworkSlice = createSlice({
  name: "selectedChain",
  initialState,
  reducers: {
    setSelectedNetwork: (state, action: PayloadAction<SupportedChainId>) => {
      if (isAppSupportedChainId(action.payload)) {
        const network = NETWORKS_BY_ID[action.payload]
        state.chainId = network.chainId
        state.stringID = network.stringID
        state.name = network.name
        state.blockExplorerUrl = network.blockExplorerUrl
        state.isTestnet = network.isTestnet
        state.hasV1Deployment = network.hasV1Deployment
      }
    },
    resetSelectedNetwork: () => initialState,
  },
})

export const { setSelectedNetwork, resetSelectedNetwork } =
  selectedNetworkSlice.actions

export default persistReducer(persistConfig, selectedNetworkSlice.reducer)
