import { Box, Button, Chip, Dialog, Typography } from "@mui/material"
import { SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"

import {
  ContentContainer,
  DialogContainer,
  MobileDialogContainer,
  NetworkButton,
} from "@/components/Header/HeaderNetworkButton/NetworkSelectDialog/style"
import { NetworkIcon } from "@/components/NetworkIcon"
import { NETWORKS, NETWORKS_BY_ID, showTestnets } from "@/config/network"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useSwitchTargetNetwork } from "@/hooks/useSwitchTargetNetwork"
import { COLORS } from "@/theme/colors"

import { NetworkSelectDialogProps } from "./type"

const PrimaryNetworks = Object.values(NETWORKS)
const mainnetNetworks = PrimaryNetworks.filter((network) => !network.isTestnet)
const testnetNetworks = PrimaryNetworks.filter((network) => {
  if (!network.isTestnet) return false
  if (!showTestnets) return false
  return true
})

export const NetworkSelectDialog = ({
  open,
  handleClose,
}: NetworkSelectDialogProps) => {
  const { t } = useTranslation()
  const isMobile = useMobileResolution()
  const selectedNetwork = useSelectedNetwork()
  const { isWrongNetwork, walletChainId, walletNetworkName, isConnected } =
    useCurrentNetwork()
  const { switchTargetNetwork, isSwitching, isSafeConnected, safeChainId } =
    useSwitchTargetNetwork()

  const handleSelectNetwork = async (chainId: SupportedChainId) => {
    const switched = await switchTargetNetwork(chainId)
    if (switched) {
      handleClose()
    }
  }

  const safeNetworkName =
    typeof safeChainId === "number" && safeChainId in NETWORKS_BY_ID
      ? NETWORKS_BY_ID[safeChainId as SupportedChainId].name
      : undefined

  const renderNetworkButton = (
    network: (typeof NETWORKS)[keyof typeof NETWORKS],
  ) => {
    const isSelected = network.chainId === selectedNetwork.chainId
    const isWalletOnThisChain = isConnected && walletChainId === network.chainId
    const isSafeLockedOut = isSafeConnected && safeChainId !== network.chainId
    // Keep the currently selected app network clickable when the wallet is on
    // a different chain so the user can retry switching their wallet to it.
    const isDisabled =
      isSwitching ||
      isSafeLockedOut ||
      (isSelected && (!isConnected || !isWrongNetwork))

    return (
      <Button
        key={network.chainId}
        variant="text"
        fullWidth
        sx={{
          ...NetworkButton,
          backgroundColor: COLORS.whiteSmoke,
          border: isSelected
            ? `1px solid ${
                isWrongNetwork ? COLORS.dullRed : COLORS.cornflowerBlue
              }`
            : "1px solid transparent",
          opacity: isSafeLockedOut ? "0.5 !important" : "1 !important",

          "&:hover": {
            backgroundColor: COLORS.whiteLilac,
          },
        }}
        onClick={() => handleSelectNetwork(network.chainId)}
        disabled={isDisabled}
      >
        <NetworkIcon chainId={network.chainId} width={20} height={20} />

        <Typography
          variant="text2"
          sx={{
            flex: 1,
            fontWeight: 500,
            textAlign: "left",
            color: COLORS.blackRock,
          }}
        >
          {network.name}
        </Typography>

        {isWrongNetwork && isWalletOnThisChain && (
          <Chip
            label="Wallet"
            variant="filled"
            sx={{
              backgroundColor: COLORS.remy,
              color: COLORS.dullRed,
              height: "auto",
            }}
          />
        )}

        {network.isTestnet && (
          <Chip
            label="Testnet"
            variant="filled"
            sx={{
              backgroundColor: COLORS.hawkesBlue,
              color: COLORS.cornflowerBlue,
              height: "auto",
            }}
          />
        )}
      </Button>
    )
  }

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      sx={isMobile ? MobileDialogContainer : DialogContainer}
    >
      <Box sx={ContentContainer}>
        <Typography
          variant={isMobile ? "mobText1" : "text1"}
          textAlign={isMobile ? "center" : "start"}
          sx={{ color: COLORS.blackRock }}
        >
          {t("header.switchChain.title")}
        </Typography>

        {isSafeConnected && (
          <Typography
            variant="text4"
            sx={{ color: COLORS.santasGrey, width: "100%" }}
          >
            Connected via Safe
            {safeNetworkName ? ` on ${safeNetworkName}` : ""}. Open Wildcat from
            a Safe on another network to switch chains.
          </Typography>
        )}

        {!isSafeConnected && isWrongNetwork && (
          <Typography
            variant="text4"
            sx={{ color: COLORS.dullRed, width: "100%" }}
          >
            Wallet is on {walletNetworkName ?? "an unsupported network"}. Select
            a network below to switch your wallet.
          </Typography>
        )}

        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            width: "100%",
          }}
        >
          {mainnetNetworks.map(renderNetworkButton)}
          {testnetNetworks.map(renderNetworkButton)}
        </Box>
      </Box>
    </Dialog>
  )
}
