import { BaseTransaction } from "@safe-global/safe-apps-sdk"
import {
  getLensContract,
  getLatestLensContract,
  MAX_UNPAID_BATCHES_PER_SETTLEMENT_TX,
  Market,
  MarketVersion,
  TokenAmount,
} from "@wildcatfi/wildcat-sdk"

import type { ViemSignerWithChainId } from "@/lib/viem-provider"
import { getContractRevert } from "@/utils/contractErrors"

import { simulateSafeRepayment } from "./simulateSafeRepayment"

const isArithmeticPanic = (error: unknown) => {
  const revert = getContractRevert(error)
  return revert?.errorName === "Panic" && Number(revert.args?.[0]) === 0x11
}

/** Select a repayment call before submitting anything to the wallet. */
export async function getRepaymentMethod(
  market: Market,
  amount: TokenAmount,
  signer: ViemSignerWithChainId,
  approvals: readonly BaseTransaction[] = [],
) {
  const { provider } = signer
  const { contract } = market
  const blockTag = await provider.getBlockNumber()
  const pinned = {
    call: provider.call,
    request: ({ method, params }: { method: string; params?: unknown }) =>
      method === "eth_call" && Array.isArray(params)
        ? provider.request({
            method,
            params: [params[0], `0x${blockTag.toString(16)}`],
          })
        : provider.request({ method, params }),
  }
  const lens =
    market.version === MarketVersion.V1
      ? getLensContract(market.chainId, pinned)
      : getLatestLensContract(market.chainId, pinned)
  const state = await lens.getMarketData(market.address)
  if (state.isClosed) throw Error("Cannot repay a closed market")

  const maxBatches = MAX_UNPAID_BATCHES_PER_SETTLEMENT_TX

  const from = await signer.getAddress()
  const simulate = async (batchCount?: number) => {
    const data =
      batchCount === undefined
        ? contract.interface.encodeFunctionData("repay", [amount.raw])
        : contract.interface.encodeFunctionData(
            "repayAndProcessUnpaidWithdrawalBatches",
            [amount.raw, batchCount],
          )
    if (approvals.length) {
      await simulateSafeRepayment(
        provider,
        from,
        [...approvals, { to: market.address, value: "0", data }],
        blockTag,
      )
    } else {
      await provider.call({ from, to: market.address, data }, blockTag)
    }
  }

  if (state.unpaidWithdrawalBatchExpiries.length > 0) {
    try {
      await simulate(maxBatches)
      return { processUnpaidWithdrawals: true, maxBatches }
    } catch (error) {
      if (!isArithmeticPanic(error)) throw error

      // Confirm the panic occurs even without walking the queue. A panic
      // inside batch processing must not be mistaken for the legacy subtraction.
      try {
        await simulate(0)
      } catch (withoutBatchesError) {
        if (!isArithmeticPanic(withoutBatchesError)) throw withoutBatchesError

        // The repayment itself must succeed independently at the same block.
        await simulate()
        return { processUnpaidWithdrawals: false, maxBatches }
      }
      throw error
    }
  }

  await simulate()
  return { processUnpaidWithdrawals: false, maxBatches }
}
