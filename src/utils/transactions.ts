import type SafeAppsSDK from "@safe-global/safe-apps-sdk"
import {
  PartialTransaction,
  SafeTransactionInput,
  TransactionHashLike,
  toTransactionHashString,
  toSafeTransactionInput,
} from "@wildcatfi/wildcat-sdk"
import type {
  Abi,
  Address,
  Hex,
  PublicClient,
  TransactionReceipt,
  WalletClient,
} from "viem"

import { describeContractError } from "@/utils/contractErrors"

export const toSafeTransactions = (
  txs: PartialTransaction[],
): SafeTransactionInput[] => txs.map(toSafeTransactionInput)

export const toSdkTransactionRequest = (tx: PartialTransaction) => ({
  to: tx.to,
  data: tx.data,
  value: (tx.value ?? BigInt(0)).toString(),
})

export const toViemTransactionRequest = (tx: PartialTransaction) => ({
  to: tx.to as Address,
  data: tx.data as Hex,
  value: BigInt(tx.value ?? 0),
})

const GAS_LIMIT_BUFFER_PERCENT = BigInt(25)

export const getBufferedGasLimit = (estimatedGas: bigint): bigint =>
  (estimatedGas * (BigInt(100) + GAS_LIMIT_BUFFER_PERCENT)) / BigInt(100)

const isRevertedReceiptStatus = (status: unknown): boolean =>
  status === "reverted" ||
  status === false ||
  status === 0 ||
  status === BigInt(0) ||
  status === "0x0"

const isSuccessfulReceiptStatus = (status: unknown): boolean =>
  status === "success" ||
  status === true ||
  status === 1 ||
  status === BigInt(1) ||
  status === "0x1"

export const assertTransactionSucceeded = <T>(
  receipt: T,
  transactionHash?: string,
): T => {
  const status =
    typeof receipt === "object" && receipt !== null && "status" in receipt
      ? receipt.status
      : undefined
  if (isSuccessfulReceiptStatus(status)) {
    return receipt
  }
  if (isRevertedReceiptStatus(status)) {
    throw Object.assign(
      Error(
        transactionHash
          ? `Transaction reverted: ${transactionHash}`
          : "Transaction reverted",
      ),
      { name: "TransactionRevertedError" },
    )
  }
  throw Error(
    transactionHash
      ? `Transaction success could not be confirmed: ${transactionHash}`
      : "Transaction success could not be confirmed",
  )
}

export const sendTransactionAndWait = async (
  publicClient: PublicClient,
  walletClient: WalletClient,
  tx: PartialTransaction,
  options?: { errorAbi?: Abi },
) => {
  const { account } = walletClient
  const { chain } = walletClient
  if (!account || !chain) {
    throw Error("Wallet client is not connected to a chain account")
  }

  const request = toViemTransactionRequest(tx)
  try {
    const estimated = await publicClient.estimateGas({ account, ...request })
    const gas = getBufferedGasLimit(estimated)
    const hash = await walletClient.sendTransaction({
      account,
      chain,
      ...request,
      gas,
    })
    const receipt = await publicClient.waitForTransactionReceipt({ hash })
    return assertTransactionSucceeded(receipt, hash)
  } catch (error) {
    // Keep the original failure so a caller can still identify the revert.
    throw Error(describeContractError(error, options?.errorAbi), {
      cause: error,
    })
  }
}

export type SafeTransactionDetails = {
  txId?: string
  txStatus?:
    | "AWAITING_CONFIRMATIONS"
    | "AWAITING_EXECUTION"
    | "CANCELLED"
    | "FAILED"
    | "SUCCESS"
  txHash?: string | null
}

type SafeSdkLike = {
  txs: {
    getBySafeTxHash: (
      safeTxHash: string,
    ) => Promise<SafeTransactionDetails | null | undefined>
  }
}

type WaitForTransactionProvider = {
  waitForTransaction: (transactionHash: string) => Promise<TransactionReceipt>
}

type TransactionReceiptRequestProvider = {
  request: (args: {
    method: "eth_getTransactionReceipt"
    params: [string]
  }) => Promise<unknown>
}

const isWaitForTransactionProvider = (
  provider: unknown,
): provider is WaitForTransactionProvider =>
  typeof provider === "object" &&
  provider !== null &&
  "waitForTransaction" in provider &&
  typeof provider.waitForTransaction === "function"

