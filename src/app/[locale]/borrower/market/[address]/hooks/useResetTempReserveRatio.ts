import { Dispatch } from "react"

import { useSafeAppsSDK } from "@safe-global/safe-apps-react-sdk"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { MarketAccount } from "@wildcatfi/wildcat-sdk"
// eslint-disable-next-line camelcase
import { WildcatMarketV2__factory } from "@wildcatfi/wildcat-sdk/dist/typechain"

import { QueryKeys } from "@/config/query-keys"
import { useEthersProvider } from "@/hooks/useEthersSigner"
import { assertSigningNetwork } from "@/utils/assertSigningNetwork"
import { invalidateMarketListQueries } from "@/utils/marketListQueries"

export const useResetTempReserveRatio = (
  marketAccount: MarketAccount,
  setTxHash: Dispatch<React.SetStateAction<string | undefined>>,
) => {
  const { signer, targetChainId } = useEthersProvider()
  const client = useQueryClient()
  const { connected: safeConnected, sdk, safe } = useSafeAppsSDK()

  return useMutation({
    mutationFn: async () => {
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
      if (!signer) {
        throw new Error("Wallet signer is unavailable on the selected network")
      }

      const { market } = marketAccount
      // eslint-disable-next-line camelcase
      const contract = WildcatMarketV2__factory.connect(market.address, signer)

      const resetRatio = async () => {
        const tx = await contract.setAnnualInterestAndReserveRatioBips(
          market.annualInterestBips,
          market.reserveRatioBips,
        )

        if (!safeConnected) setTxHash(tx.hash)

        if (safeConnected) {
          const checkTransaction = async () => {
            const transactionBySafeHash = await sdk.txs.getBySafeTxHash(tx.hash)
            if (transactionBySafeHash?.txHash) {
              setTxHash(transactionBySafeHash.txHash)
            } else {
              setTimeout(checkTransaction, 1000)
            }
          }

          await checkTransaction()
        }

        return tx.wait()
      }

      await resetRatio()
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
    },
    onError(error) {
      console.log(error)
    },
  })
}
