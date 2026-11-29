import { Box, IconButton, SvgIcon, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import Alert from "@/assets/icons/circledAlertRed_icon.svg"
import Cross from "@/assets/icons/cross_icon.svg"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { COLORS } from "@/theme/colors"

type BorrowerPenaltyWarningProps = {
  variant?: "page" | "modal"
  verificationUnavailable?: boolean
  borrowerHasDefault?: boolean
  onClose?: () => void
}

export const BorrowerPenaltyWarning = ({
  variant = "page",
  verificationUnavailable = false,
  borrowerHasDefault = false,
  onClose,
}: BorrowerPenaltyWarningProps) => {
  const { t } = useTranslation()
  const isMobile = useMobileResolution()
  const isModal = variant === "modal"

  const warningBanner = (
    <Box
      sx={{
        display: "flex",
        alignItems: "flex-start",
        gap: "10px",
        padding: "12px",
        borderRadius: isMobile && !isModal ? "14px" : "8px",
        border: `1px solid ${COLORS.cherub}`,
        backgroundColor: COLORS.remy,
      }}
    >
      <SvgIcon sx={{ fontSize: "16px" }}>
        <Alert />
      </SvgIcon>

      <Typography variant="text3" color={COLORS.dullRed} sx={{ flex: 1 }}>
        {borrowerHasDefault
          ? t("marketDetails.defaults.borrowerNotice.title")
          : t(
              verificationUnavailable
                ? "marketDetails.lender.borrowerPenaltyWarningUnavailable"
                : "marketDetails.lender.borrowerPenaltyWarning",
            )}
      </Typography>
      {onClose && (
        <IconButton
          aria-label={t("marketDetails.shared.banners.dismissNotice")}
          onClick={onClose}
          sx={{
            flexShrink: 0,
            padding: "2px",
            marginTop: "-2px",
            "& path": { fill: COLORS.dullRed },
          }}
        >
          <SvgIcon sx={{ fontSize: "16px" }}>
            <Cross />
          </SvgIcon>
        </IconButton>
      )}
    </Box>
  )

  if (isModal) {
    return <Box paddingX={isMobile ? "20px" : "24px"}>{warningBanner}</Box>
  }

  return (
    <Box
      sx={{
        padding: { xs: "0", md: "0 32.3% 12px 44px" },
      }}
    >
      {warningBanner}
    </Box>
  )
}
