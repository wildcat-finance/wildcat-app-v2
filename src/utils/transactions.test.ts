import type SafeAppsSDK from "@safe-global/safe-apps-sdk"
import { Token } from "@wildcatfi/wildcat-sdk"
import { providers, utils } from "ethers"

import {
  approveToken,
  waitForApproval,
  waitForSafeTransaction,
} from "./transactions"

const owner = "0x0000000000000000000000000000000000000011"
const spender = "0x0000000000000000000000000000000000000022"
const asset = "0x0000000000000000000000000000000000000033"
const hash = `0x${"44".repeat(32)}`
const safeHash = `0x${"55".repeat(32)}`
const success = { status: "0x1" }
const tokenInterface = new utils.Interface([
  "function approve(address,uint256)",
])
const delayed = <T>(value: T, ms: number) =>
  new Promise<T>((resolve) => {
    setTimeout(() => resolve(value), ms)
  })

const makeSafe = () => {
  const getBySafeTxHash = jest
    .fn()
    .mockResolvedValue({ txStatus: "SUCCESS", txHash: hash })
  const getTransactionReceipt = jest.fn().mockResolvedValue(success)
  const sdk = {
    txs: { getBySafeTxHash },
    eth: { getTransactionReceipt },
  } as unknown as SafeAppsSDK
  return { sdk, getBySafeTxHash, getTransactionReceipt }
}

const makeApproval = () => {
  const provider = new providers.JsonRpcProvider()
  const signer = provider.getSigner(owner)
  jest.spyOn(provider, "getBlockNumber").mockResolvedValue(10)
  const lookup = jest
    .spyOn(provider, "getTransaction")
    .mockImplementation(jest.fn().mockResolvedValue(null))
  const receipt = jest.spyOn(provider, "send").mockResolvedValue(success)
  const broadcast = jest
    .spyOn(signer, "sendUncheckedTransaction")
    .mockResolvedValue(hash)
  const token = new Token(1, asset, "Test token", "TEST", 6, false, signer)
  const amount = token.getAmount(10)
  const allowance = jest.fn().mockResolvedValue(amount.raw)
  Reflect.set(token, "_contract", { interface: tokenInterface, allowance })
  const onTransactionHash = jest.fn()
  const approve = () =>
    approveToken({ signer, token, owner, spender, amount, onTransactionHash })
  return {
    approve,
    amount,
    broadcast,
    onTransactionHash,
    receipt,
    allowance,
    provider,
    lookup,
  }
}

