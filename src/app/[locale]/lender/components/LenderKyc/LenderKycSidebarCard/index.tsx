"use client"

import { Box, Button, Link as MuiLink, Typography } from "@mui/material"
import { Trans, useTranslation } from "react-i18next"

import { LenderKycVerificationState } from "@/app/[locale]/lender/hooks/useLenderKyc"
import LoaderIcon from "@/assets/icons/verificationLoader_icon.svg?url"
import ShieldIcon from "@/assets/icons/verificationShield_icon.svg"
import NotStartedBackground from "@/assets/pictures/verificationCard_bg.png"
import PendingBackground from "@/assets/pictures/verificationPendingCard_bg.png"
import { EXTERNAL_LINKS } from "@/constants/external-links"
import { useAppDispatch } from "@/store/hooks"
import { setLenderKycDialogOpen } from "@/store/slices/lenderKycDialogSlice/lenderKycDialogSlice"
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
  SomaLinkSx,
  TitleRowSx,
} from "./style"

const CardBackground = ({ pending }: { pending: boolean }) => (
  <Box aria-hidden="true" sx={BackgroundLayerSx}>
    <Box sx={pending ? PendingBackgroundSx : NotStartedBackgroundSx}>
      <Box sx={BackgroundRotationSx}>
        <Box
          sx={{
            ...(pending
              ? PendingBackgroundImageSx
              : NotStartedBackgroundImageSx),
            backgroundImage: `url(${
              (pending ? PendingBackground : NotStartedBackground).src
            })`,
          }}
        />
      </Box>
    </Box>
  </Box>
)

const NotStartedContent = () => {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()

  return (
    <>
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
          {t("lenderKyc.sidebar.pending.title")}
        </Typography>
        <Typography variant="text4" color={COLORS.white} sx={{ opacity: 0.8 }}>
          <Trans
            i18nKey="lenderKyc.sidebar.pending.description"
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
        </Typography>
      </Box>
    </Box>
  )
}

export const LenderKycSidebarCard = ({
  state,
}: {
  state: Exclude<LenderKycVerificationState, "verified">
}) => {
  const { t } = useTranslation()
  const pending = state === "pending"

  return (
    <Box
      component="aside"
      aria-label={t(
        pending ? "lenderKyc.sidebar.pending.title" : "lenderKyc.sidebar.title",
      )}
      sx={pending ? PendingCardSx : NotStartedCardSx}
    >
      <CardBackground pending={pending} />
      {pending ? <PendingContent /> : <NotStartedContent />}
    </Box>
  )
}
