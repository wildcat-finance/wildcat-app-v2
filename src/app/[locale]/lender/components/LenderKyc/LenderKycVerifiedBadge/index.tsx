import { Box, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import { VerificationShieldIcon } from "@/components/VerifiedOnly/VerificationShieldIcon"
import { COLORS } from "@/theme/colors"

export function LenderKycVerifiedBadge({ large = false }: { large?: boolean }) {
  const { t } = useTranslation()
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "4px",
        padding: large ? "5px 7px 5px 3px" : "1px 7px 1px 3px",
        borderRadius: "20px",
        border: `1px solid ${COLORS.hawkesBlue}`,
        color: COLORS.ultramarineBlue,
      }}
    >
      <VerificationShieldIcon tone="blue" />
      <Typography
        component="span"
        variant="text4"
        sx={{
          whiteSpace: "nowrap",
          ...(large && { fontSize: "11px", lineHeight: "16px" }),
        }}
      >
        {t("common.kyc.completed")}
      </Typography>
    </Box>
  )
}
