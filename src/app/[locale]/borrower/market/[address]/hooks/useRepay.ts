/* eslint-disable no-console */
import { Dispatch } from "react"

import { BaseTransaction } from "@safe-global/safe-apps-sdk"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { MarketAccount, TokenAmount } from "@wildcatfi/wildcat-sdk"

import { QueryKeys } from "@/config/query-keys"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useEthersSigner } from "@/hooks/useEthersSigner"
import { useSafeTransaction } from "@/hooks/useSafeTransaction"
import { assertSigningNetwork } from "@/utils/assertSigningNetwork"
import { isUSDTLikeToken } from "@/utils/constants"
import { invalidateMarketListQueries } from "@/utils/marketListQueries"

import { getRepaymentMethod } from "./getRepaymentMethod"

export const useRepay = (
  marketAccount: MarketAccount,
  setTxHash: Dispatch<React.SetStateAction<string | undefined>>,
  refreshWithdrawalsOnSuccess?: boolean,
) => {
  const signer = useEthersSigner()
  const client = useQueryClient()
  const {
    connected: safeConnected,
    safe,
    resumeSafeTransaction,
    submitSafeTransaction,
  } = useSafeTransaction()
  const { targetChainId } = useCurrentNetwork()

  return useMutation({
    mutationFn: async (amount: TokenAmount) => {
      if (!marketAccount) {
        throw new Error("Market account is unavailable")
      }
      assertSigningNetwork({
        targetChainId,
        expectedChainId: marketAccount.market.chainId,
        signer,
        safeConnected,
        safeChainId: safe?.chainId,
      })

      const intent = [marketAccount.market.address, amount.raw.toString()]
      if (safeConnected) {
        const pending = resumeSafeTransaction(intent, setTxHash)
        if (pending) {
          await pending
          return
        }
      }
      const step = marketAccount.previewRepay(amount)
      const gnosisTransactions: BaseTransaction[] = []
      if (step.status !== "Ready") {
        if (safeConnected && step.status === "InsufficientAllowance") {
          if (
            marketAccount.underlyingApproval.gt(0) &&
            isUSDTLikeToken(marketAccount.market.underlyingToken.address)
          ) {
            gnosisTransactions.push(
              await marketAccount.populateApproveMarket(
                amount.token.getAmount(0),
              ),
            )
          }
          gnosisTransactions.push(
            await marketAccount.populateApproveMarket(amount),
          )
        } else {
          throw Error(
            `Should not be able to reach useRepay when status not ready and not connected to safe`,
          )
        }
      }

      const repay = async () => {
        const { processUnpaidWithdrawals, maxBatches } =
          await getRepaymentMethod(
            marketAccount.market,
            amount,
            gnosisTransactions,
          )
        if (safeConnected) {
          gnosisTransactions.push(
            processUnpaidWithdrawals
              ? marketAccount.market.populateRepayAndProcessUnpaidWithdrawalBatches(
                  amount,
                  maxBatches,
                )
              : await marketAccount.populateRepay(amount.raw),
          )
          return submitSafeTransaction(intent, gnosisTransactions, setTxHash)
        }
        const tx = processUnpaidWithdrawals
          ? await marketAccount.market.repayAndProcessUnpaidWithdrawalBatches(
              amount,
              maxBatches,
            )
          : await marketAccount.repay(amount.raw)

        setTxHash(tx.hash)
        return tx.wait()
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
      client.invalidateQueries({
        queryKey: QueryKeys.Markets.GET_MARKET_RECORDS(
          marketAccount.market.chainId,
          marketAccount.market.address,
        ),
      })
      client.invalidateQueries({
        queryKey: QueryKeys.Markets.GET_MARKET_ACCOUNT.PREFIX(
          marketAccount.market.chainId,
          marketAccount.market.address,
        ),
      })
      invalidateMarketListQueries({
        client,
        chainId: marketAccount.market.chainId,
      })
      if (refreshWithdrawalsOnSuccess) {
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
