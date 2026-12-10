import { JsonRpcSignerWithChainId } from "@/hooks/useEthersSigner"
import { getNetworkDisplayName } from "@/utils/networkMismatch"

export type AssertSigningNetworkParams = {
  targetChainId: number
  expectedChainId?: number
  signer?: Pick<JsonRpcSignerWithChainId, "chainId"> | { chainId?: number }
  safeConnected?: boolean
  safeChainId?: number
  requireSigner?: boolean
}

const formatChainLabel = (chainId: number) =>
  getNetworkDisplayName(chainId, `network ${chainId}`)

/**
 * Verifies that the active signing context (EOA signer or Safe session) is
 * present and bound to the expected target network before submitting a
 * transaction or signature. Throws a user-readable Error on mismatch instead of
 * silently succeeding or submitting on the wrong chain.
 */
export function assertSigningNetwork({
  targetChainId,
  expectedChainId,
  signer,
  safeConnected = false,
  safeChainId,
  requireSigner = true,
}: AssertSigningNetworkParams): void {
  const effectiveExpectedChainId = expectedChainId ?? targetChainId
  const expectedName = formatChainLabel(effectiveExpectedChainId)

  if (
    typeof expectedChainId === "number" &&
    expectedChainId !== targetChainId
  ) {
    throw new Error(
      `This action requires ${expectedName}, but the app is set to ${formatChainLabel(
        targetChainId,
      )}. Switch to ${expectedName} to continue.`,
    )
  }

  if (safeConnected) {
    if (
      typeof safeChainId === "number" &&
      safeChainId !== effectiveExpectedChainId
    ) {
      throw new Error(
        `Your Safe is connected to ${formatChainLabel(
          safeChainId,
        )}. Open Wildcat from a Safe on ${expectedName} to continue.`,
      )
    }
    if (requireSigner && !signer) {
      throw new Error(`Wallet signer is unavailable on ${expectedName}.`)
    }
    return
  }

  if (requireSigner && !signer) {
    throw new Error(`Switch your wallet to ${expectedName} to continue.`)
  }

  if (
    signer &&
    typeof signer.chainId === "number" &&
    signer.chainId !== effectiveExpectedChainId
  ) {
    throw new Error(
      `Your wallet is connected to ${formatChainLabel(
        signer.chainId,
      )}. Switch your wallet to ${expectedName} to continue.`,
    )
  }
}
