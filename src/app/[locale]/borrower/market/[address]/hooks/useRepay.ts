/* eslint-disable no-console */
import { Dispatch } from "react"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  MarketAccount,
  SafeTransactionInput,
  TokenAmount,
  toSafeTransactionInput,
} from "@wildcatfi/wildcat-sdk"

import { QueryKeys } from "@/config/query-keys"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useEthersSigner } from "@/hooks/useEthersSigner"
import { useSafeTransaction } from "@/hooks/useSafeTransaction"
import { isUSDTLikeToken } from "@/utils/constants"
import { invalidateMarketStateQueries } from "@/utils/marketStateQueries"
import { waitForSubmittedTransaction } from "@/utils/transactions"

import { getRepaymentMethod } from "./getRepaymentMethod"

export const useRepay = (
  marketAccount: MarketAccount,
  setTxHash: Dispatch<React.SetStateAction<string | undefined>>,
  processUnpaidWithdrawalsIfAny?: boolean,
) => {
  const signer = useEthersSigner()
  const client = useQueryClient()
  const {
    connected: safeConnected,
    resumeSafeTransaction,
    submitSafeTransaction,
  } = useSafeTransaction()
  const { targetChainId } = useCurrentNetwork()

  return useMutation({
    mutationFn: async (amount: TokenAmount) => {
      if (!marketAccount || !signer) {
        return
      }
      if (marketAccount.market.chainId !== targetChainId) {
        throw Error(
          `Market chainId does not match target chainId:` +
            ` Market ${marketAccount.market.chainId},` +
            ` Target ${targetChainId}`,
        )
      }

      const intent = [marketAccount.market.address, amount.raw.toString()]
      if (safeConnected) {
        const pending = resumeSafeTransaction(intent, setTxHash)
        if (pending) {
          await pending
          return
        }
      }
      const step = marketAccount.previewRepay(amount)
      const gnosisTransactions: SafeTransactionInput[] = []
      if (step.status !== "Ready") {
        if (safeConnected && step.status === "InsufficientAllowance") {
          if (
            marketAccount.underlyingApproval > BigInt(0) &&
            isUSDTLikeToken(marketAccount.market.underlyingToken.address)
          ) {
            gnosisTransactions.push(
              toSafeTransactionInput(
                await marketAccount.populateApproveMarket(
                  amount.token.getAmount(0),
                ),
              ),
            )
          }
          gnosisTransactions.push(
            toSafeTransactionInput(
              await marketAccount.populateApproveMarket(amount),
            ),
          )
        } else {
          throw Error(
            `Should not be able to reach useRepay when status not ready and not connected to safe`,
          )
        }
      }

      const repay = async () => {
        const { maxBatches, processUnpaidWithdrawals } =
          await getRepaymentMethod(
            marketAccount.market,
            amount,
            signer,
            gnosisTransactions,
          )
        if (safeConnected) {
          gnosisTransactions.push(
            toSafeTransactionInput(
              processUnpaidWithdrawals
                ? await marketAccount.market.populateRepayAndProcessUnpaidWithdrawalBatches(
                    amount,
                    maxBatches,
                  )
                : await marketAccount.populateRepay(amount.raw),
            ),
          )
          return submitSafeTransaction(intent, gnosisTransactions, setTxHash)
        }
        const hash = processUnpaidWithdrawals
          ? await marketAccount.market.repayAndProcessUnpaidWithdrawalBatches(
              amount,
              maxBatches,
            )
          : await marketAccount.repay(amount.raw)

        if (!safeConnected) setTxHash(hash.toString())

        const { hash: transactionHash, receipt } =
          await waitForSubmittedTransaction({
            provider: signer.provider,
            hash,
          })
        setTxHash(transactionHash)
        return receipt
      }

      await repay()
    },
    onSuccess() {
      client.invalidateQueries({
        queryKey: QueryKeys.Markets.GET_MARKET(
          marketAccount.market.chainId,
          marketAccount.market.address,
        ),
      })
      invalidateMarketStateQueries({
        client,
        chainId: marketAccount.market.chainId,
        marketAddress: marketAccount.market.address,
        accountAddress: marketAccount.account,
      })
      if (processUnpaidWithdrawalsIfAny) {
        client.invalidateQueries({
          queryKey: QueryKeys.Borrower.GET_WITHDRAWALS.PREFIX(
            marketAccount.market.chainId,
            marketAccount.market.address,
          ),
        })
      }
    },
    onError(error) {
      console.log(error)
    },
  })
}
