import type SafeAppsSDK from "@safe-global/safe-apps-sdk"
import {
  type Token,
  type TokenAmount,
  toSafeTransactionInput,
  toTransactionHashString,
} from "@wildcatfi/wildcat-sdk"

import type { ViemSignerWithChainId } from "@/lib/viem-provider"

import {
  APPROVAL_CONFIRMATION_TIMEOUT_MS,
  isApprovalAllowanceSufficient,
  waitForApproval,
} from "./transactions"

export async function approveToken({
  signer,
  token,
  owner,
  spender,
  amount,
  resetFirst = false,
  safeSdk,
  onTransactionHash,
}: {
  signer: ViemSignerWithChainId
  token: Token
  owner: string
  spender: string
  amount: TokenAmount
  resetFirst?: boolean
  safeSdk?: SafeAppsSDK
  onTransactionHash?: (hash: string) => void
}) {
  const confirm = (hash: string, expected: TokenAmount) =>
    waitForApproval({
      provider: signer.provider,
      hash,
      safeConnected: !!safeSdk,
      safeSdk,
      onTransactionHash,
      isAllowanceSufficient: async () => {
        const allowance = await token.allowance(owner, spender)
        return isApprovalAllowanceSufficient(allowance.raw, expected.raw)
      },
      replacement: safeSdk
        ? undefined
        : signer.provider?.approvalReplacement?.(
            hash,
            APPROVAL_CONFIRMATION_TIMEOUT_MS,
          ),
    })
  if (safeSdk) {
    const amounts = resetFirst ? [token.getAmount(0), amount] : [amount]
    const txs = amounts.map((value) =>
      toSafeTransactionInput(
        token.populateApprove(spender.toLowerCase(), value),
      ),
    )
    const { safeTxHash } = await safeSdk.txs.send({ txs })
    return confirm(safeTxHash, amount)
  }
  const approve = async (expected: TokenAmount) => {
    const hash = await token.approve(spender.toLowerCase(), expected)
    return confirm(toTransactionHashString(hash), expected)
  }
  if (resetFirst) await approve(token.getAmount(0))
  return approve(amount)
}
