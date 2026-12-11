"use client"

import { useEffect, useState } from "react"

import { Box, Button, Typography } from "@mui/material"
import { SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { useAccount } from "wagmi"

import { useAuthToken, useLogin } from "@/hooks/useApiAuth"
import { useNetworkGate } from "@/hooks/useNetworkGate"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { COLORS } from "@/theme/colors"
import {
  getNetworkDisplayName,
  getWrongNetworkDescription,
} from "@/utils/networkMismatch"

// Centered panel used when `title` is set (e.g. the admin page). Callers without
// a title keep the compact inline fallback below.
const PanelFallback = ({
  title,
  message,
  action,
}: {
  title: string
  message: string
  action?: React.ReactNode
}) => (
  <Box
    sx={{
      width: "100%",
      minHeight: "60vh",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "12px",
      padding: "48px 20px",
      textAlign: "center",
    }}
  >
    <Typography variant="title2">{title}</Typography>
    <Typography
      variant="text2"
      sx={{ color: COLORS.santasGrey, maxWidth: "420px" }}
    >
      {message}
    </Typography>
    {action && <Box sx={{ marginTop: "8px" }}>{action}</Box>}
  </Box>
)

export default function AuthWrapper({
  buttonText = "Login",
  title,
  children,
  requiresAdmin,
  loginMessage = "Log in with your wallet to access the admin panel.",
  chainId: chainIdOverride,
}: {
  buttonText?: string
  title?: string
  children: React.ReactNode | React.ReactNode[]
  requiresAdmin?: boolean
  loginMessage?: string
  chainId?: number
}) {
  const { address } = useAccount()
  const selectedNetwork = useSelectedNetwork()
  const effectiveChainId = chainIdOverride ?? selectedNetwork.chainId
  const targetNetworkName = getNetworkDisplayName(
    effectiveChainId,
    selectedNetwork.name,
  )
  const {
    isWrongNetwork,
    walletChainId,
    walletNetworkName,
    isWalletChainSupported,
    isSafeConnected,
    requestSwitchNetwork,
    selectAppNetwork,
    isSwitching,
  } = useNetworkGate({
    desiredChainId: chainIdOverride,
    includeAgreementStatus: false,
  })
  const token = useAuthToken(effectiveChainId)
  const { mutate: login } = useLogin(effectiveChainId)
  const [isMounted, setIsMounted] = useState(false)

  useEffect(() => {
    setIsMounted(true)
  }, [])

  // If no address, tell user to connect wallet
  if (!isMounted || !address) {
    if (title) {
      return (
        <PanelFallback
          title={title}
          message="Connect your wallet to continue."
        />
      )
    }
    return <Typography variant="h6">Connect your wallet to continue</Typography>
  }

  // Block protected actions while the wallet is on a different network,
  // even if a cached JWT exists in storage.
  if (isWrongNetwork) {
    const canSwitchAppToWallet =
      !chainIdOverride &&
      !isSafeConnected &&
      isWalletChainSupported &&
      typeof walletChainId === "number" &&
      walletChainId !== effectiveChainId &&
      Boolean(walletNetworkName)

    if (title) {
      return (
        <PanelFallback
          title={title}
          message={getWrongNetworkDescription({
            targetNetworkName,
            walletNetworkName,
            isSafeConnected,
            canSwitchApp: canSwitchAppToWallet,
          })}
          action={
            isSafeConnected ? undefined : (
              <Box
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <Button
                  variant="contained"
                  size="large"
                  disabled={isSwitching}
                  onClick={() => requestSwitchNetwork(effectiveChainId)}
                >
                  {isSwitching
                    ? "Switching..."
                    : `Switch Wallet to ${targetNetworkName}`}
                </Button>
                {canSwitchAppToWallet && (
                  <Button
                    variant="outlined"
                    color="secondary"
                    size="small"
                    disabled={isSwitching}
                    onClick={() =>
                      selectAppNetwork(walletChainId as SupportedChainId)
                    }
                  >
                    Switch App to {walletNetworkName}
                  </Button>
                )}
              </Box>
            )
          }
        />
      )
    }

    if (isSafeConnected) {
      return (
        <Typography variant="text3" sx={{ color: COLORS.dullRed }}>
          Open Wildcat from a Safe on {targetNetworkName} to edit
        </Typography>
      )
    }

    return (
      <Button
        variant="outlined"
        color="secondary"
        size="small"
        disabled={isSwitching}
        onClick={() => requestSwitchNetwork(effectiveChainId)}
      >
        {isSwitching ? "Switching..." : `Switch to ${targetNetworkName}`}
      </Button>
    )
  }

  // If no token, give user button to login
  if (!token) {
    if (title) {
      return (
        <PanelFallback
          title={title}
          message={loginMessage}
          action={
            <Button
              variant="contained"
              size="large"
              onClick={() => login(address)}
            >
              {buttonText}
            </Button>
          }
        />
      )
    }
    return (
      <Button
        variant="outlined"
        color="secondary"
        size="small"
        onClick={() => login(address)}
      >
        {buttonText}
      </Button>
    )
  }
  // If token, but not admin and requiresAdmin, give user error
  if (requiresAdmin && (!token.isAdmin || token.chainId !== effectiveChainId)) {
    if (title) {
      return (
        <PanelFallback
          title={title}
          message="This account does not have admin access on the selected network."
        />
      )
    }
    return <Typography variant="h6">You are not an admin</Typography>
  }
  // If token, and is admin or doesn't require admin, render children
  // eslint-disable-next-line react/jsx-no-useless-fragment
  return <>{children}</>
}
