import { useRef } from "react"

import type { BaseTransaction } from "@safe-global/safe-apps-sdk"

import { useScreenedSafeAppsSDK } from "@/hooks/useScreenedSafeAppsSDK"
import {
  isFinalSafeTransactionError,
  waitForSafeTransaction,
} from "@/utils/transactions"

type Submission = Promise<{ safeTxHash: string }>

export const useSafeTransaction = () => {
  const context = useScreenedSafeAppsSDK()
  const { sdk, safe } = context
  const pending = useRef(new Map<string, Submission>())
  const keyFor = (intent: string[]) =>
    JSON.stringify([safe.chainId, safe.safeAddress, ...intent])

  const confirm = async (
    key: string,
    submission: Submission,
    onHash?: (hash: string) => void,
  ) => {
    let submitted = false
    let finished = false
    try {
      const { safeTxHash } = await submission
      submitted = true
      const hash = await waitForSafeTransaction(sdk, safeTxHash, onHash)
      finished = true
      return hash
    } catch (error) {
      // An unavailable receipt can belong to a payment that already went through.
      finished = !submitted || isFinalSafeTransactionError(error)
      throw error
    } finally {
      if (finished && pending.current.get(key) === submission)
        pending.current.delete(key)
    }
  }

  const resumeSafeTransaction = (
    intent: string[],
    onHash?: (hash: string) => void,
  ) => {
    const key = keyFor(intent)
    const submission = pending.current.get(key)
    return submission && confirm(key, submission, onHash)
  }

  const submitSafeTransaction = (
    intent: string[],
    txs: BaseTransaction[],
    onHash?: (hash: string) => void,
  ) => {
    const key = keyFor(intent)
    let submission = pending.current.get(key)
    if (!submission) {
      submission = sdk.txs.send({ txs })
      pending.current.set(key, submission)
    }
    return confirm(key, submission, onHash)
  }

  return { ...context, resumeSafeTransaction, submitSafeTransaction }
}
