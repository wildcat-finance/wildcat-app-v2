"use client"

import { Box, Button, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import { KycCardBackground } from "@/app/[locale]/lender/components/LenderKyc/LenderKycSidebarCard"
import LoaderIcon from "@/assets/icons/verificationLoaderLarge_icon.svg?url"
import ShieldIcon from "@/assets/icons/verificationShieldLarge_icon.svg"
import BannerBackground from "@/assets/pictures/verificationPendingCard_bg.png"
import type { LenderVerificationStatus } from "@/lib/kyc/lenderPolicyStatus"
import { COLORS } from "@/theme/colors"

import {
  ButtonSx,
  IconSx,
  NotStartedBackgroundFrameSx,
  NotStartedBackgroundImageSx,
  NotStartedBannerSx,
  PendingBackgroundFrameSx,
  PendingBackgroundImageSx,
  PendingBannerSx,
  PendingIconSx,
  TextColumnSx,
} from "./style"

const NotStartedBanner = () => {
  const { t } = useTranslation()

  return (
    <Box
      component="section"
      aria-label={t("common.kyc.getVerified")}
      sx={NotStartedBannerSx}
    >
      <KycCardBackground
        frameSx={NotStartedBackgroundFrameSx}
        imageSx={NotStartedBackgroundImageSx}
        picture={BannerBackground.src}
      />

      <Box sx={IconSx}>
        <ShieldIcon aria-hidden="true" />
      </Box>

      <Box sx={{ ...TextColumnSx, gap: "2px" }}>
        <Typography variant="text2" color={COLORS.white}>
          {t("common.kyc.getVerified")}
        </Typography>
        <Typography variant="text4" color={COLORS.white} sx={{ opacity: 0.8 }}>
          {t("common.kyc.description")}
        </Typography>
      </Box>

      <Button variant="contained" size="small" disabled sx={ButtonSx}>
        <Typography variant="text4Highlighted" color={COLORS.blackRock}>
          {t("common.kyc.getVerified")}
        </Typography>
      </Button>
    </Box>
  )
}

const PendingBanner = () => {
  const { t } = useTranslation()

  return (
    <Box
      component="section"
      aria-label={t("common.kyc.inProgress")}
      sx={PendingBannerSx}
    >
      <KycCardBackground
        frameSx={PendingBackgroundFrameSx}
        imageSx={PendingBackgroundImageSx}
        picture={BannerBackground.src}
      />

      <Box sx={PendingIconSx}>
        <Box
          component="img"
          src={LoaderIcon.src}
          width={20}
          height={20}
          alt=""
        />
      </Box>

      <Box sx={TextColumnSx}>
        <Typography variant="text3Highlighted" color={COLORS.white}>
          {t("common.kyc.inProgress")}
        </Typography>
        <Typography variant="text4" color={COLORS.white} sx={{ opacity: 0.8 }}>
          {t("common.kyc.pendingDescription")}
        </Typography>
      </Box>
    </Box>
  )
}

export const LenderKycMarketBanner = ({
  state,
}: {
  state: Exclude<LenderVerificationStatus, "verified">
}) => (state === "pending" ? <PendingBanner /> : <NotStartedBanner />)
