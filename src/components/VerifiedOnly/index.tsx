"use client"

import { MouseEvent } from "react"

import { Box, Button, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import { FilterSwitch } from "@/components/FilterSwitch"
import { useLenderVerificationStatus } from "@/providers/lenderVerificationContext"
import { useAppDispatch } from "@/store/hooks"
import {
  setLenderKycConnectRequested,
  setLenderKycDialogOpen,
} from "@/store/slices/lenderKycDialogSlice/lenderKycDialogSlice"
import { COLORS } from "@/theme/colors"
import { LenderMarketAction } from "@/utils/marketOnboarding"

import { VerificationShieldIcon } from "./VerificationShieldIcon"

export const VerifiedOnlyChip = ({
  size = "small",
}: {
  size?: "small" | "medium" | "mobile"
}) => {
  const { t } = useTranslation()
  const padding = {
    small: "0 4px 0 2px",
    medium: "2px 8px 2px 4px",
    mobile: "0 8px 0 4px",
  }[size]

  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: "3px",
        width: "fit-content",
        padding,
        borderRadius: "20px",
        boxShadow: `inset 0 0 0 1px ${COLORS.hawkesBlue}`,
        flexShrink: 0,
      }}
    >
      <VerificationShieldIcon tone="blue" />
      <Typography
        component="span"
        variant={size === "mobile" ? "mobText4" : "text4"}
        color={COLORS.ultramarineBlue}
        sx={{ whiteSpace: "nowrap" }}
      >
        {t("lender.kyc.markets.verifiedOnly")}
      </Typography>
    </Box>
  )
}

export const VerifiedOnlyMarker = ({
  tone,
  isMobile = false,
}: {
  tone: "light" | "muted"
  isMobile?: boolean
}) => {
  const { t } = useTranslation()
  const isLight = tone === "light"
  const isCaption = isLight || isMobile

  return (
    <Box
      component="span"
      sx={{ display: "inline-flex", alignItems: "center", gap: "4px" }}
    >
      {isLight ? (
        <VerificationShieldIcon tone={isMobile ? "soft" : "light"} />
      ) : (
        <VerificationShieldIcon tone="muted" size={isMobile ? 8 : undefined} />
      )}
      <Typography
        component="span"
        variant={isCaption ? "caption" : "text4"}
        color={isLight ? COLORS.white : COLORS.manate}
        sx={{ opacity: 0.8, whiteSpace: "nowrap" }}
      >
        {t("lender.kyc.markets.verifiedOnly")}
      </Typography>
    </Box>
  )
}

const stopRowNavigation = (event: MouseEvent) => {
  event.preventDefault()
  event.stopPropagation()
}

export const useOpenVerificationDialog = () => {
  const dispatch = useAppDispatch()
  const verification = useLenderVerificationStatus()

  return (event?: MouseEvent) => {
    event?.preventDefault()
    event?.stopPropagation()
    dispatch(
      verification
        ? setLenderKycDialogOpen(true)
        : setLenderKycConnectRequested(true),
    )
  }
}

export const VerificationActionButton = ({
  action,
}: {
  action:
    | LenderMarketAction.GetVerified
    | LenderMarketAction.VerificationInProgress
}) => {
  const { t } = useTranslation()
  const openDialog = useOpenVerificationDialog()

  if (action === LenderMarketAction.VerificationInProgress) {
    // Directory rows are links, and a disabled button lets the click through.
    return (
      <Box
        component="span"
        sx={{ display: "inline-flex" }}
        onClick={stopRowNavigation}
        onAuxClick={stopRowNavigation}
      >
        <Button size="small" variant="contained" color="secondary" disabled>
          {t("lender.kyc.markets.inProgress")}
        </Button>
      </Box>
    )
  }

  return (
    <Button
      size="small"
      variant="contained"
      color="secondary"
      aria-haspopup="dialog"
      onClick={openDialog}
      sx={{ color: COLORS.blackRock }}
    >
      {t("lender.kyc.markets.getVerified")}
    </Button>
  )
}

export const isVerificationAction = (
  action: LenderMarketAction | undefined,
): action is
  | LenderMarketAction.GetVerified
  | LenderMarketAction.VerificationInProgress =>
  action === LenderMarketAction.GetVerified ||
  action === LenderMarketAction.VerificationInProgress

export const VerifiedOnlySwitch = ({
  checked,
  onChange,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
}) => {
  const { t } = useTranslation()

  return (
    <FilterSwitch
      label={t("lender.kyc.markets.filter")}
      checked={checked}
      onChange={onChange}
    />
  )
}
