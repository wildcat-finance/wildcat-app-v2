"use client"

import { ButtonBase, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import { VerificationShieldIcon } from "@/components/VerifiedOnly/VerificationShieldIcon"
import { useAppDispatch } from "@/store/hooks"
import { setLenderKycDialogOpen } from "@/store/slices/lenderKycDialogSlice/lenderKycDialogSlice"
import { COLORS } from "@/theme/colors"

const BADGE_TONES = {
  verified: {
    border: COLORS.hawkesBlue,
    text: COLORS.ultramarineBlue,
    highlight: COLORS.glitter,
    outline: COLORS.blueRibbon,
    shield: "blue",
    label: "lender.kyc.sidebar.verified",
    action: "lender.kyc.sidebar.verifiedAction",
  },
  resign: {
    border: COLORS.galliano,
    text: COLORS.butteredRum,
    highlight: COLORS.oasis,
    outline: COLORS.butteredRum,
    shield: "yellow",
    label: "lender.kyc.sidebar.resign",
    action: "lender.kyc.sidebar.resign",
  },
} as const

export const LenderKycVerifiedBadge = ({
  size = "default",
  resign = false,
  onOpenDialog,
}: {
  size?: "default" | "large"
  resign?: boolean
  onOpenDialog?: () => void
}) => {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const tone = BADGE_TONES[resign ? "resign" : "verified"]

  const handleClick = () => {
    dispatch(setLenderKycDialogOpen(true))
    onOpenDialog?.()
  }

  return (
    <ButtonBase
      disableRipple
      aria-haspopup="dialog"
      aria-label={t(tone.action)}
      onClick={handleClick}
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "4px",
        width: "100%",
        boxSizing: "border-box",
        fontFamily: "inherit",
        padding: size === "large" ? "5px 7px 5px 3px" : "1px 7px 1px 3px",
        border: `1px solid ${tone.border}`,
        borderRadius: "20px",
        transition: "background-color 0.2s",
        "&:hover": { backgroundColor: tone.highlight },
        "&.Mui-focusVisible": {
          backgroundColor: tone.highlight,
          outline: `2px solid ${tone.outline}`,
          outlineOffset: size === "large" ? "-3px" : "2px",
        },
      }}
    >
      <VerificationShieldIcon tone={tone.shield} />
      <Typography
        variant="text4"
        color={tone.text}
        sx={{
          whiteSpace: "nowrap",
          ...(size === "large" && { fontSize: "11px", lineHeight: "16px" }),
        }}
      >
        {t(tone.label)}
      </Typography>
    </ButtonBase>
  )
}
