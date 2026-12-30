"use client"

import { MouseEvent } from "react"

import { Box, Button, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import {
  KycCardBackground,
  KycPendingCardButton,
  KycPendingDescription,
  KycSomaText,
} from "@/app/[locale]/lender/components/LenderKyc/LenderKycSidebarCard"
import { LenderKycVerificationState } from "@/app/[locale]/lender/hooks/useLenderKyc"
import LoaderIcon from "@/assets/icons/verificationLoaderLarge_icon.svg?url"
import NotStartedBackground from "@/assets/pictures/verificationCard_bg.png"
import PendingBackground from "@/assets/pictures/verificationPendingCard_bg.png"
import { useOpenVerificationDialog } from "@/components/VerifiedOnly"
import { VerificationShieldIcon } from "@/components/VerifiedOnly/VerificationShieldIcon"
import { COLORS } from "@/theme/colors"

import {
  BannerNotStartedFrameSx,
  BannerPendingFrameSx,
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

export type LenderKycMobileCardPlacement = "menu" | "banner" | "sticky"

const NotStartedFrames = {
  menu: MenuNotStartedFrameSx,
  banner: BannerNotStartedFrameSx,
  sticky: StickyNotStartedFrameSx,
}

const PendingFrames = {
  menu: MenuPendingFrameSx,
  banner: BannerPendingFrameSx,
  sticky: StickyPendingFrameSx,
}

type LenderKycMobileCardProps = {
  placement: LenderKycMobileCardPlacement
  verifiedOnly?: boolean
  onOpenDialog?: () => void
}

const NotStartedCard = ({
  placement,
  verifiedOnly,
  onOpenDialog,
}: LenderKycMobileCardProps) => {
  const { t } = useTranslation()
  const openVerificationDialog = useOpenVerificationDialog()
  const isMenu = placement !== "sticky"
  const showMarketCopy = placement === "sticky" && verifiedOnly
  const title = showMarketCopy
    ? t("lenderKyc.marketPage.bannerTitle")
    : t("lenderKyc.sidebar.title")
  const description = showMarketCopy
    ? t("lenderKyc.marketPage.bannerDescription")
    : t("lenderKyc.sidebar.description")

  const handleClick = (event: MouseEvent) => {
    openVerificationDialog(event)
    onOpenDialog?.()
  }

  return (
    <Box
      component="aside"
      aria-label={title}
      sx={isMenu ? MenuNotStartedCardSx : StickyNotStartedCardSx}
    >
      <KycCardBackground
        frameSx={NotStartedFrames[placement]}
        imageSx={isMenu ? NotStartedImageSx : StickyNotStartedImageSx}
        picture={NotStartedBackground.src}
      />

      <Box sx={isMenu ? MenuNotStartedContentSx : StickyNotStartedContentSx}>
        <Box sx={isMenu ? MenuNotStartedTitleSx : StickyNotStartedTitleSx}>
          <VerificationShieldIcon tone="white" size={isMenu ? 24 : 16} />
          <Typography variant="mobText2SemiBold" color={COLORS.white}>
            {title}
          </Typography>
        </Box>

        <Typography
          variant="mobText3"
          color={COLORS.white}
          sx={{ opacity: 0.8 }}
        >
          {isMenu ? (
            <KycSomaText i18nKey="lenderKyc.menu.description" />
          ) : (
            description
          )}
        </Typography>
      </Box>

      <Button
        variant="contained"
        size="small"
        fullWidth
        aria-haspopup="dialog"
        onClick={handleClick}
        sx={ButtonSx}
      >
        <Typography variant="mobText3SemiBold" color={COLORS.bunker}>
          {t("lenderKyc.sidebar.button")}
        </Typography>
      </Button>
    </Box>
  )
}

const PendingCard = ({
  placement,
  onOpenDialog,
}: Omit<LenderKycMobileCardProps, "verifiedOnly">) => {
  const { t } = useTranslation()
  const isMenu = placement !== "sticky"

  return (
    <Box
      component="aside"
      aria-label={t("lenderKyc.sidebar.pending.title")}
      sx={isMenu ? MenuPendingCardSx : StickyPendingCardSx}
    >
      <KycCardBackground
        frameSx={PendingFrames[placement]}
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
            {t("lenderKyc.sidebar.pending.title")}
          </Typography>
          <Typography
            variant="mobText3"
            color={COLORS.white}
            sx={{ opacity: 0.8 }}
          >
            <KycPendingDescription />
          </Typography>
        </Box>
      </Box>
      <KycPendingCardButton onOpen={onOpenDialog} />
    </Box>
  )
}

export const LenderKycMobileCard = ({
  state,
  placement,
  verifiedOnly,
  onOpenDialog,
}: LenderKycMobileCardProps & {
  state: Exclude<LenderKycVerificationState, "verified">
}) =>
  state === "pending" ? (
    <PendingCard placement={placement} onOpenDialog={onOpenDialog} />
  ) : (
    <NotStartedCard
      placement={placement}
      verifiedOnly={verifiedOnly}
      onOpenDialog={onOpenDialog}
    />
  )
