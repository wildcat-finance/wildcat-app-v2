import { ReactNode } from "react"

import { Box, Link as MuiLink, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import ExtendedCheckbox from "@/components/@extended/ExtendedСheckbox"
import { Trans } from "@/components/Translation"
import { COLORS } from "@/theme/colors"

import { TermsButtonSx, TermsLabelSx } from "../style"

/// Opens the terms panel. A button, so a click inside the checkbox label reads
/// the terms without ticking the box.
export const TermsButton = ({
  onClick,
  children,
}: {
  onClick: () => void
  children?: ReactNode
}) => (
  <MuiLink
    component="button"
    type="button"
    underline="always"
    color={COLORS.blueRibbon}
    onClick={(event) => {
      event.preventDefault()
      onClick()
    }}
    sx={TermsButtonSx}
  >
    {children}
  </MuiLink>
)

type KycTermsCheckboxProps = {
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
  onOpenTerms: () => void
}

export const KycTermsCheckbox = ({
  checked,
  disabled,
  onChange,
  onOpenTerms,
}: KycTermsCheckboxProps) => (
  <Box
    component="label"
    sx={{
      ...TermsLabelSx,
      cursor: disabled ? "default" : "pointer",
    }}
  >
    <ExtendedCheckbox
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
      sx={{
        padding: 0,
        marginTop: "2px",
        "& ::before": { transform: "translate(-3px, -3px) scale(0.75)" },
      }}
    />
    <Typography variant="text3" color={COLORS.blackRock}>
      <Trans
        i18nKey="modals.lenderKyc.terms"
        components={{ termsLink: <TermsButton onClick={onOpenTerms} /> }}
      />
    </Typography>
  </Box>
)

export const KycTermsStatement = ({
  onOpenTerms,
}: {
  onOpenTerms: () => void
}) => (
  <Typography variant="text3" color={COLORS.blackRock}>
    <Trans
      i18nKey="modals.lenderKyc.termsByReturning"
      components={{ termsLink: <TermsButton onClick={onOpenTerms} /> }}
    />
  </Typography>
)

export const KycPrivacyNotice = () => {
  const { t } = useTranslation()

  return (
    <Typography variant="text4" component="p" color={COLORS.santasGrey}>
      {t("modals.lenderKyc.privacyNotice")}
    </Typography>
  )
}