describe("approval confirmation", () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  it("starts confirmation at broadcast while the sender's transaction lookup is empty", async () => {
    const {
      approve,
      amount,
      broadcast,
      onTransactionHash,
      receipt,
      allowance,
    } = makeApproval()
    await expect(approve()).resolves.toMatchObject({
      confirmedBy: "receipt",
      transactionHash: hash,
    })
    expect(broadcast).toHaveBeenCalledWith({
      to: asset,
      data: tokenInterface.encodeFunctionData("approve", [spender, amount.raw]),
      value: "0",
    })
    expect(onTransactionHash).toHaveBeenCalledWith(hash)
    expect(receipt).toHaveBeenCalledWith("eth_getTransactionReceipt", [hash])
    expect(allowance).toHaveBeenCalledWith(owner, spender)
  })

  it.each([true, false])(
    "reconciles a mined replacement (cancelled = %s)",
    async (cancelled) => {
      const {
        approve,
        lookup,
        provider,
        receipt,
        onTransactionHash,
        allowance,
      } = makeApproval()
      const replacementHash = `0x${"66".repeat(32)}`
      lookup.mockResolvedValue({
        from: owner,
        to: asset,
        nonce: 2,
      } as providers.TransactionResponse)
      const error = Object.assign(Error("transaction replaced"), {
        code: "TRANSACTION_REPLACED",
        cancelled,
        receipt: { transactionHash: replacementHash },
      })
      jest.spyOn(provider, "_waitForTransaction").mockRejectedValue(error)
      receipt.mockImplementation(async (_, [requested]) =>
        requested === replacementHash ? success : null,
      )
      const result = approve()
      const done = cancelled
        ? expect(result).rejects.toBe(error)
        : expect(result).resolves.toMatchObject({
            confirmedBy: "receipt",
            transactionHash: replacementHash,
          })
      await jest.advanceTimersByTimeAsync(3000)
      await done
      if (!cancelled) {
        expect(onTransactionHash).toHaveBeenLastCalledWith(replacementHash)
        expect(allowance).toHaveBeenCalledWith(owner, spender)
      }
    },
  )

  it("accepts slow receipts and allowance reads after a retry has started", async () => {
    const receipt = jest.fn(() => delayed(success, 20_000))
    const allowance = jest.fn(() => delayed(true, 20_000))
    const done = expect(
      waitForApproval({
        provider: { request: receipt },
        hash,
        isAllowanceSufficient: allowance,
      }),
    ).resolves.toMatchObject({ confirmedBy: "receipt", transactionHash: hash })
    await jest.advanceTimersByTimeAsync(23_000)
    await done
    expect(receipt.mock.calls.length).toBeGreaterThan(1)
    expect(allowance.mock.calls.length).toBeGreaterThan(1)
  })

  it("ignores an older sufficient allowance after a newer read finds it insufficient", async () => {
    const allowance = jest
      .fn()
      .mockImplementationOnce(() => delayed(true, 20_000))
      .mockResolvedValue(false)
    const done = expect(
      waitForApproval({
        provider: { request: async () => success },
        hash,
        isAllowanceSufficient: allowance,
        allowanceReconciliationMs: 25_000,
      }),
    ).rejects.toMatchObject({ name: "ApprovalAllowanceMismatchError" })
    await jest.advanceTimersByTimeAsync(27_000)
    await done
  })

  it("reports timeout instead of allowance mismatch when post-receipt allowance reads fail", async () => {
    const receipt = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValue(success)
    const allowance = jest
      .fn()
      .mockResolvedValueOnce(false)
      .mockRejectedValue(new Error("RPC unavailable"))
    const done = expect(
      waitForApproval({
        provider: { request: receipt },
        hash,
        isAllowanceSufficient: allowance,
        allowanceReconciliationMs: 15_000,
      }),
    ).rejects.toMatchObject({ name: "ApprovalConfirmationTimeoutError" })
    await jest.advanceTimersByTimeAsync(21_000)
    await done
  })

  it.each(["cached", "same poll", "in flight", "receipt poll"])(
    "discards sufficient allowance when Safe replaces the execution hash (%s)",
    async (timing) => {
      const { sdk, getBySafeTxHash } = makeSafe()
      const nextHash = `0x${"99".repeat(32)}`
      const pending = { txStatus: "AWAITING_EXECUTION", txHash: hash }
      getBySafeTxHash
        .mockResolvedValueOnce(pending)
        .mockResolvedValueOnce(pending)
        .mockResolvedValue({ txStatus: "SUCCESS", txHash: nextHash })
      const allowance = jest
        .fn()
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(timing === "cached")
        .mockImplementationOnce(() => {
          if (timing === "in flight") return delayed(true, 1500)
          if (timing === "same poll") return Promise.resolve(true)
          return Promise.reject(new Error("RPC unavailable"))
        })
        .mockImplementationOnce(async () => {
          if (timing === "receipt poll") return true
          throw new Error("RPC unavailable")
        })
        .mockResolvedValue(false)
      const done = expect(
        waitForApproval({
          provider: {
            request: async ({ params }: { params: [string] }) =>
              params[0] === nextHash ? success : null,
          },
          hash: safeHash,
          safeConnected: true,
          safeSdk: sdk,
          isAllowanceSufficient: allowance,
        }),
      ).rejects.toMatchObject({ name: "ApprovalAllowanceMismatchError" })
      await jest.advanceTimersByTimeAsync(21_000)
      await done
    },
  )

  it("restarts the allowance-only grace period after a Safe replacement", async () => {
    const { sdk, getBySafeTxHash } = makeSafe()
    const nextHash = `0x${"aa".repeat(32)}`
    const pending = { txStatus: "AWAITING_EXECUTION", txHash: hash }
    getBySafeTxHash
      .mockResolvedValueOnce(pending)
      .mockResolvedValueOnce(pending)
      .mockResolvedValue({ txStatus: "SUCCESS", txHash: nextHash })
    const confirmed = jest.fn()
    const result = waitForApproval({
      provider: { request: async () => null },
      hash: safeHash,
      safeConnected: true,
      safeSdk: sdk,
      isAllowanceSufficient: async () => true,
      allowanceGraceMs: 2000,
    })
    result.then(confirmed)
    // B arrives at 2s. Its first independent allowance read starts at 3s.
    await jest.advanceTimersByTimeAsync(4999)
    expect(confirmed).not.toHaveBeenCalled()
    await jest.advanceTimersByTimeAsync(1)
    await expect(result).resolves.toEqual({
      transactionHash: nextHash,
      confirmedBy: "allowance",
    })
  })

  it("follows an updated Safe execution txHash during approval confirmation", async () => {
    const { sdk, getBySafeTxHash } = makeSafe()
    const replacedHash = `0x${"77".repeat(32)}`
    const onTransactionHash = jest.fn()
    getBySafeTxHash
      .mockResolvedValueOnce({ txStatus: "AWAITING_EXECUTION", txHash: hash })
      .mockResolvedValue({ txStatus: "SUCCESS", txHash: replacedHash })
    const receipt = jest.fn(async ({ params }: { params?: Array<unknown> }) =>
      params?.[0] === replacedHash ? success : null,
    )
    const done = expect(
      waitForApproval({
        provider: { request: receipt },
        hash: safeHash,
        isAllowanceSufficient: async () => true,
        safeConnected: true,
        safeSdk: sdk,
        onTransactionHash,
      }),
    ).resolves.toMatchObject({
      confirmedBy: "receipt",
      transactionHash: replacedHash,
    })
    await jest.advanceTimersByTimeAsync(6_000)
    await done
    expect(onTransactionHash).toHaveBeenCalledWith(hash)
    expect(onTransactionHash).toHaveBeenLastCalledWith(replacedHash)
  })

  it("ignores a reverted receipt for an old Safe txHash when Safe reports a replacement txHash", async () => {
    const { sdk, getBySafeTxHash } = makeSafe()
    const replacedHash = `0x${"88".repeat(32)}`
    const onTransactionHash = jest.fn()
    getBySafeTxHash
      .mockResolvedValueOnce({ txStatus: "AWAITING_EXECUTION", txHash: hash })
      .mockResolvedValue({ txStatus: "SUCCESS", txHash: replacedHash })
    const receipt = jest.fn(async ({ params }: { params?: Array<unknown> }) =>
      params?.[0] === replacedHash ? success : { status: "0x0" },
    )
    const done = expect(
      waitForApproval({
        provider: { request: receipt },
        hash: safeHash,
        isAllowanceSufficient: async () => true,
        safeConnected: true,
        safeSdk: sdk,
        onTransactionHash,
      }),
    ).resolves.toMatchObject({
      confirmedBy: "receipt",
      transactionHash: replacedHash,
    })
    await jest.advanceTimersByTimeAsync(9_000)
    await done
    expect(onTransactionHash).toHaveBeenLastCalledWith(replacedHash)
  })
})

