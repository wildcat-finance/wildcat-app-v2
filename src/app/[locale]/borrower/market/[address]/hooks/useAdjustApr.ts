import { Dispatch } from "react"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { MarketAccount } from "@wildcatfi/wildcat-sdk"

import { QueryKeys } from "@/config/query-keys"
import { useEthersProvider } from "@/hooks/useEthersSigner"
import { useScreenedSafeAppsSDK as useSafeAppsSDK } from "@/hooks/useScreenedSafeAppsSDK"
import { getAprChangeError } from "@/utils/marketParameterChanges"
import { invalidateMarketStateQueries } from "@/utils/marketStateQueries"
import { waitForSubmittedTransaction } from "@/utils/transactions"

export type AdjustAprMode = "set" | "propose"

export type AdjustAprInput =
  | number
  | {
      apr: number
      mode?: AdjustAprMode
    }

const normalizeAdjustAprInput = (input: AdjustAprInput) =>
  typeof input === "number"
    ? { apr: input, mode: "set" as const }
    : { apr: input.apr, mode: input.mode ?? "set" }

export const useAdjustAPR = (
  marketAccount: MarketAccount,
  setTxHash: Dispatch<React.SetStateAction<string | undefined>>,
) => {
  const { signer, targetChainId } = useEthersProvider()
  const client = useQueryClient()
  const { connected: safeConnected, sdk } = useSafeAppsSDK()

  return useMutation({
    mutationFn: async (input: AdjustAprInput) => {
      if (!marketAccount || !signer) {
        return
      }
      if (marketAccount.chainId !== targetChainId) {
        throw Error(
          `Market chainId does not match target chainId:` +
            ` Market ${marketAccount.market.chainId},` +
            ` Target ${targetChainId}`,
        )
      }

      const submitAprChange = async () => {
        const { apr, mode } = normalizeAdjustAprInput(input)
        await marketAccount.market.update()
        const error = getAprChangeError(
          marketAccount.market,
          mode === "propose",
        )
        if (error) throw Error(error)
        const aprBips = Math.round(apr * 100)
        const hash =
          mode === "propose"
            ? await marketAccount.proposeAnnualInterestBips(aprBips)
            : await marketAccount.setAnnualInterestBips(aprBips)

        if (!safeConnected) setTxHash(hash.toString())

        const { hash: transactionHash, receipt } =
          await waitForSubmittedTransaction({
            provider: signer.provider,
            hash,
            safeConnected,
            safeSdk: sdk,
          })
        setTxHash(transactionHash)
        return receipt
      }

      await submitAprChange()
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