const isTransactionReceiptRequestProvider = (
  provider: unknown,
): provider is TransactionReceiptRequestProvider =>
  typeof provider === "object" &&
  provider !== null &&
  "request" in provider &&
  typeof provider.request === "function"

const delay = (ms: number): Promise<void> =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, Math.max(1, ms))
  })

const WAIT_TIMED_OUT = Symbol("timed out")

const waitUpTo = async <T>(
  work: Promise<T>,
  timeoutMs: number,
): Promise<T | typeof WAIT_TIMED_OUT> => {
  let timeout: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<typeof WAIT_TIMED_OUT>((resolve) => {
    timeout = setTimeout(() => resolve(WAIT_TIMED_OUT), Math.max(0, timeoutMs))
  })

  try {
    return await Promise.race([work, deadline])
  } finally {
    if (timeout) clearTimeout(timeout)
  }
}

type TimedRead<T> =
  | { status: "value"; value: T }
  | { status: "error"; error: unknown }
  | { status: "timeout" }

const createPolledRead = <T>(start: () => Promise<T>, retryAfterMs: number) => {
  let requestCount = 0
  let lastCompleted = 0
  let current:
    | { id: number; startedAt: number; done: Promise<void> }
    | undefined
  let settled: TimedRead<T> | undefined

  return async (timeoutMs: number): Promise<TimedRead<T>> => {
    if (
      !settled &&
      (!current || Date.now() - current.startedAt >= retryAfterMs)
    ) {
      requestCount += 1
      const id = requestCount
      const finish = (result: TimedRead<T>) => {
        // A retry can still be in flight when the earlier read comes back.
        if (id > lastCompleted) {
          lastCompleted = id
          settled = result
        }
        if (current?.id === id) current = undefined
      }
      const done = Promise.resolve()
        .then(start)
        .then(
          (value) => finish({ status: "value", value }),
          (error) => finish({ status: "error", error }),
        )
      current = { id, startedAt: Date.now(), done }
    }
    if (!settled && current) await waitUpTo(current.done, timeoutMs)
    const result: TimedRead<T> = settled ?? { status: "timeout" }
    settled = undefined
    return result
  }
}

const readUpTo = async <T>(
  read: () => Promise<T>,
  timeoutMs: number,
): Promise<TimedRead<T>> => {
  try {
    const result = await waitUpTo(read(), timeoutMs)
    return result === WAIT_TIMED_OUT
      ? { status: "timeout" }
      : { status: "value", value: result }
  } catch (error) {
    return { status: "error", error }
  }
}

export type SafeTransactionResolution =
  | { status: "pending" }
  | { status: "executed"; transactionHash: string }
  | {
      status: "terminal"
      transactionStatus: "CANCELLED" | "FAILED"
      transactionHash?: string
    }

export const getSafeTransactionResolution = (
  transaction: SafeTransactionDetails | null | undefined,
): SafeTransactionResolution => {
  if (
    transaction?.txStatus === "CANCELLED" ||
    transaction?.txStatus === "FAILED"
  ) {
    return {
      status: "terminal",
      transactionStatus: transaction.txStatus,
      transactionHash: transaction.txHash ?? undefined,
    }
  }
  if (transaction?.txHash) {
    return { status: "executed", transactionHash: transaction.txHash }
  }
  return { status: "pending" }
}

export class SafeTransactionTerminalError extends Error {
  constructor(
    readonly safeTxHash: string,
    readonly transactionStatus: "CANCELLED" | "FAILED",
    readonly transactionHash?: string,
  ) {
    super(`Safe transaction ${transactionStatus.toLowerCase()}`)
    this.name = "SafeTransactionTerminalError"
  }
}

export const isFinalSafeTransactionError = (error: unknown) =>
  error instanceof SafeTransactionTerminalError ||
  (error instanceof Error && error.name === "TransactionRevertedError")

const SAFE_EXECUTION_POLL_INTERVAL_MS = 1000
const SAFE_EXECUTION_SLOW_POLL_INTERVAL_MS = 5000
const SAFE_EXECUTION_FAST_POLL_WINDOW_MS = 60_000
const SAFE_EXECUTION_SERVICE_FAILURE_GRACE_MS = 120_000
const SAFE_EXECUTION_TIMEOUT_MS = 1_800_000
const SAFE_OUTCOME_GRACE_MS = 15_000

