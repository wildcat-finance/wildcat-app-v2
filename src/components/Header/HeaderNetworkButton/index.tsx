"use client"

import { useState } from "react"

import { Box, Button, Chip, SvgIcon, Typography } from "@mui/material"
import { SupportedChainId } from "@wildcatfi/wildcat-sdk"

import UpArrow from "@/assets/icons/upArrow_icon.svg"
import { NetworkSelectDialog } from "@/components/Header/HeaderNetworkButton/NetworkSelectDialog"
import { ConnectButton } from "@/components/Header/HeaderNetworkButton/style"
import { NetworkIcon } from "@/components/NetworkIcon"
import { NETWORKS_BY_ID } from "@/config/network"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { COLORS } from "@/theme/colors"

const getMobileNetworkLabel = (chainId: SupportedChainId, name: string) => {
  switch (chainId) {
    case SupportedChainId.Mainnet:
      return "Ethereum"
    case SupportedChainId.Sepolia:
      return "Sepolia"
    case SupportedChainId.PlasmaMainnet:
      return "Plasma"
    case SupportedChainId.PlasmaTestnet:
      return "Plasma Testnet"
    default:
      return name
  }
}

export const HeaderNetworkButton = () => {
  const { targetChainId, isWrongNetwork } = useCurrentNetwork()
  const network = NETWORKS_BY_ID[targetChainId as SupportedChainId]
  const mobileLabel = getMobileNetworkLabel(
    targetChainId as SupportedChainId,
    network.name,
  )

  const [open, setOpen] = useState(false)

  const handleClickOpen = () => {
    setOpen(true)
  }

  const handleClose = () => {
    setOpen(false)
  }

  const isMobile = useMobileResolution()

  return (
    <>
      {!isMobile && (
        <Button
          size="medium"
          sx={{
            ...ConnectButton,
            ...(isWrongNetwork && {
              border: `1px solid ${COLORS.dullRed}`,
            }),
          }}
          onClick={handleClickOpen}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: "4px" }}>
            <NetworkIcon chainId={targetChainId as SupportedChainId} />

            <Typography
              variant="text3"
              sx={{ fontWeight: 600, color: "white", lineHeight: "20px" }}
            >
              {network.name}
            </Typography>

            {network.isTestnet && (
              <Chip
                label="Testnet"
                variant="filled"
                sx={{
                  backgroundColor: COLORS.white03,
                  color: COLORS.white,
                  height: "auto",
                }}
              />
            )}

            {isWrongNetwork && (
              <Box
                aria-label="Wallet network mismatch"
                sx={{
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  backgroundColor: COLORS.dullRed,
                  marginLeft: "4px",
                  flexShrink: 0,
                }}
              />
            )}
          </Box>
        </Button>
      )}

      {isMobile && (
        <Box
          onClick={handleClickOpen}
          sx={{
            marginRight: "4px",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            backgroundColor: isWrongNetwork ? COLORS.remy : COLORS.whiteSmoke,
            border: isWrongNetwork
              ? `1px solid ${COLORS.dullRed}`
              : "1px solid transparent",
            borderRadius: "20px",
            padding: "2px 6px 2px 2px",
            gap: "4px",
          }}
        >
          <Box
            sx={{
              width: "24px",
              height: "24px",
              borderRadius: "50%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: COLORS.whiteLilac,
            }}
          >
            <NetworkIcon
              chainId={targetChainId as SupportedChainId}
              width={14}
              height={14}
            />
          </Box>

          <Chip
            label={mobileLabel}
            variant="filled"
            sx={{
              backgroundColor: isWrongNetwork
                ? COLORS.white
                : COLORS.hawkesBlue,
              color: isWrongNetwork ? COLORS.dullRed : COLORS.cornflowerBlue,
              height: "auto",
            }}
          />

          <SvgIcon
            sx={{
              fontSize: "16px",
              "& path": {
                fill: isWrongNetwork ? COLORS.dullRed : COLORS.santasGrey,
              },
            }}
          >
            <UpArrow />
          </SvgIcon>
        </Box>
      )}

      <NetworkSelectDialog open={open} handleClose={handleClose} />
    </>
  )
}
