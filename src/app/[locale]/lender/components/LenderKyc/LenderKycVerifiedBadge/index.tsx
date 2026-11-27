"use client"

import { ButtonBase, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import { VerificationShieldIcon } from "@/components/VerifiedOnly/VerificationShieldIcon"
import { useAppDispatch } from "@/store/hooks"
import { setLenderKycDialogOpen } from "@/store/slices/lenderKycDialogSlice/lenderKycDialogSlice"
import { COLORS } from "@/theme/colors"

export const LenderKycVerifiedBadge = () => {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()

  return (
    <ButtonBase
      disableRipple
      aria-haspopup="dialog"
      aria-label={t("lenderKyc.sidebar.verifiedAction")}
      onClick={() => dispatch(setLenderKycDialogOpen(true))}
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "4px",
        width: "100%",
        boxSizing: "border-box",
        padding: "1px 7px 1px 3px",
        border: `1px solid ${COLORS.hawkesBlue}`,
        borderRadius: "20px",
        transition: "background-color 0.2s",
        "&:hover": { backgroundColor: COLORS.glitter },
        "&.Mui-focusVisible": {
          backgroundColor: COLORS.glitter,
          outline: `2px solid ${COLORS.blueRibbon}`,
          outlineOffset: "2px",
        },
      }}
    >
      <VerificationShieldIcon tone="blue" />
      <Typography
        variant="text4"
        color={COLORS.ultramarineBlue}
        sx={{ whiteSpace: "nowrap" }}
      >
        {t("lenderKyc.sidebar.verified")}
      </Typography>
    </ButtonBase>
  )
}