const createSafeExecutionTimeoutError = (
  safeTxHash: string,
  timeoutMs: number,
  txId?: string,
) =>
  Object.assign(
    Error(
      `Safe transaction ${safeTxHash} has not executed after ${Math.round(
        timeoutMs / 1000,
      )}s. Check the proposal in Safe.`,
    ),
    { name: "SafeExecutionTimeoutError", txId },
  )

export const isSafeExecutionTimeoutError = (
  error: unknown,
): error is Error & { txId?: string } =>
  error instanceof Error && error.name === "SafeExecutionTimeoutError"

export type SafeTransactionExecutionOptions = {
  /** Poll cadence for the first `fastPollWindowMs`. */
  pollIntervalMs?: number
  /** Cadence after that. Defaults to `pollIntervalMs`, i.e. no backoff at all. */
  slowPollIntervalMs?: number
  fastPollWindowMs?: number
  /**
   * Wall clock measured from the first of a run of transport failures. The
   * default of 0 rejects on the very first one, which is the existing contract
   * `useDeployV2Market` and `useCreateWrapper` resume flows are written against.
   * The original error is always rethrown unchanged, so no caller has to learn
   * a new error class to keep working.
   */
  serviceFailureGraceMs?: number
  /**
   * Wall clock from the first poll. `undefined` waits indefinitely, which is the
   * existing contract for callers that own their own resume UI.
   */
  timeoutMs?: number
  onWaiting?: (elapsedMs: number) => void
}

/**
 * The one Safe execution poller. It is terminal-aware, so a CANCELLED or FAILED
 * proposal rejects instead of being waited on forever.
 */
export const waitForSafeTransactionExecution = async (
  sdk: SafeSdkLike,
  safeTxHash: string,
  {
    pollIntervalMs = SAFE_EXECUTION_POLL_INTERVAL_MS,
    slowPollIntervalMs = pollIntervalMs,
    fastPollWindowMs = Number.POSITIVE_INFINITY,
    serviceFailureGraceMs = 0,
    timeoutMs,
    onWaiting,
  }: SafeTransactionExecutionOptions = {},
): Promise<string> => {
  const startedAt = Date.now()
  let firstFailureAt: number | undefined

  /* eslint-disable no-await-in-loop */
  for (;;) {
    const elapsedMs = Date.now() - startedAt
    if (timeoutMs !== undefined && elapsedMs >= timeoutMs) {
      throw createSafeExecutionTimeoutError(safeTxHash, timeoutMs)
    }

    try {
      const request = sdk.txs.getBySafeTxHash(safeTxHash)
      // checking the clock after the SDK call is useless if the call never
      // comes back. bound the call itself or we've just renamed the hang.
      let transaction: SafeTransactionDetails | null | undefined
      if (timeoutMs === undefined) {
        transaction = await request
      } else {
        const result = await waitUpTo(request, timeoutMs - elapsedMs)
        if (result === WAIT_TIMED_OUT) {
          throw createSafeExecutionTimeoutError(safeTxHash, timeoutMs)
        }
        transaction = result
      }
      const resolution = getSafeTransactionResolution(transaction)
      firstFailureAt = undefined
      if (resolution.status === "executed") {
        return resolution.transactionHash
      }
      if (resolution.status === "terminal") {
        throw new SafeTransactionTerminalError(
          safeTxHash,
          resolution.transactionStatus,
          resolution.transactionHash,
        )
      }
    } catch (error) {
      if (
        error instanceof SafeTransactionTerminalError ||
        (error instanceof Error && error.name === "SafeExecutionTimeoutError")
      ) {
        throw error
      }
      if (firstFailureAt === undefined) firstFailureAt = Date.now()
      if (Date.now() - firstFailureAt >= serviceFailureGraceMs) throw error
    }

    onWaiting?.(elapsedMs)
    await delay(
      elapsedMs < fastPollWindowMs ? pollIntervalMs : slowPollIntervalMs,
    )
  }
  /* eslint-enable no-await-in-loop */
}

const APPROVAL_CONFIRMATION_POLL_INTERVAL_MS = 1000
export const APPROVAL_CONFIRMATION_TIMEOUT_MS = 300_000
const APPROVAL_ALLOWANCE_GRACE_MS = 15_000
const APPROVAL_ALLOWANCE_RECONCILIATION_MS = 15_000
const APPROVAL_READ_RETRY_MS = 15_000

