import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  type Market,
  type Token,
  type TokenAmount,
} from "@wildcatfi/wildcat-sdk"
import { useAccount } from "wagmi"

import { toastRequest } from "@/components/Toasts"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useEthersSigner } from "@/hooks/useEthersSigner"
import { useScreenedSafeAppsSDK as useSafeAppsSDK } from "@/hooks/useScreenedSafeAppsSDK"
import { invalidateMarketAccountQueries } from "@/utils/marketAccountQueries"
import { approveToken } from "@/utils/tokenApproval"
import { isApprovalAllowanceMismatchError } from "@/utils/transactions"

export const useApprove = (
  token: Token,
  market: Market,
  setTxHash?: (hash: string) => void,
  resetFirst = false,
) => {
  const { targetChainId } = useCurrentNetwork()
  const { address } = useAccount()
  const signer = useEthersSigner()
  const client = useQueryClient()
  const { connected: safeConnected, sdk, safe } = useSafeAppsSDK()

  const mutation = useMutation({
    mutationFn: async (tokenAmount: TokenAmount) => {
      if (!market || !signer || !address) {
        throw Error("Market or signing account not available")
      }
      const signingChainId = safeConnected ? safe.chainId : signer.chainId
      const signingAddress = safeConnected
        ? safe.safeAddress
        : await signer.getAddress()
      if (
        market.chainId !== targetChainId ||
        market.chainId !== signingChainId
      ) {
        throw Error(
          `Market chainId does not match active chainId:` +
            ` Market ${market.chainId},` +
            ` Target ${targetChainId}, Signing ${signingChainId}`,
        )
      }
      if (
        !signingAddress ||
        signingAddress.toLowerCase() !== address.toLowerCase()
      ) {
        throw Error("Signing account does not match connected account")
      }

      return approveToken({
        signer,
        token,
        owner: signingAddress,
        spender: market.address,
        amount: tokenAmount,
        resetFirst,
        safeSdk: safeConnected ? sdk : undefined,
        onTransactionHash: setTxHash,
      })
    },
    onSuccess() {
      invalidateMarketAccountQueries({
        client,
        chainId: market.chainId,
        marketAddress: market.address,
        accountAddress: address,
      })
    },
  })

  const approveWithToast = async (tokenAmount: TokenAmount) => {
    await toastRequest(mutation.mutateAsync(tokenAmount), {
      pending: `Approving ${tokenAmount.format()} ${token.symbol}...`,
      success: (confirmation) =>
        confirmation.confirmedBy === "allowance"
          ? `${tokenAmount.format()} ${token.symbol} allowance is ready`
          : `Successfully approved ${tokenAmount.format()} ${token.symbol}`,
      getErrorMessage: (error) =>
        isApprovalAllowanceMismatchError(error)
          ? `Approved ${token.symbol} allowance is smaller than requested`
          : "Failed to approve",
    })
  }

  return {
    mutateAsync: approveWithToast,
    mutate: (tokenAmount: TokenAmount) => {
      approveWithToast(tokenAmount).catch(console.error)
    },
    isPending: mutation.isPending,
    isSuccess: mutation.isSuccess,
    isError: mutation.isError,
  }
}
