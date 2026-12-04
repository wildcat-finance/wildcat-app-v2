import React from "react"

import { Box, Button, Typography } from "@mui/material"

import { useMobileResolution } from "@/hooks/useMobileResolution"
import { useNetworkGate } from "@/hooks/useNetworkGate"
import { COLORS } from "@/theme/colors"
import { getNetworkDisplayName } from "@/utils/networkMismatch"

import { SwitchChainAlertProps } from "./interface"
import {
  AlertContainer,
  ButtonStyle,
  PageContainer,
  TypoContainer,
} from "./style"

export const SwitchChainAlert = ({ desiredChainId }: SwitchChainAlertProps) => {
  const {
    requestSwitchNetwork,
    isSwitching,
    isSafeConnected,
    isWrongNetwork,
    walletNetworkName,
    selectedChainId,
  } = useNetworkGate({
    desiredChainId,
    includeAgreementStatus: false,
  })

  const isMobile = useMobileResolution()
  const desiredChainName = getNetworkDisplayName(
    desiredChainId,
    "Unknown Network",
  )
  const highlightColor = isMobile ? COLORS.white : COLORS.bunker

  const desiredChainLabel = (
    <span style={{ fontWeight: 600, color: highlightColor }}>
      {desiredChainName}
    </span>
  )

  const renderHint = () => {
    if (isSafeConnected)
      return (
        <>
          Open Wildcat from a Safe on {desiredChainLabel} to interact with it.
        </>
      )
    if (isWrongNetwork)
      return (
        <>
          {walletNetworkName ? `Your wallet is on ${walletNetworkName}. ` : ""}
          To interact with it, please change the network to {desiredChainLabel}.
        </>
      )
    return (
      <>
        The app is viewing{" "}
        {getNetworkDisplayName(selectedChainId, "another network")}. To interact
        with it, switch the app to {desiredChainLabel}.
      </>
    )
  }

  const description = (
    <>
      Currently, you can only view general information about the market.
      <br />
      {renderHint()}
    </>
  )

  const buttonLabel = isSwitching
    ? "Switching..."
    : `Switch to ${desiredChainName}`

  if (isMobile)
    return (
      <>
        <Typography
          variant="mobH3"
          color={COLORS.white}
          textAlign="center"
          marginTop="12px"
        >
          Wrong Market Network
        </Typography>

        <Box
          sx={{
            width: "100%",
            display: "flex",
            gap: "4px",
            justifyContent: "center",
            alignItems: "center",
            marginTop: "8px",
          }}
        >
          <Typography
            variant="mobText3"
            color={COLORS.white06}
            textAlign="center"
          >
            {description}
          </Typography>
        </Box>

        {!isSafeConnected && (
          <Button
            variant="contained"
            color="secondary"
            size="large"
            sx={{
              marginTop: "24px",
              padding: "8px 12px",
              borderRadius: "10px",
              fontSize: "13px",
              fontWeight: 600,
              lineHeight: "20px",
            }}
            onClick={() => requestSwitchNetwork()}
            disabled={isSwitching}
          >
            {buttonLabel}
          </Button>
        )}
      </>
    )

  return (
    <Box sx={PageContainer}>
      <Box sx={AlertContainer}>
        <Box sx={TypoContainer}>
          <Typography variant="text1" sx={{ marginBottom: "6px" }}>
            Wrong Market Network
          </Typography>

          <Typography variant="text3" color="#8A8C9F">
            {description}
          </Typography>
        </Box>

        {!isSafeConnected && (
          <Button
            size="small"
            variant="contained"
            sx={ButtonStyle}
            onClick={() => requestSwitchNetwork()}
            disabled={isSwitching}
          >
            {buttonLabel}
          </Button>
        )}
      </Box>
    </Box>
  )
}
