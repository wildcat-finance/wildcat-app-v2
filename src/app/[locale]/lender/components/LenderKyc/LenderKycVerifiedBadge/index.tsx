"use client"

import { ButtonBase, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import { VerificationShieldIcon } from "@/components/VerifiedOnly/VerificationShieldIcon"
import { useAppDispatch } from "@/store/hooks"
import { setLenderKycDialogOpen } from "@/store/slices/lenderKycDialogSlice/lenderKycDialogSlice"
import { COLORS } from "@/theme/colors"

export const LenderKycVerifiedBadge = ({
  size = "default",
  onOpenDialog,
}: {
  size?: "default" | "large"
  onOpenDialog?: () => void
}) => {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()

  const handleClick = () => {
    dispatch(setLenderKycDialogOpen(true))
    onOpenDialog?.()
  }

  return (
    <ButtonBase
      disableRipple
      aria-haspopup="dialog"
      aria-label={t("lenderKyc.sidebar.verifiedAction")}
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
        border: `1px solid ${COLORS.hawkesBlue}`,
        borderRadius: "20px",
        transition: "background-color 0.2s",
        "&:hover": { backgroundColor: COLORS.glitter },
        "&.Mui-focusVisible": {
          backgroundColor: COLORS.glitter,
          outline: `2px solid ${COLORS.blueRibbon}`,
          outlineOffset: size === "large" ? "-3px" : "2px",
        },
      }}
    >
      <VerificationShieldIcon tone="blue" />
      <Typography
        variant="text4"
        color={COLORS.ultramarineBlue}
        sx={{
          whiteSpace: "nowrap",
          ...(size === "large" && { fontSize: "11px", lineHeight: "16px" }),
        }}
      >
        {t("lenderKyc.sidebar.verified")}
      </Typography>
    </ButtonBase>
  )
}