export const waitForSafeTransaction = async (
  sdk: SafeAppsSDK,
  safeTxHash: string,
  onTransactionHash?: (hash: string) => void,
): Promise<string> => {
  const startedAt = Date.now()
  let lastResponseAt = startedAt
  let hash: string | undefined
  const readStatus = createPolledRead(
    () => sdk.txs.getBySafeTxHash(safeTxHash),
    APPROVAL_READ_RETRY_MS,
  )
  /* eslint-disable no-await-in-loop */
  for (;;) {
    const read = await readStatus(SAFE_EXECUTION_POLL_INTERVAL_MS)
    const elapsed = Date.now() - startedAt
    if (read.status === "value" && read.value?.txStatus) {
      lastResponseAt = Date.now()
      const { txHash, txStatus } = read.value
      if (txHash && hash !== txHash) {
        hash = txHash
        onTransactionHash?.(hash)
      }
      if (txStatus === "CANCELLED" || txStatus === "FAILED") {
        throw new SafeTransactionTerminalError(safeTxHash, txStatus, hash)
      }
      // A mined Safe transaction can still have failed inside execTransaction.
      if (txStatus === "SUCCESS" && hash) break
    } else if (
      Date.now() - lastResponseAt >=
      SAFE_EXECUTION_SERVICE_FAILURE_GRACE_MS
    ) {
      throw read.status === "error"
        ? read.error
        : Error(`Safe service did not confirm ${safeTxHash}`)
    }
    if (elapsed >= SAFE_EXECUTION_TIMEOUT_MS)
      throw createSafeExecutionTimeoutError(safeTxHash, elapsed)
    await delay(
      elapsed < SAFE_EXECUTION_FAST_POLL_WINDOW_MS
        ? SAFE_EXECUTION_POLL_INTERVAL_MS
        : SAFE_EXECUTION_SLOW_POLL_INTERVAL_MS,
    )
  }

  const deadline = Date.now() + SAFE_EXECUTION_SERVICE_FAILURE_GRACE_MS
  const executionHash = hash
  const readReceipt = createPolledRead(
    () => sdk.eth.getTransactionReceipt([executionHash]),
    APPROVAL_READ_RETRY_MS,
  )
  while (Date.now() < deadline) {
    const receipt = await readReceipt(SAFE_EXECUTION_POLL_INTERVAL_MS)
    if (receipt.status === "value" && receipt.value != null) {
      assertTransactionSucceeded(receipt.value, executionHash)
      return executionHash
    }
    await delay(SAFE_EXECUTION_POLL_INTERVAL_MS)
  }
  /* eslint-enable no-await-in-loop */
  throw Error(
    `Could not confirm the Safe transaction receipt: ${executionHash}`,
  )
}

const createApprovalConfirmationTimeoutError = (
  transactionHash: string,
  cause?: unknown,
) => {
  const error = Error(`Approval confirmation timed out: ${transactionHash}`)
  error.name = "ApprovalConfirmationTimeoutError"
  if (cause !== undefined) {
    error.cause = cause
  }
  return error
}

const createApprovalAllowanceMismatchError = (transactionHash: string) => {
  const error = Error(
    `Approval transaction succeeded but allowance is still insufficient:` +
      ` ${transactionHash}`,
  )
  error.name = "ApprovalAllowanceMismatchError"
  return error
}

export const isApprovalAllowanceMismatchError = (error: unknown) =>
  error instanceof Error && error.name === "ApprovalAllowanceMismatchError"

export const isApprovalConfirmationTimeoutError = (error: unknown) =>
  error instanceof Error && error.name === "ApprovalConfirmationTimeoutError"

export const isApprovalAllowanceSufficient = (
  allowance: bigint,
  requiredAllowance: bigint,
): boolean =>
  requiredAllowance === BigInt(0)
    ? allowance === BigInt(0)
    : allowance >= requiredAllowance

export type ApprovalConfirmation = {
  transactionHash: string
  confirmedBy: "receipt" | "allowance"
  receipt?: unknown
}

