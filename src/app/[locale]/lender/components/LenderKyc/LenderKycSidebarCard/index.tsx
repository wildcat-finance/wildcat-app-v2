"use client"

import { Box, Button, SxProps, Theme, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import LoaderIcon from "@/assets/icons/verificationLoader_icon.svg?url"
import ShieldIcon from "@/assets/icons/verificationShield_icon.svg"
import NotStartedBackground from "@/assets/pictures/verificationCard_bg.png"
import PendingBackground from "@/assets/pictures/verificationPendingCard_bg.png"
import type { LenderVerificationStatus } from "@/lib/kyc/lenderPolicyStatus"
import { COLORS } from "@/theme/colors"

import {
  BackgroundLayerSx,
  BackgroundRotationSx,
  ButtonSx,
  ContentSx,
  NotStartedBackgroundImageSx,
  NotStartedBackgroundSx,
  NotStartedCardSx,
  PendingBackgroundImageSx,
  PendingBackgroundSx,
  PendingCardSx,
  PendingIconSx,
  PendingRowSx,
  PendingTextSx,
  TitleRowSx,
} from "./style"

export const KycCardBackground = ({
  frameSx,
  imageSx,
  picture,
}: {
  frameSx: SxProps<Theme>
  imageSx: SxProps<Theme>
  picture: string
}) => (
  <Box aria-hidden="true" sx={BackgroundLayerSx}>
    <Box sx={frameSx}>
      <Box sx={BackgroundRotationSx}>
        <Box sx={imageSx} style={{ backgroundImage: `url(${picture})` }} />
      </Box>
    </Box>
  </Box>
)

const CardBackground = ({ pending }: { pending: boolean }) => (
  <KycCardBackground
    frameSx={pending ? PendingBackgroundSx : NotStartedBackgroundSx}
    imageSx={pending ? PendingBackgroundImageSx : NotStartedBackgroundImageSx}
    picture={(pending ? PendingBackground : NotStartedBackground).src}
  />
)

const NotStartedContent = () => {
  const { t } = useTranslation()

  return (
    <>
      <Box sx={{ ...ContentSx, ...TitleRowSx }}>
        <ShieldIcon aria-hidden="true" />
        <Typography variant="text2" color={COLORS.white}>
          {t("common.kyc.getVerified")}
        </Typography>
      </Box>

      <Typography
        variant="text4"
        color={COLORS.white}
        sx={{ ...ContentSx, opacity: 0.8 }}
      >
        {t("common.kyc.description")}
      </Typography>

      <Button
        variant="contained"
        size="small"
        fullWidth
        disabled
        sx={{ ...ContentSx, ...ButtonSx }}
      >
        <Typography variant="text4Highlighted" color={COLORS.bunker}>
          {t("common.kyc.getVerified")}
        </Typography>
      </Button>
    </>
  )
}

const PendingContent = () => {
  const { t } = useTranslation()

  return (
    <Box sx={{ ...ContentSx, ...PendingRowSx }}>
      <Box sx={PendingIconSx}>
        <Box
          component="img"
          src={LoaderIcon.src}
          width={16}
          height={16}
          alt=""
        />
      </Box>

      <Box sx={PendingTextSx}>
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

export const LenderKycSidebarCard = ({
  state,
}: {
  state: Exclude<LenderVerificationStatus, "verified">
}) => {
  const { t } = useTranslation()
  const pending = state === "pending"

  return (
    <Box
      component="aside"
      aria-label={t(
        pending ? "common.kyc.inProgress" : "common.kyc.getVerified",
      )}
      sx={pending ? PendingCardSx : NotStartedCardSx}
    >
      <CardBackground pending={pending} />
      {pending ? <PendingContent /> : <NotStartedContent />}
    </Box>
  )
}
