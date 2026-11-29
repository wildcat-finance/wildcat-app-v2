import { Dispatch } from "react"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  MarketAccount,
  prepareTransaction,
  SafeTransactionInput,
  TokenAmount,
  toSafeTransactionInput,
  wildcatMarketAbi,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"

import { QueryKeys } from "@/config/query-keys"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useEthersSigner } from "@/hooks/useEthersSigner"
import { useSafeTransaction } from "@/hooks/useSafeTransaction"
import { isUSDTLikeToken } from "@/utils/constants"
import { SDK_ERRORS_MAPPING } from "@/utils/errors"
import { acceptsKycForDeposit } from "@/utils/marketCapabilities"
import { invalidateMarketStateQueries } from "@/utils/marketStateQueries"
import { waitForSubmittedTransaction } from "@/utils/transactions"

export type DepositRequest = {
  amount: TokenAmount
  // A maximum is an upper bound captured when the user submits.
  mode: "exact" | "maximum"
}

export const useDeposit = (
  marketAccount: MarketAccount,
  setTxHash: Dispatch<React.SetStateAction<string | undefined>>,
) => {
  const { t } = useTranslation()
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
    mutationFn: async ({ amount, mode }: DepositRequest) => {
      if (!marketAccount || !signer) throw Error()
      const signingChainId = safeConnected ? safe.chainId : signer.chainId
      const signingAddress = safeConnected
        ? safe.safeAddress
        : await signer.getAddress()
      if (
        marketAccount.market.chainId !== targetChainId ||
        marketAccount.market.chainId !== signingChainId
      ) {
        throw Error(
          `Market chainId does not match active chainId:` +
            ` Market ${marketAccount.market.chainId},` +
            ` Target ${targetChainId}, Signing ${signingChainId}`,
        )
      }
      if (
        !signingAddress ||
        signingAddress.toLowerCase() !== marketAccount.account.toLowerCase()
      ) {
        throw Error("Signing account does not match market account")
      }

      const { market } = marketAccount
      if (
        amount.token.chainId !== market.chainId ||
        amount.token.address.toLowerCase() !==
          market.underlyingToken.address.toLowerCase()
      )
        throw Error("Deposit asset does not match market")
      // Keep the SDK's transaction-signer check when calling depositUpTo directly.
      const marketSignerAddress = await market.signer.getAddress()
      if (
        marketSignerAddress.toLowerCase() !==
        marketAccount.account.toLowerCase()
      ) {
        throw Error("Market signer does not match market account")
      }

      const intent = [market.address, amount.raw.toString(), mode]
      if (safeConnected) {
        const pending = resumeSafeTransaction(intent, setTxHash)
        if (pending) {
          await pending
          return
        }
      }
      await market.update()
      if (mode === "maximum" || acceptsKycForDeposit(market))
        await marketAccount.update()
      const maximum = marketAccount.maximumDeposit
      const tokenAmount =
        mode === "maximum" && amount.gt(maximum) ? maximum : amount
      if (!tokenAmount.gt(0)) throw Error("No amount available to deposit")
      if (
        market.hooksConfig?.minimumDeposit &&
        tokenAmount.lt(market.hooksConfig.minimumDeposit)
      )
        throw Error("Deposit amount is below the market minimum")
      const step = marketAccount.previewDeposit(tokenAmount)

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
                  tokenAmount.token.getAmount(0),
                ),
              ),
            )
          }
          gnosisTransactions.push(
            toSafeTransactionInput(
              await marketAccount.populateApproveMarket(tokenAmount),
            ),
          )
        } else {
          throw Error(
            step.status === "RequiresAccess" &&
              acceptsKycForDeposit(marketAccount.market)
              ? t("marketDetails.lender.kyc.lenderHint")
              : SDK_ERRORS_MAPPING.deposit[step.status] ??
                  "Deposit approval is required",
          )
        }
      }

      const deposit = async () => {
        if (safeConnected) {
          gnosisTransactions.push(
            toSafeTransactionInput(
              prepareTransaction({
                to: marketAccount.market.address,
                abi: wildcatMarketAbi,
                functionName: mode === "maximum" ? "depositUpTo" : "deposit",
                args: [tokenAmount.raw],
              }),
            ),
          )
          return submitSafeTransaction(intent, gnosisTransactions, setTxHash)
        }

        const hash =
          mode === "maximum"
            ? (
                await signer.sendTransaction(
                  prepareTransaction({
                    to: market.address,
                    abi: wildcatMarketAbi,
                    functionName: "depositUpTo",
                    args: [tokenAmount.raw],
                  }),
                )
              ).hash
            : await marketAccount.deposit(tokenAmount)

        if (!safeConnected) setTxHash(hash.toString())

        const { hash: transactionHash, receipt } =
          await waitForSubmittedTransaction({
            provider: signer.provider,
            hash,
          })
        setTxHash(transactionHash)
        return receipt
      }

      await deposit()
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
    },
    onError(error) {
      console.log(error)
    },
  })
}
