"use client"

import { useEffect, useState } from "react"

import { useAccount } from "wagmi"

import { useLenderKycEntryAvailable } from "@/app/[locale]/lender/hooks/useLenderKyc"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useAppDispatch, useAppSelector } from "@/store/hooks"
import { setLenderKycDialogOpen } from "@/store/slices/lenderKycDialogSlice/lenderKycDialogSlice"

import { LenderKycDialog } from "../LenderKycDialog"

export const LenderKycDialogHost = () => {
  const dispatch = useAppDispatch()
  const open = useAppSelector((state) => state.lenderKycDialog.open)
  const { address } = useAccount()
  const isAvailable = useLenderKycEntryAvailable()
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

  if (!isMounted || !address) return null

  return (
    <LenderKycDialog
      open={open}
      address={address}
      chainId={chainId}
      onClose={() => dispatch(setLenderKycDialogOpen(false))}
      onExited={() => setIsMounted(false)}
    />
  )
}
