import * as React from "react"

import { Box, Button, Typography } from "@mui/material"
import type { SxProps, Theme } from "@mui/material"
import { useTranslation } from "react-i18next"

import { COLORS } from "@/theme/colors"

export const ComposableUnavailableState = ({
  onRetry,
  retrying = false,
  compact = false,
  sx,
}: {
  onRetry: () => void
  retrying?: boolean
  compact?: boolean
  sx?: SxProps<Theme>
}) => {
  const { t } = useTranslation()

  return (
    <Box
      role="status"
      sx={[
        {
          display: "flex",
          flexDirection: "column",
          alignItems: compact ? "center" : "flex-start",
          textAlign: compact ? "center" : "left",
          gap: "4px",
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Typography
        variant={compact ? "mobH3" : "title3"}
        color={COLORS.blackRock}
      >
        {t("destinations.unavailable.title")}
      </Typography>
      <Typography
        variant={compact ? "mobText3" : "text3"}
        color={COLORS.santasGrey}
      >
        {t("destinations.unavailable.subtitle")}
      </Typography>
      <Button
        variant="contained"
        size="small"
        onClick={() => {
          if (!retrying) onRetry()
        }}
        aria-busy={retrying}
        sx={{ marginTop: "8px" }}
      >
        {retrying
          ? t("destinations.unavailable.retrying")
          : t("destinations.unavailable.retry")}
      </Button>
    </Box>
  )
}
