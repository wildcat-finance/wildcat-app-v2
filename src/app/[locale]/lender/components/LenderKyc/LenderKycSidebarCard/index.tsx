"use client"

import { MouseEvent } from "react"

import {
  Box,
  Button,
  ButtonBase,
  Link as MuiLink,
  SxProps,
  Theme,
  Typography,
} from "@mui/material"
import { useTranslation } from "react-i18next"

import LoaderIcon from "@/assets/icons/verificationLoader_icon.svg?url"
import ShieldIcon from "@/assets/icons/verificationShield_icon.svg"
import NotStartedBackground from "@/assets/pictures/verificationCard_bg.png"
import PendingBackground from "@/assets/pictures/verificationPendingCard_bg.png"
import { Trans } from "@/components/Translation"
import { useOpenVerificationDialog } from "@/components/VerifiedOnly"
import { EXTERNAL_LINKS } from "@/constants/external-links"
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
  PendingCardButtonSx,
  PendingCardSx,
  PendingIconSx,
  PendingRowSx,
  PendingTextSx,
  SomaLinkSx,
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

export const KycSomaText = ({ i18nKey }: { i18nKey: string }) => (
  <Trans
    i18nKey={i18nKey}
    components={{
      somaLink: (
        <MuiLink
          href={EXTERNAL_LINKS.SOMA_FINANCE}
          target="_blank"
          rel="noopener noreferrer"
          underline="always"
          sx={SomaLinkSx}
        />
      ),
    }}
  />
)

export const KycPendingDescription = () => {
  const { t } = useTranslation()
  return <>{t("lender.kyc.sidebar.pending.description")}</>
}

export const KycPendingCardButton = ({ onOpen }: { onOpen?: () => void }) => {
  const { t } = useTranslation()
  const openVerificationDialog = useOpenVerificationDialog()

  const handleClick = (event: MouseEvent) => {
    openVerificationDialog(event)
    onOpen?.()
  }

  return (
    <ButtonBase
      aria-haspopup="dialog"
      aria-label={t("lender.kyc.sidebar.pending.action")}
      onClick={handleClick}
      sx={PendingCardButtonSx}
    />
  )
}

const NotStartedContent = () => {
  const { t } = useTranslation()
  const openVerificationDialog = useOpenVerificationDialog()

  return (
    <>
      <Box sx={{ ...ContentSx, ...TitleRowSx }}>
        <ShieldIcon aria-hidden="true" />
        <Typography variant="text2" color={COLORS.white}>
          {t("lender.kyc.sidebar.title")}
        </Typography>
      </Box>

      <Typography
        variant="text4"
        color={COLORS.white}
        sx={{ ...ContentSx, opacity: 0.8 }}
      >
        {t("lender.kyc.sidebar.description")}
      </Typography>

      <Button
        variant="contained"
        size="small"
        fullWidth
        aria-haspopup="dialog"
        onClick={openVerificationDialog}
        sx={{ ...ContentSx, ...ButtonSx }}
      >
        <Typography variant="text4Highlighted" color={COLORS.bunker}>
          {t("lender.kyc.sidebar.button")}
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
          {t("lender.kyc.sidebar.pending.title")}
        </Typography>
        <Typography variant="text4" color={COLORS.white} sx={{ opacity: 0.8 }}>
          <KycPendingDescription />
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
        pending
          ? "lender.kyc.sidebar.pending.title"
          : "lender.kyc.sidebar.title",
      )}
      sx={pending ? PendingCardSx : NotStartedCardSx}
    >
      <CardBackground pending={pending} />
      {pending ? <PendingContent /> : <NotStartedContent />}
      {pending && <KycPendingCardButton />}
    </Box>
  )
}
