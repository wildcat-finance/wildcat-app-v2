import React from "react"

import { Box, Button, SxProps, Theme, Typography } from "@mui/material"
import { SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"

import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useSwitchTargetNetwork } from "@/hooks/useSwitchTargetNetwork"
import {
  getNetworkDisplayName,
  getWrongNetworkDescription,
} from "@/utils/networkMismatch"

import { AlertContainer, ButtonStyle, PageContainer } from "./style"

export { getNetworkDisplayName, getWrongNetworkDescription }

export type WrongNetworkSwitchButtonsProps = {
  targetChainId?: number
  allowAppSwitch?: boolean
  onSwitched?: () => void
  direction?: "row" | "column"
  size?: "small" | "large"
  fullWidth?: boolean
  primaryVariant?: "contained" | "outlined"
  secondaryVariant?: "outlined" | "text"
  primaryLabel?: string
  primarySx?: SxProps<Theme>
  secondarySx?: SxProps<Theme>
  gap?: string
  alignItems?: string
}

export const WrongNetworkSwitchButtons = ({
  targetChainId,
  allowAppSwitch = false,
  onSwitched,
  direction = "row",
  size = "small",
  fullWidth = false,
  primaryVariant = "contained",
  secondaryVariant = "outlined",
  primaryLabel,
  primarySx,
  secondarySx,
  gap = "8px",
  alignItems,
}: WrongNetworkSwitchButtonsProps) => {
  const selectedNetwork = useSelectedNetwork()
  const { walletChainId, walletNetworkName, isWalletChainSupported } =
    useCurrentNetwork()
  const {
    switchTargetNetwork,
    selectAppNetwork,
    isSwitching,
    isSafeConnected,
  } = useSwitchTargetNetwork()

  if (isSafeConnected) return null

  const effectiveTargetChainId = targetChainId ?? selectedNetwork.chainId
  const targetNetworkName = getNetworkDisplayName(
    effectiveTargetChainId,
    selectedNetwork.name,
  )
  const canSwitchApp =
    allowAppSwitch &&
    isWalletChainSupported &&
    typeof walletChainId === "number" &&
    walletChainId !== effectiveTargetChainId &&
    Boolean(walletNetworkName)

  const handleSwitchWallet = async () => {
    const switched = await switchTargetNetwork(effectiveTargetChainId)
    if (switched) onSwitched?.()
  }

  const handleSwitchApp = () => {
    if (typeof walletChainId === "number" && isWalletChainSupported) {
      const switched = selectAppNetwork(walletChainId as SupportedChainId)
      if (switched) onSwitched?.()
    }
  }

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: direction,
        flexWrap: direction === "row" ? "wrap" : "nowrap",
        alignItems,
        gap,
        width: fullWidth ? "100%" : undefined,
      }}
    >
      <Button
        size={size}
        variant={primaryVariant}
        fullWidth={fullWidth}
        sx={primarySx}
        onClick={handleSwitchWallet}
        disabled={isSwitching}
      >
        {isSwitching
          ? "Switching..."
          : primaryLabel ?? `Switch Wallet to ${targetNetworkName}`}
      </Button>

      {canSwitchApp && (
        <Button
          size={size}
          variant={secondaryVariant}
          color="secondary"
          fullWidth={fullWidth}
          sx={secondarySx}
          onClick={handleSwitchApp}
          disabled={isSwitching}
        >
          Switch App to {walletNetworkName}
        </Button>
      )}
    </Box>
  )
}

export type WrongNetworkAlertProps = {
  desiredChainId?: SupportedChainId
  allowAppSwitch?: boolean
}

export const WrongNetworkAlert = ({
  desiredChainId,
  allowAppSwitch = true,
}: WrongNetworkAlertProps = {}) => {
  const { t } = useTranslation()
  const selectedNetwork = useSelectedNetwork()
  const { walletChainId, walletNetworkName, isWalletChainSupported } =
    useCurrentNetwork()
  const { isSafeConnected } = useSwitchTargetNetwork()

  const targetChainId = desiredChainId ?? selectedNetwork.chainId
  const targetNetworkName = getNetworkDisplayName(
    targetChainId,
    selectedNetwork.name,
  )
  const canSwitchApp =
    allowAppSwitch &&
    !desiredChainId &&
    !isSafeConnected &&
    isWalletChainSupported &&
    typeof walletChainId === "number" &&
    walletChainId !== targetChainId &&
    Boolean(walletNetworkName)

  const subtitle = getWrongNetworkDescription({
    targetNetworkName,
    walletNetworkName,
    isSafeConnected,
    canSwitchApp,
  })

  return (
    <Box sx={PageContainer}>
      <Box sx={AlertContainer}>
        <Typography variant="text1" sx={{ marginBottom: "6px" }}>
          {t("dashboard.markets.noMarkets.wrongNetwork")}
        </Typography>

        <Typography
          variant="text3"
          color="#8A8C9F"
          sx={{ marginBottom: isSafeConnected ? "0px" : "24px" }}
        >
          {subtitle}
        </Typography>

        <WrongNetworkSwitchButtons
          targetChainId={targetChainId}
          allowAppSwitch={allowAppSwitch && !desiredChainId}
          primarySx={ButtonStyle}
          secondarySx={ButtonStyle}
        />
      </Box>
    </Box>
  )
}

export const NetworkMismatchGate = ({
  children,
  alertContainerSx,
  contentSx,
}: {
  children: React.ReactNode
  alertContainerSx?: SxProps<Theme>
  contentSx?: SxProps<Theme>
}) => {
  const { isWrongNetwork } = useCurrentNetwork()

  return (
    <>
      {isWrongNetwork && (
        <Box sx={alertContainerSx}>
          <WrongNetworkAlert />
        </Box>
      )}
      <Box
        sx={[
          ...(Array.isArray(contentSx) ? contentSx : [contentSx]),
          isWrongNetwork && { display: "none" },
        ]}
      >
        {children}
      </Box>
    </>
  )
}
