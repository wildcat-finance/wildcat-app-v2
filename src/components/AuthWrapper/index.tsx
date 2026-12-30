"use client"

import { useEffect, useState } from "react"

import { Box, Button, Typography } from "@mui/material"
import { useAccount } from "wagmi"

import { useAuthToken, useLogin } from "@/hooks/useApiAuth"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { COLORS } from "@/theme/colors"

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
