import { useMutation, useQueryClient } from "@tanstack/react-query"
import { getMockArchControllerOwnerContract } from "@wildcatfi/wildcat-sdk"

import { toastRequest } from "@/components/Toasts"
import { QueryKeys } from "@/config/query-keys"
import { useEthersSigner } from "@/hooks/useEthersSigner"
import { useAppSelector } from "@/store/hooks"
import { assertSigningNetwork } from "@/utils/assertSigningNetwork"

export const useRegisterTestnetBorrower = () => {
  const signer = useEthersSigner()
  const client = useQueryClient()
  const { chainId, isTestnet } = useAppSelector(
    (state) => state.selectedNetwork,
  )
  return useMutation({
    mutationFn: async (borrower: string) => {
      if (!isTestnet) {
        throw new Error(
          "Borrower registration faucet is only available on testnets",
        )
      }
      assertSigningNetwork({
        targetChainId: chainId,
        signer,
      })
      if (!signer) {
        throw new Error("Wallet signer is unavailable on the selected network")
      }
      const owner = getMockArchControllerOwnerContract(chainId, signer)
      await toastRequest(
        owner.registerBorrower(borrower).then((tx) => tx.wait()),
        {
          pending: "Registering Borrower...",
          success: "Borrower Registered Successfully",
          error: "Failed to Register Borrower",
        },
      )
    },
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: QueryKeys.Admin.GET_ALL_BORROWER_INVITATIONS(chainId),
      })
      client.invalidateQueries({
        queryKey: QueryKeys.Admin.GET_ALL_BORROWER_PROFILES(chainId),
      })
    },
  })
}
