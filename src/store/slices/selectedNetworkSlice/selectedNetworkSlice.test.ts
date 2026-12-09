import { SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { REHYDRATE } from "redux-persist"

import { NETWORKS, NETWORKS_BY_ID } from "@/config/network"

import selectedNetworkReducer, {
  setSelectedNetwork,
} from "./selectedNetworkSlice"

describe("selectedNetworkSlice", () => {
  it("updates hasV1Deployment and all network metadata when switching networks", () => {
    let state = selectedNetworkReducer(undefined, { type: "@@INIT" })

    state = selectedNetworkReducer(
      state,
      setSelectedNetwork(SupportedChainId.Mainnet),
    )
    expect(state.chainId).toBe(SupportedChainId.Mainnet)
    expect(state.hasV1Deployment).toBe(true)
    expect(state.blockExplorerUrl).toBe(NETWORKS.Mainnet.blockExplorerUrl)

    state = selectedNetworkReducer(
      state,
      setSelectedNetwork(SupportedChainId.PlasmaMainnet),
    )
    expect(state.chainId).toBe(SupportedChainId.PlasmaMainnet)
    expect(state.hasV1Deployment).toBe(false)
    expect(state.name).toBe(NETWORKS.PlasmaMainnet.name)
    expect(state.blockExplorerUrl).toBe(NETWORKS.PlasmaMainnet.blockExplorerUrl)

    state = selectedNetworkReducer(
      state,
      setSelectedNetwork(SupportedChainId.Sepolia),
    )
    expect(state.chainId).toBe(SupportedChainId.Sepolia)
    expect(state.hasV1Deployment).toBe(true)
    expect(state.isTestnet).toBe(true)
  })

  it("reconciles stale persisted metadata from NETWORKS_BY_ID on REHYDRATE", () => {
    const initial = selectedNetworkReducer(undefined, { type: "@@INIT" })
    const rehydrated = selectedNetworkReducer(initial, {
      type: REHYDRATE,
      key: "selectedNetwork",
      payload: {
        ...NETWORKS_BY_ID[SupportedChainId.PlasmaMainnet],
        // Simulates stale persisted state created before hasV1Deployment fix
        hasV1Deployment: true,
        blockExplorerUrl: "https://etherscan.io",
      },
    })

    expect(rehydrated.chainId).toBe(SupportedChainId.PlasmaMainnet)
    expect(rehydrated.hasV1Deployment).toBe(false)
    expect(rehydrated.blockExplorerUrl).toBe(
      NETWORKS_BY_ID[SupportedChainId.PlasmaMainnet].blockExplorerUrl,
    )
  })
})
