"use client"

import { Box, Button, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import { KycCardBackground } from "@/app/[locale]/lender/components/LenderKyc/LenderKycSidebarCard"
import LoaderIcon from "@/assets/icons/verificationLoaderLarge_icon.svg?url"
import NotStartedBackground from "@/assets/pictures/verificationCard_bg.png"
import PendingBackground from "@/assets/pictures/verificationPendingCard_bg.png"
import { VerificationShieldIcon } from "@/components/VerifiedOnly/VerificationShieldIcon"
import type { LenderVerificationStatus } from "@/lib/kyc/lenderPolicyStatus"
import { COLORS } from "@/theme/colors"

import {
  ButtonSx,
  MenuLoaderSx,
  MenuNotStartedCardSx,
  MenuNotStartedContentSx,
  MenuNotStartedFrameSx,
  MenuNotStartedTitleSx,
  MenuPendingCardSx,
  MenuPendingContentSx,
  MenuPendingFrameSx,
  MenuPendingTextSx,
  NotStartedImageSx,
  PendingImageSx,
  StickyLoaderSx,
  StickyNotStartedCardSx,
  StickyNotStartedContentSx,
  StickyNotStartedFrameSx,
  StickyNotStartedImageSx,
  StickyNotStartedTitleSx,
  StickyPendingCardSx,
  StickyPendingContentSx,
  StickyPendingFrameSx,
  StickyPendingTextSx,
} from "./style"

export type LenderKycMobileCardPlacement = "menu" | "sticky"

type LenderKycMobileCardProps = {
  placement: LenderKycMobileCardPlacement
}

const NotStartedCard = ({ placement }: LenderKycMobileCardProps) => {
  const { t } = useTranslation()
  const isMenu = placement === "menu"

  return (
    <Box
      component="aside"
      aria-label={t("common.kyc.getVerified")}
      sx={isMenu ? MenuNotStartedCardSx : StickyNotStartedCardSx}
    >
      <KycCardBackground
        frameSx={isMenu ? MenuNotStartedFrameSx : StickyNotStartedFrameSx}
        imageSx={isMenu ? NotStartedImageSx : StickyNotStartedImageSx}
        picture={NotStartedBackground.src}
      />

      <Box sx={isMenu ? MenuNotStartedContentSx : StickyNotStartedContentSx}>
        <Box sx={isMenu ? MenuNotStartedTitleSx : StickyNotStartedTitleSx}>
          <VerificationShieldIcon tone="white" size={isMenu ? 24 : 16} />
          <Typography variant="mobText2SemiBold" color={COLORS.white}>
            {t("common.kyc.getVerified")}
          </Typography>
        </Box>

        <Typography
          variant="mobText3"
          color={COLORS.white}
          sx={{ opacity: 0.8 }}
        >
          {t("common.kyc.description")}
        </Typography>
      </Box>

      <Button variant="contained" size="small" fullWidth disabled sx={ButtonSx}>
        <Typography variant="mobText3SemiBold" color={COLORS.bunker}>
          {t("common.kyc.getVerified")}
        </Typography>
      </Button>
    </Box>
  )
}

const PendingCard = ({
  placement,
}: {
  placement: LenderKycMobileCardPlacement
}) => {
  const { t } = useTranslation()
  const isMenu = placement === "menu"

  return (
    <Box
      component="aside"
      aria-label={t("common.kyc.inProgress")}
      sx={isMenu ? MenuPendingCardSx : StickyPendingCardSx}
    >
      <KycCardBackground
        frameSx={isMenu ? MenuPendingFrameSx : StickyPendingFrameSx}
        imageSx={PendingImageSx}
        picture={PendingBackground.src}
      />

      <Box sx={isMenu ? MenuPendingContentSx : StickyPendingContentSx}>
        <Box sx={isMenu ? MenuLoaderSx : StickyLoaderSx}>
          <Box
            component="img"
            src={LoaderIcon.src}
            width={20}
            height={20}
            alt=""
          />
        </Box>

        <Box sx={isMenu ? MenuPendingTextSx : StickyPendingTextSx}>
          <Typography variant="mobText2SemiBold" color={COLORS.white}>
            {t("common.kyc.inProgress")}
          </Typography>
          <Typography
            variant="mobText3"
            color={COLORS.white}
            sx={{ opacity: 0.8 }}
          >
            {t("common.kyc.pendingDescription")}
          </Typography>
        </Box>
      </Box>
    </Box>
  )
}

export const LenderKycMobileCard = ({
  state,
  placement,
}: LenderKycMobileCardProps & {
  state: Exclude<LenderVerificationStatus, "verified">
}) =>
  state === "pending" ? (
    <PendingCard placement={placement} />
  ) : (
    <NotStartedCard placement={placement} />
  )
