"use client"

import { Box, Button, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import ShieldIcon from "@/assets/icons/verificationShield_icon.svg"
import CardBackground from "@/assets/pictures/verificationCard_bg.png"
import { useAppDispatch } from "@/store/hooks"
import { setLenderKycDialogOpen } from "@/store/slices/lenderKycDialogSlice/lenderKycDialogSlice"
import { COLORS } from "@/theme/colors"

import {
  BackgroundImageSx,
  BackgroundLayerSx,
  BackgroundRotationSx,
  BackgroundSx,
  ButtonSx,
  CardSx,
  ContentSx,
  TitleRowSx,
} from "./style"

export const LenderKycSidebarCard = () => {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()

  return (
    <Box
      component="aside"
      aria-label={t("lenderKyc.sidebar.title")}
      sx={CardSx}
    >
      <Box aria-hidden="true" sx={BackgroundLayerSx}>
        <Box sx={BackgroundSx}>
          <Box sx={BackgroundRotationSx}>
            <Box
              sx={{
                ...BackgroundImageSx,
                backgroundImage: `url(${CardBackground.src})`,
              }}
            />
          </Box>
        </Box>
      </Box>

      <Box sx={{ ...ContentSx, ...TitleRowSx }}>
        <ShieldIcon aria-hidden="true" />
        <Typography variant="text2" color={COLORS.white}>
          {t("lenderKyc.sidebar.title")}
        </Typography>
      </Box>

      <Typography
        variant="text4"
        color={COLORS.white}
        sx={{ ...ContentSx, opacity: 0.8 }}
      >
        {t("lenderKyc.sidebar.description")}
      </Typography>

      <Button
        variant="contained"
        size="small"
        fullWidth
        onClick={() => dispatch(setLenderKycDialogOpen(true))}
        sx={{ ...ContentSx, ...ButtonSx }}
      >
        <Typography variant="text4Highlighted" color={COLORS.bunker}>
          {t("lenderKyc.sidebar.button")}
        </Typography>
      </Button>
    </Box>
  )
}
