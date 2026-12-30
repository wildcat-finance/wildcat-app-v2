"use client"

import { Box, Button, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import {
  KycCardBackground,
  KycPendingCardButton,
  KycPendingDescription,
} from "@/app/[locale]/lender/components/LenderKyc/LenderKycSidebarCard"
import { LenderKycVerificationState } from "@/app/[locale]/lender/hooks/useLenderKyc"
import LoaderIcon from "@/assets/icons/verificationLoaderLarge_icon.svg?url"
import ShieldIcon from "@/assets/icons/verificationShieldLarge_icon.svg"
import BannerBackground from "@/assets/pictures/verificationPendingCard_bg.png"
import { useOpenVerificationDialog } from "@/components/VerifiedOnly"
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

const NotStartedBanner = ({ verifiedOnly }: { verifiedOnly: boolean }) => {
  const { t } = useTranslation()
  const openVerificationDialog = useOpenVerificationDialog()
  const title = verifiedOnly
    ? t("lenderKyc.marketPage.bannerTitle")
    : t("lenderKyc.sidebar.title")
  const description = verifiedOnly
    ? t("lenderKyc.marketPage.bannerDescription")
    : t("lenderKyc.sidebar.description")

  return (
    <Box component="section" aria-label={title} sx={NotStartedBannerSx}>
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
          {title}
        </Typography>
        <Typography variant="text4" color={COLORS.white} sx={{ opacity: 0.8 }}>
          {description}
        </Typography>
      </Box>

      <Button
        variant="contained"
        size="small"
        aria-haspopup="dialog"
        onClick={openVerificationDialog}
        sx={ButtonSx}
      >
        <Typography variant="text4Highlighted" color={COLORS.blackRock}>
          {t("lenderKyc.sidebar.button")}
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
      aria-label={t("lenderKyc.sidebar.pending.title")}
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
          {t("lenderKyc.sidebar.pending.title")}
        </Typography>
        <Typography variant="text4" color={COLORS.white} sx={{ opacity: 0.8 }}>
          <KycPendingDescription />
        </Typography>
      </Box>
      <KycPendingCardButton />
    </Box>
  )
}

export const LenderKycMarketBanner = ({
  state,
  verifiedOnly,
}: {
  state: Exclude<LenderKycVerificationState, "verified">
  verifiedOnly: boolean
}) =>
  state === "pending" ? (
    <PendingBanner />
  ) : (
    <NotStartedBanner verifiedOnly={verifiedOnly} />
  )
