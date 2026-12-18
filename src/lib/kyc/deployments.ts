import {
  getDeploymentAddress,
  hasDeploymentAddress,
  isSupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { getAddress, type Address } from "viem"

export function getKycFactoryAddress(chainId: number): Address | undefined {
  if (
    !isSupportedChainId(chainId) ||
    !hasDeploymentAddress(chainId, "KYCRoleProviderFactory")
  )
    return undefined
  return getAddress(getDeploymentAddress(chainId, "KYCRoleProviderFactory"))
}

export function getKycRegistryAddress(chainId: number): Address | undefined {
  if (
    !isSupportedChainId(chainId) ||
    !hasDeploymentAddress(chainId, "KYCRegistry")
  )
    return undefined
  return getAddress(getDeploymentAddress(chainId, "KYCRegistry"))
}

export function getV2HooksFactoryAddress(chainId: number): Address | undefined {
  if (
    !isSupportedChainId(chainId) ||
    !hasDeploymentAddress(chainId, "HooksFactory")
  )
    return undefined
  return getAddress(getDeploymentAddress(chainId, "HooksFactory"))
}