describe("Safe execution", () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  it.each(["FAILED", "CANCELLED"])(
    "stops on %s even if the service returns a mined hash",
    async (txStatus) => {
      const { sdk, getBySafeTxHash, getTransactionReceipt } = makeSafe()
      getBySafeTxHash.mockResolvedValue({ txStatus, txHash: hash })
      const onTransactionHash = jest.fn()
      await expect(
        waitForSafeTransaction(sdk, safeHash, onTransactionHash),
      ).rejects.toMatchObject({
        name: "SafeTransactionTerminalError",
        transactionStatus: txStatus,
      })
      expect(onTransactionHash).toHaveBeenCalledWith(hash)
      expect(getTransactionReceipt).not.toHaveBeenCalled()
    },
  )

  it("waits for Safe success and for its receipt to become available", async () => {
    const { sdk, getBySafeTxHash, getTransactionReceipt } = makeSafe()
    getBySafeTxHash.mockResolvedValueOnce({
      txStatus: "AWAITING_EXECUTION",
      txHash: hash,
    })
    getTransactionReceipt.mockResolvedValueOnce(null)
    const done = expect(waitForSafeTransaction(sdk, safeHash)).resolves.toBe(
      hash,
    )
    await jest.advanceTimersByTimeAsync(3000)
    await done
    expect(getBySafeTxHash).toHaveBeenCalledTimes(2)
    expect(getTransactionReceipt).toHaveBeenCalledTimes(2)
  })

  it("rejects a reverted receipt", async () => {
    const { sdk, getTransactionReceipt } = makeSafe()
    getTransactionReceipt.mockResolvedValue({ status: "0x0" })
    await expect(waitForSafeTransaction(sdk, safeHash)).rejects.toThrow(
      `Transaction reverted: ${hash}`,
    )
  })

  it.each([null, new Promise(jest.fn())])(
    "bounds a missing or stalled receipt",
    async (receipt) => {
      const { sdk, getTransactionReceipt } = makeSafe()
      getTransactionReceipt.mockResolvedValue(receipt)
      const done = expect(
        waitForSafeTransaction(sdk, safeHash),
      ).rejects.toThrow(hash)
      await jest.advanceTimersByTimeAsync(123_000)
      await done
    },
  )
})
