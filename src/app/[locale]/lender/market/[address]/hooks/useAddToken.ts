import { useMutation } from "@tanstack/react-query"
import { isSupportedChainId } from "@wildcatfi/wildcat-sdk"
import toast from "react-hot-toast"
import { useAccount, useWalletClient } from "wagmi"

import { toastError, toastSuccess } from "@/components/Toasts"
import { NETWORKS_BY_ID } from "@/config/network"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { COLORS } from "@/theme/colors"

type NewToken = {
  address: string
  name: string
  symbol: string
  decimals: number
  chainId?: number
}

const TOAST_STYLE = {
  borderRadius: "24px",
  background: COLORS.blackRock,
  color: COLORS.white,
  fontFamily: "Roboto, sans-serif",
}

const isMobileDevice = (): boolean =>
  typeof navigator !== "undefined" &&
  /Android|iPhone|iPad|iPod|IEMobile|Mobile/i.test(navigator.userAgent)

export function useAddToken(token?: NewToken, chainId?: number) {
  const { chainId: selectedChainId } = useSelectedNetwork()
  const expectedChainId = chainId ?? token?.chainId ?? selectedChainId
  const { data: walletClient } = useWalletClient({ chainId: expectedChainId })
  const { connector, chainId: walletChainId } = useAccount()

  const isWrongTokenNetwork =
    typeof expectedChainId === "number" &&
    typeof walletChainId === "number" &&
    walletChainId !== expectedChainId

  const canAddToken =
    !!token &&
    (isMobileDevice() ||
      (!!walletClient &&
        !isWrongTokenNetwork &&
        connector?.type === "injected"))

  const { mutate: handleAddToken, isPending: isAddingToken } = useMutation({
    mutationFn: async () => {
      if (!token) throw new Error("No token provided")

      const { address, symbol, decimals, name } = token

      if (isMobileDevice()) {
        await navigator.clipboard?.writeText(address).catch(() => {})
        toastSuccess(
          `Token address copied! Open your wallet and paste address to add ${symbol}.`,
        )
        return
      }

      if (isWrongTokenNetwork) {
        const expectedName =
          typeof expectedChainId === "number" &&
          isSupportedChainId(expectedChainId)
            ? NETWORKS_BY_ID[expectedChainId].name
            : `chain ${expectedChainId}`
        toastError(`Switch your wallet to ${expectedName} to add ${symbol}.`)
        throw new Error(
          `Wallet network (${walletChainId}) does not match token network (${expectedChainId})`,
        )
      }

      if (!walletClient || walletClient.chain?.id !== expectedChainId) {
        toastError(
          `Wallet is not ready on the target network to add ${symbol}.`,
        )
        throw new Error("No wallet client for target chain")
      }

      await toast.promise(
        walletClient.request({
          method: "wallet_watchAsset",
          params: {
            type: "ERC20",
            options: { address, symbol, decimals, name },
          },
        }),
        {
          loading: `Adding ${symbol} to wallet...`,
          success: `${symbol} added to wallet`,
          error: "Failed to add token",
        },
        { style: TOAST_STYLE },
      )
    },
  })

  return { canAddToken, handleAddToken, isAddingToken }
}