export const waitForApproval = async ({
  provider,
  hash,
  isAllowanceSufficient,
  safeConnected = false,
  safeSdk,
  onTransactionHash,
  onWaitingForSafeExecution,
  replacement,
  pollingIntervalMs = APPROVAL_CONFIRMATION_POLL_INTERVAL_MS,
  timeoutMs = APPROVAL_CONFIRMATION_TIMEOUT_MS,
  safeExecutionTimeoutMs = SAFE_EXECUTION_TIMEOUT_MS,
  safeOutcomeGraceMs = SAFE_OUTCOME_GRACE_MS,
  allowanceGraceMs = APPROVAL_ALLOWANCE_GRACE_MS,
  allowanceReconciliationMs = APPROVAL_ALLOWANCE_RECONCILIATION_MS,
}: {
  provider: unknown
  hash: TransactionHashLike
  isAllowanceSufficient: () => Promise<boolean>
  safeConnected?: boolean
  safeSdk?: SafeSdkLike
  onTransactionHash?: (hash: string) => void
  onWaitingForSafeExecution?: (elapsedMs: number) => void
  replacement?: Promise<string | undefined>
  pollingIntervalMs?: number
  timeoutMs?: number
  safeExecutionTimeoutMs?: number
  safeOutcomeGraceMs?: number
  allowanceGraceMs?: number
  allowanceReconciliationMs?: number
}): Promise<ApprovalConfirmation> => {
  if (safeConnected && !safeSdk) {
    throw Error("No Safe SDK")
  }
  if (!isTransactionReceiptRequestProvider(provider)) {
    throw Error("No provider available to confirm the approval transaction")
  }

  const submittedHash = toTransactionHashString(hash)
  const startedAt = Date.now()
  let transactionHash: string | undefined = safeConnected
    ? undefined
    : submittedHash
  let transactionKnownAt = transactionHash ? startedAt : undefined
  let successfulReceipt: unknown
  let receiptConfirmedAt: number | undefined
  let allowanceReadyAt: number | undefined
  let allowanceObserved: boolean | undefined
  let safeOutcomeConfirmed = !safeConnected
  let safeTxId: string | undefined
  let safeOutcomeGraceStartedAt: number | undefined
  let firstSafeFailureAt: number | undefined
  let lastSafeError: unknown
  let lastReceiptError: unknown
  let lastAllowanceError: unknown

  if (transactionHash) onTransactionHash?.(transactionHash)

  let cancellation: { error: unknown } | undefined
  replacement?.then(
    (replacementHash) => {
      if (replacementHash) {
        transactionHash = replacementHash
        onTransactionHash?.(replacementHash)
      }
    },
    (error) => {
      cancellation = { error }
    },
  )

  const readSafe = createPolledRead(() => {
    if (!safeSdk) throw Error("No Safe SDK")
    return safeSdk.txs.getBySafeTxHash(submittedHash)
  }, APPROVAL_READ_RETRY_MS)
  const readReceipt = createPolledRead(() => {
    const hashToRead = transactionHash
    if (!hashToRead) throw Error("No transaction hash")
    return provider.request({
      method: "eth_getTransactionReceipt",
      params: [hashToRead],
    })
  }, APPROVAL_READ_RETRY_MS)
  const readAllowance = createPolledRead(
    isAllowanceSufficient,
    APPROVAL_READ_RETRY_MS,
  )
  const allowanceFailure = () =>
    allowanceObserved === false
      ? createApprovalAllowanceMismatchError(transactionHash ?? submittedHash)
      : createApprovalConfirmationTimeoutError(
          transactionHash ?? submittedHash,
          lastAllowanceError,
        )

  /* eslint-disable no-await-in-loop */
  for (;;) {
    const readTimeoutMs = Math.max(1, pollingIntervalMs)
    const [allowanceRead, safeRead, receiptRead] = await Promise.all([
      readAllowance(readTimeoutMs),
      safeConnected && safeSdk && !safeOutcomeConfirmed
        ? readSafe(readTimeoutMs)
        : Promise.resolve(undefined),
      transactionHash ? readReceipt(readTimeoutMs) : Promise.resolve(undefined),
    ])
    const observedAt = Date.now()
    if (cancellation) throw cancellation.error

    if (safeRead) {
      if (safeRead.status === "value") {
        firstSafeFailureAt = undefined
        lastSafeError = undefined
        safeTxId = safeRead.value?.txId ?? safeTxId
        const resolution = getSafeTransactionResolution(safeRead.value)
        if (resolution.status === "terminal") {
          const error = new SafeTransactionTerminalError(
            submittedHash,
            resolution.transactionStatus,
            resolution.transactionHash,
          )
          if (error.transactionHash) onTransactionHash?.(error.transactionHash)
          throw error
        }
        if (resolution.status === "executed" && !transactionHash) {
          transactionHash = resolution.transactionHash
          transactionKnownAt = observedAt
          onTransactionHash?.(transactionHash)
        }
        safeOutcomeConfirmed =
          resolution.status === "executed" &&
          safeRead.value?.txStatus === "SUCCESS"
      } else {
        firstSafeFailureAt ??= observedAt
        lastSafeError =
          safeRead.status === "error"
            ? safeRead.error
            : Error(`Safe service did not respond for ${submittedHash}`)
      }
    }

    if (receiptRead?.status === "value") {
      lastReceiptError = undefined
      if (receiptRead.value) {
        assertTransactionSucceeded(receiptRead.value, transactionHash)
        successfulReceipt = receiptRead.value
        receiptConfirmedAt ??= observedAt
      }
    } else if (receiptRead?.status === "error") {
      lastReceiptError = receiptRead.error
    }

    if (allowanceRead.status === "value") {
      allowanceObserved = allowanceRead.value
      lastAllowanceError = undefined
      if (allowanceRead.value) allowanceReadyAt ??= observedAt
      else allowanceReadyAt = undefined
    } else if (allowanceRead.status === "error") {
      lastAllowanceError = allowanceRead.error
    }

    if (
      successfulReceipt !== undefined &&
      allowanceReadyAt === undefined &&
      receiptConfirmedAt !== undefined &&
      observedAt - receiptConfirmedAt >= allowanceReconciliationMs
    ) {
      throw allowanceFailure()
    }

    if (allowanceReadyAt !== undefined) {
      if (successfulReceipt === undefined) {
        if (
          allowanceRead.status === "value" &&
          observedAt - allowanceReadyAt >= allowanceGraceMs
        ) {
          return {
            transactionHash: transactionHash ?? submittedHash,
            confirmedBy: "allowance",
          }
        }
      } else if (safeOutcomeConfirmed) {
        return {
          transactionHash: transactionHash ?? submittedHash,
          confirmedBy: "receipt",
          receipt: successfulReceipt,
        }
      } else {
        safeOutcomeGraceStartedAt ??= observedAt
        if (observedAt - safeOutcomeGraceStartedAt >= safeOutcomeGraceMs) {
          return {
            transactionHash: transactionHash ?? submittedHash,
            confirmedBy: "allowance",
            receipt: successfulReceipt,
          }
        }
      }
    } else {
      safeOutcomeGraceStartedAt = undefined
    }

    if (
      firstSafeFailureAt !== undefined &&
      observedAt - firstSafeFailureAt >= SAFE_EXECUTION_SERVICE_FAILURE_GRACE_MS
    ) {
      throw lastSafeError
    }
    if (
      safeConnected &&
      !transactionHash &&
      observedAt - startedAt >= safeExecutionTimeoutMs
    ) {
      throw createSafeExecutionTimeoutError(
        submittedHash,
        safeExecutionTimeoutMs,
        safeTxId,
      )
    }
    if (
      transactionKnownAt !== undefined &&
      observedAt - transactionKnownAt >= timeoutMs
    ) {
      throw successfulReceipt === undefined
        ? createApprovalConfirmationTimeoutError(
            transactionHash ?? submittedHash,
            lastReceiptError ?? lastAllowanceError,
          )
        : allowanceFailure()
    }

    if (safeConnected && !transactionHash) {
      onWaitingForSafeExecution?.(observedAt - startedAt)
    }
    const nextPollMs =
      safeConnected &&
      !transactionHash &&
      observedAt - startedAt >= SAFE_EXECUTION_FAST_POLL_WINDOW_MS
        ? Math.max(pollingIntervalMs, SAFE_EXECUTION_SLOW_POLL_INTERVAL_MS)
        : pollingIntervalMs
    await delay(nextPollMs)
  }
  /* eslint-enable no-await-in-loop */
}

export const waitForSubmittedTransaction = async ({
  provider,
  hash,
  safeConnected,
  safeSdk,
}: {
  provider: unknown
  hash: TransactionHashLike
  safeConnected?: boolean
  safeSdk?: SafeSdkLike
}): Promise<{ hash: string; receipt: TransactionReceipt }> => {
  if (!isWaitForTransactionProvider(provider)) {
    throw Error("No provider available to wait for transaction")
  }
  if (safeConnected && !safeSdk) {
    throw Error("No Safe SDK")
  }
  const submittedHash = toTransactionHashString(hash)
  const transactionHash =
    safeConnected && safeSdk
      ? await waitForSafeTransactionExecution(safeSdk, submittedHash)
      : submittedHash
  const receipt = await provider.waitForTransaction(transactionHash)
  return {
    hash: transactionHash,
    receipt: assertTransactionSucceeded(receipt, transactionHash),
  }
}
