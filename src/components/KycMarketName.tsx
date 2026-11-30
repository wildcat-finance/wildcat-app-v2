import type { ReactElement } from "react"

import { Box, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import { COLORS } from "@/theme/colors"

export function KycMarketName({
  count,
  children,
}: {
  count?: number
  children: ReactElement
}) {
  const { t } = useTranslation()
  if (!count) return children

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: "6px",
        minWidth: 0,
        width: "100%",
        "& > :first-child": { minWidth: 0, width: "auto" },
      }}
    >
      {children}
      <Typography
        component="span"
        variant="text4"
        sx={{
          flexShrink: 0,
          borderRadius: "6px",
          padding: "1px 5px",
          whiteSpace: "nowrap",
          color: COLORS.blackRock,
          backgroundColor: COLORS.glitter,
        }}
      >
        {t("marketDetails.lender.kyc.policyCount", { count })}
      </Typography>
    </Box>
  )
}
