"use client"

import { useEffect, useRef, useState } from "react"

import { usePathname } from "next/navigation"
import { useAccount, useSwitchChain } from "wagmi"

import { useLenderKycEntryAvailable } from "@/app/[locale]/lender/hooks/useLenderKyc"
import { ConnectWalletDialog } from "@/components/Header/HeaderButton/ConnectWalletDialog"
import { MobileConnectWallet } from "@/components/MobileConnectWallet"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { isLenderPath } from "@/hooks/useNetworkGate"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useLenderVerificationStatus } from "@/providers/lenderVerificationContext"
import { useAppDispatch, useAppSelector } from "@/store/hooks"
import {
  setLenderKycConnectRequested,
  setLenderKycDialogOpen,
} from "@/store/slices/lenderKycDialogSlice/lenderKycDialogSlice"
import { isServiceAgreementPath } from "@/utils/serviceAgreementParty"

import { LenderKycDialog } from "../LenderKycDialog"

export const LenderKycDialogHost = () => {
  const dispatch = useAppDispatch()
  const open = useAppSelector((state) => state.lenderKycDialog.open)
  const connectRequested = useAppSelector(
    (state) => state.lenderKycDialog.connectRequested,
  )
  const { address, status: walletStatus, chainId: walletChainId } = useAccount()
  const pathname = usePathname()
  const { switchChain } = useSwitchChain()
  const switchRequested = useRef(false)
  const previousWalletStatus = useRef(walletStatus)
  const isAvailable = useLenderKycEntryAvailable()
  const verificationStatus = useLenderVerificationStatus()
  const isMobile = useMobileResolution()
  const { chainId } = useSelectedNetwork()
  const [isMounted, setIsMounted] = useState(false)

  useEffect(() => {
    if (open && isAvailable) setIsMounted(true)
  }, [open, isAvailable])

  useEffect(() => {
    if (isAvailable) return
    dispatch(setLenderKycDialogOpen(false))
    setIsMounted(false)
  }, [isAvailable, dispatch])

  useEffect(() => {
    if (!connectRequested) switchRequested.current = false
  }, [connectRequested])

  useEffect(() => {
    const previous = previousWalletStatus.current
    previousWalletStatus.current = walletStatus
    if (walletStatus === "disconnected" && previous !== "disconnected")
      dispatch(setLenderKycConnectRequested(false))
  }, [walletStatus, dispatch])

  useEffect(() => {
    if (
      connectRequested &&
      !isLenderPath(pathname) &&
      !isServiceAgreementPath(pathname)
    )
      dispatch(setLenderKycConnectRequested(false))
  }, [connectRequested, pathname, dispatch])

  useEffect(() => {
    if (
      !connectRequested ||
      walletStatus !== "connected" ||
      walletChainId === chainId ||
      switchRequested.current
    )
      return
    switchRequested.current = true
    switchChain(
      { chainId },
      { onError: () => dispatch(setLenderKycConnectRequested(false)) },
    )
  }, [
    connectRequested,
    walletStatus,
    walletChainId,
    chainId,
    switchChain,
    dispatch,
  ])

  useEffect(() => {
    if (!connectRequested || !isAvailable || !verificationStatus) return
    dispatch(setLenderKycConnectRequested(false))
    if (verificationStatus !== "verified")
      dispatch(setLenderKycDialogOpen(true))
  }, [connectRequested, isAvailable, verificationStatus, dispatch])

  const connectOpen = connectRequested && walletStatus === "disconnected"
  const dismissConnect = () => dispatch(setLenderKycConnectRequested(false))
  const ConnectDialog = isMobile ? MobileConnectWallet : ConnectWalletDialog

  return (
    <>
      <ConnectDialog
        open={connectOpen}
        handleClose={() => {}}
        onDismiss={dismissConnect}
      />
      {isMounted && address && (
        <LenderKycDialog
          open={open}
          address={address}
          chainId={chainId}
          onClose={() => dispatch(setLenderKycDialogOpen(false))}
          onExited={() => setIsMounted(false)}
        />
      )}
    </>
  )
}
