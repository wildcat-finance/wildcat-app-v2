import type { JsonRpcSigner } from "@ethersproject/providers"
import type SafeAppsSDK from "@safe-global/safe-apps-sdk"
import type { Token, TokenAmount } from "@wildcatfi/wildcat-sdk"
import { BigNumber } from "ethers"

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

type TransactionReceiptRequestProvider = {
  request: (args: {
    method: "eth_getTransactionReceipt"
    params: [string]
  }) => Promise<unknown>
}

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
  | { status: "value"; value: T; startedAt: number }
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
      const startedAt = Date.now()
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
          (value) => finish({ status: "value", value, startedAt }),
          (error) => finish({ status: "error", error }),
        )
      current = { id, startedAt, done }
    }
    if (!settled && current) await waitUpTo(current.done, timeoutMs)
    const result: TimedRead<T> = settled ?? { status: "timeout" }
    settled = undefined
    return result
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

const APPROVAL_CONFIRMATION_POLL_INTERVAL_MS = 1000
const APPROVAL_CONFIRMATION_TIMEOUT_MS = 300_000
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
  hash: string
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

  const submittedHash = hash
  const startedAt = Date.now()
  let transactionHash: string | undefined = safeConnected
    ? undefined
    : submittedHash
  let transactionKnownAt = transactionHash ? startedAt : undefined
  let successfulReceipt: unknown
  let receiptConfirmedAt: number | undefined
  let allowanceReadyAt: number | undefined
  let allowanceObservedAfterReceipt: boolean | undefined
  let safeOutcomeConfirmed = !safeConnected
  let safeTxId: string | undefined
  let safeOutcomeGraceStartedAt: number | undefined
  let firstSafeFailureAt: number | undefined
  let lastSafeError: unknown
  let lastReceiptError: unknown
  let lastAllowanceError: unknown

  const createReceiptReader = (hashToRead: string) =>
    createPolledRead(
      () =>
        provider.request({
          method: "eth_getTransactionReceipt",
          params: [hashToRead],
        }),
      APPROVAL_READ_RETRY_MS,
    )
  let readReceipt = transactionHash
    ? createReceiptReader(transactionHash)
    : undefined
  const createAllowanceReader = () =>
    createPolledRead(isAllowanceSufficient, APPROVAL_READ_RETRY_MS)
  let readAllowance = createAllowanceReader()
  let isReplacement = false

  const setActiveTransactionHash = (nextHash: string, knownAt: number) => {
    if (nextHash === transactionHash) return
    if (transactionHash !== undefined) {
      // Discard both completed and in-flight reads from the previous execution.
      isReplacement = true
      readAllowance = createAllowanceReader()
      allowanceReadyAt = undefined
      lastAllowanceError = undefined
      safeOutcomeGraceStartedAt = undefined
    }
    transactionHash = nextHash
    transactionKnownAt ??= knownAt
    successfulReceipt = undefined
    receiptConfirmedAt = undefined
    allowanceObservedAfterReceipt = undefined
    lastReceiptError = undefined
    readReceipt = createReceiptReader(nextHash)
    onTransactionHash?.(nextHash)
  }

  if (transactionHash) onTransactionHash?.(transactionHash)

  let cancellation: { error: unknown } | undefined
  replacement?.then(
    (replacementHash) => {
      if (replacementHash) {
        setActiveTransactionHash(replacementHash, Date.now())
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
  const allowanceFailure = () =>
    allowanceObservedAfterReceipt === false
      ? createApprovalAllowanceMismatchError(transactionHash ?? submittedHash)
      : createApprovalConfirmationTimeoutError(
          transactionHash ?? submittedHash,
          lastAllowanceError,
        )

  /* eslint-disable no-await-in-loop */
  for (;;) {
    const hadReceiptBeforePoll = receiptConfirmedAt !== undefined
    const receiptPollHash = transactionHash
    const receiptReader = readReceipt
    const allowanceReader = readAllowance
    const readTimeoutMs = Math.max(1, pollingIntervalMs)
    const [allowanceRead, safeRead, receiptRead] = await Promise.all([
      allowanceReader(readTimeoutMs),
      safeConnected && safeSdk && !safeOutcomeConfirmed
        ? readSafe(readTimeoutMs)
        : Promise.resolve(undefined),
      receiptPollHash && receiptReader
        ? receiptReader(readTimeoutMs)
        : Promise.resolve(undefined),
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
        if (resolution.status === "executed") {
          setActiveTransactionHash(resolution.transactionHash, observedAt)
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

    if (receiptPollHash === transactionHash) {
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
    }

    const currentAllowance =
      allowanceReader === readAllowance ? allowanceRead : undefined
    if (currentAllowance?.status === "value") {
      if (
        hadReceiptBeforePoll &&
        receiptConfirmedAt !== undefined &&
        currentAllowance.startedAt >= receiptConfirmedAt
      ) {
        allowanceObservedAfterReceipt = currentAllowance.value
      }
      lastAllowanceError = undefined
      if (currentAllowance.value) allowanceReadyAt ??= observedAt
      else allowanceReadyAt = undefined
    } else if (currentAllowance?.status === "error") {
      lastAllowanceError = currentAllowance.error
    }

    // A replacement receipt needs its own fresh allowance confirmation.
    if (
      isReplacement &&
      successfulReceipt !== undefined &&
      allowanceObservedAfterReceipt !== true
    ) {
      allowanceReadyAt = undefined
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
          currentAllowance?.status === "value" &&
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

type JsonRpcSendProvider = {
  send: (method: string, params: Array<unknown>) => Promise<unknown>
}

export const toReceiptRequestProvider = (
  provider: JsonRpcSendProvider,
): TransactionReceiptRequestProvider => ({
  request: ({ method, params }) => provider.send(method, params),
})

// Ethers normally looks up the transaction before returning its hash. Run its
// nonce replacement check alongside the receipt and allowance reads instead.
const watchApprovalReplacement = async (
  { provider }: JsonRpcSigner,
  hash: string,
  signal: AbortSignal,
) => {
  const deadline = Date.now() + APPROVAL_CONFIRMATION_TIMEOUT_MS
  let startBlock: number | undefined
  /* eslint-disable no-await-in-loop */
  while (!signal.aborted && Date.now() < deadline) {
    try {
      if (startBlock === undefined) {
        startBlock = await provider.getBlockNumber()
        if (signal.aborted) return undefined
      }
      const tx = await provider.getTransaction(hash)
      if (signal.aborted) return undefined
      if (tx?.to) {
        const { from, nonce, to, data, value } = tx
        // Ethers v5's public hash-only wait omits the nonce replacement check.
        // eslint-disable-next-line no-underscore-dangle
        await provider._waitForTransaction(
          hash,
          1,
          Math.max(1, deadline - Date.now()),
          {
            startBlock,
            from,
            nonce,
            to,
            data,
            value,
          },
        )
        return undefined
      }
    } catch (error) {
      const replacement = error as {
        code?: string
        cancelled?: boolean
        receipt?: { transactionHash?: string }
      } | null
      if (!signal.aborted && replacement?.code === "TRANSACTION_REPLACED") {
        if (replacement.cancelled) throw error
        if (typeof replacement.receipt?.transactionHash === "string") {
          return replacement.receipt.transactionHash
        }
        return undefined
      }
    }
    if (!signal.aborted && Date.now() < deadline) {
      await delay(provider.pollingInterval)
    }
  }
  /* eslint-enable no-await-in-loop */
  return undefined
}

export const approveToken = async ({
  signer,
  token,
  owner,
  spender,
  amount,
  resetFirst,
  safeSdk,
  onTransactionHash,
  onWaitingForSafeExecution,
}: {
  signer: JsonRpcSigner
  token: Token
  owner: string
  spender: string
  amount: TokenAmount
  resetFirst?: boolean
  safeSdk?: SafeAppsSDK
  onTransactionHash?: (hash: string) => void
  onWaitingForSafeExecution?: (elapsedMs: number) => void
}) => {
  const approval = (value: BigNumber) => ({
    to: token.address,
    data: token.contract.interface.encodeFunctionData("approve", [
      spender,
      value,
    ]),
    value: "0",
  })
  const confirm = (
    hash: string,
    value: BigNumber,
    replacement?: Promise<string | undefined>,
  ) =>
    waitForApproval({
      hash,
      provider: toReceiptRequestProvider(signer.provider),
      isAllowanceSufficient: async () => {
        const allowance = await token.contract.allowance(owner, spender)
        return isApprovalAllowanceSufficient(
          allowance.toBigInt(),
          value.toBigInt(),
        )
      },
      safeConnected: !!safeSdk,
      safeSdk,
      onTransactionHash,
      onWaitingForSafeExecution,
      replacement,
    })
  const zero = BigNumber.from(0)
  if (safeSdk) {
    const txs = resetFirst
      ? [approval(zero), approval(amount.raw)]
      : [approval(amount.raw)]
    const { safeTxHash } = await safeSdk.txs.send({ txs })
    return confirm(safeTxHash, amount.raw)
  }
  const send = async (value: BigNumber) => {
    const hash = await signer.sendUncheckedTransaction(approval(value))
    const stop = new AbortController()
    try {
      return await confirm(
        hash,
        value,
        watchApprovalReplacement(signer, hash, stop.signal),
      )
    } finally {
      stop.abort()
    }
  }
  if (resetFirst) await send(zero)
  return send(amount.raw)
}
