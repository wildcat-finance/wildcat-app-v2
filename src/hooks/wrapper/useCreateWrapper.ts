import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import {
  Market,
  Signer,
  SupportedChainId,
  WrapperFactory,
} from "@wildcatfi/wildcat-sdk"

import { QueryKeys } from "@/config/query-keys"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useEthersProvider } from "@/hooks/useEthersSigner"
import { useSafeTransaction } from "@/hooks/useSafeTransaction"
import { assertSigningNetwork } from "@/utils/assertSigningNetwork"
import { getNetworkDisplayName } from "@/utils/networkMismatch"

const WRAPPER_TRANSFERS_DISABLED_ERROR =
  "A wrapper cannot be deployed when market transfers are disabled"

type UseCreateWrapperParams = {
  market: Market | undefined
  hasFactory: boolean
  isDifferentChain: boolean
}

export const useCreateWrapper = ({
  market,
  hasFactory,
  isDifferentChain,
}: UseCreateWrapperParams) => {
  const { targetChainId } = useCurrentNetwork()
  const { signer } = useEthersProvider({ chainId: market?.chainId })
  const {
    connected: safeConnected,
    safe,
    submitSafeTransaction,
  } = useSafeTransaction()
  const client = useQueryClient()

  const transfersDisabled = market?.hooksConfig?.transfersDisabled === true
  const canCreateWrapper =
    !!market &&
    hasFactory &&
    !transfersDisabled &&
    !!signer &&
    Signer.isSigner(signer) &&
    !isDifferentChain &&
    market.chainId === targetChainId
  const mutationKey = [
    "createWrapper",
    market?.chainId,
    market?.address.toLowerCase(),
  ]
  const deploysInFlight = useIsMutating({ mutationKey })

  const mutation = useMutation({
    mutationKey,
    mutationFn: async () => {
      if (!market) throw new Error("Missing market or signer")
      if (!hasFactory) {
        throw new Error("Wrapper factory is not available on this chain")
      }
      if (transfersDisabled) {
        throw new Error(WRAPPER_TRANSFERS_DISABLED_ERROR)
      }
      assertSigningNetwork({
        targetChainId,
        expectedChainId: market.chainId,
        signer,
        safeConnected,
        safeChainId: safe?.chainId,
      })
      if (isDifferentChain) {
        throw new Error(
          `Switch to ${getNetworkDisplayName(market.chainId)} to continue.`,
        )
      }
      if (!signer) throw new Error("Missing market or signer")

      const chainId = market.chainId as SupportedChainId
      if (safeConnected) {
        const tx = WrapperFactory.populateCreateWrapper(
          chainId,
          signer,
          market.address,
        )
        return submitSafeTransaction([market.address], [tx])
      }

      const { wrapper: createdWrapper } = await WrapperFactory.createWrapper(
        chainId,
        signer,
        market.address,
      )
      return createdWrapper
    },
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: QueryKeys.Wrapper.GET_WRAPPER_FOR_MARKET(
          market?.chainId ?? 0,
          market?.address,
        ),
      })
    },
  })

  return {
    canCreateWrapper,
    transfersDisabled,
    createWrapper: mutation.mutateAsync,
    isCreatingWrapper: mutation.isPending || deploysInFlight > 0,
  }
}
