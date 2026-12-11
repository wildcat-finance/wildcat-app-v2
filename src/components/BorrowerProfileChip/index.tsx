import * as React from "react"

import { Box, Paper, SvgIcon, Tooltip, Typography } from "@mui/material"
import { useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"

import Avatar from "@/assets/icons/avatar_icon.svg"
import DefaultedIcon from "@/assets/icons/defaulted_icon.svg"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { COLORS } from "@/theme/colors"

const CHIP_SIZE_STYLES = {
  tiny: {
    avatar: "12px",
    gap: "4px",
    padding: "1px 8px 1px 2px",
    radius: "12px",
    initialFont: "6px",
    initialLineHeight: "8px",
    fontSize: "10px",
    lineHeight: "14px",
    badgeGap: "4px",
    desktopTextVariant: "text4",
  },
  card: {
    avatar: "12px",
    gap: "4px",
    padding: "0 8px 0 2px",
    radius: "12px",
    initialFont: "6px",
    initialLineHeight: "8px",
    fontSize: "11px",
    lineHeight: "16px",
    badgeGap: "4px",
    desktopTextVariant: "text4",
  },
  small: {
    avatar: "12px",
    gap: "5px",
    padding: "2px 7px 2px 5px",
    radius: "10px",
    initialFont: "6px",
    initialLineHeight: "8px",
    fontSize: "10px",
    lineHeight: "14px",
    badgeGap: "4px",
    desktopTextVariant: "text4",
  },
  default: {
    avatar: "12px",
    gap: "6px",
    padding: "2px 8px 2px 6px",
    radius: "12px",
    initialFont: "6px",
    initialLineHeight: "8px",
    fontSize: undefined,
    lineHeight: undefined,
    badgeGap: "4px",
    desktopTextVariant: "text4",
  },
  medium: {
    avatar: "14px",
    gap: "6px",
    padding: "2px 8px 2px 6px",
    radius: "12px",
    initialFont: "7px",
    initialLineHeight: "9px",
    fontSize: "13px",
    lineHeight: "18px",
    badgeGap: "4px",
    desktopTextVariant: "text4",
  },
  large: {
    avatar: "18px",
    gap: "8px",
    padding: "4px 10px 4px 6px",
    radius: "14px",
    initialFont: "9px",
    initialLineHeight: "12px",
    fontSize: "16px",
    lineHeight: "22px",
    badgeGap: "4px",
    desktopTextVariant: "text4",
  },
  header: {
    avatar: "16px",
    gap: "6px",
    padding: "2px 8px 2px 4px",
    radius: "12px",
    initialFont: "8px",
    initialLineHeight: "11px",
    fontSize: undefined,
    lineHeight: undefined,
    badgeGap: "6px",
    desktopTextVariant: "text2",
  },
} as const

export const DefaultedBorrowerBadge = ({ count }: { count: number }) => {
  const { t } = useTranslation()
  const isMobile = useMobileResolution()

  return (
    <Tooltip
      placement="bottom-start"
      arrow={false}
      title={
        <Paper>
          <Typography
            variant={isMobile ? "mobText4" : "text4"}
            color={COLORS.blackRock}
            sx={{ whiteSpace: "nowrap" }}
          >
            {t("marketDetails.defaults.borrowerBadge.tooltip", { count })}
          </Typography>
        </Paper>
      }
      componentsProps={{
        tooltip: {
          sx: {
            p: 0,
            bgcolor: "transparent",
            boxShadow: "none",
            borderRadius: 0,
            maxWidth: "none",
          },
        },
      }}
    >
      <Box
        sx={{
          width: "12px",
          height: "12px",
          borderRadius: "8px",
          bgcolor: COLORS.blackRock,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <SvgIcon sx={{ fontSize: "12px", "& path": { fill: COLORS.white } }}>
          <DefaultedIcon />
        </SvgIcon>
      </Box>
    </Tooltip>
  )
}

export const BorrowerProfileChip = ({
  borrower,
  size = "default",
  href,
  defaultedMarketsCount,
}: {
  borrower: string | undefined
  size?: "tiny" | "card" | "small" | "default" | "medium" | "large" | "header"
  href?: string
  defaultedMarketsCount?: number
}) => {
  const isMobile = useMobileResolution()
  const router = useRouter()
  const sizeStyles = CHIP_SIZE_STYLES[size]

  return (
    <Box
      onClick={
        href
          ? (event: React.MouseEvent) => {
              event.preventDefault()
              event.stopPropagation()
              router.push(href)
            }
          : undefined
      }
      sx={{
        width: "fit-content",
        minWidth: 0,
        display: "flex",
        gap: sizeStyles.gap,
        alignItems: "center",
        padding: sizeStyles.padding,
        borderRadius: sizeStyles.radius,
        bgcolor: COLORS.whiteSmoke,
        ...(href && {
          cursor: "pointer",
          "&:hover": { bgcolor: COLORS.athensGrey },
        }),
      }}
    >
      {borrower && borrower.startsWith("0") ? (
        <SvgIcon
          sx={{
            fontSize: sizeStyles.avatar,
            "& circle": { fill: "#4CA6D9", opacity: 1 },
            "& path": { fill: COLORS.white },
          }}
        >
          <Avatar />
        </SvgIcon>
      ) : (
        <Box
          sx={{
            width: sizeStyles.avatar,
            height: sizeStyles.avatar,
            borderRadius: "50%",
            bgcolor: "#4CA6D9",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flex: "0 0 auto",
          }}
        >
          <Typography
            variant="mobText4"
            sx={{
              fontSize: sizeStyles.initialFont,
              lineHeight: sizeStyles.initialLineHeight,
              color: COLORS.white,
              textAlign: "center",
            }}
          >
            {borrower?.trim()?.[0]}
          </Typography>
        </Box>
      )}

      <Typography
        variant={isMobile ? "mobText4" : sizeStyles.desktopTextVariant}
        sx={{
          minWidth: 0,
          overflow: "hidden",
          ...((size === "tiny" || size === "card") && {
            color: COLORS.blackRock,
          }),
          fontSize: sizeStyles.fontSize,
          lineHeight: sizeStyles.lineHeight,
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {borrower}
      </Typography>

      {!!defaultedMarketsCount && (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: sizeStyles.badgeGap,
            flexShrink: 0,
          }}
        >
          <Typography variant="caption" color={COLORS.greySuit}>
            |
          </Typography>
          <DefaultedBorrowerBadge count={defaultedMarketsCount} />
        </Box>
      )}
    </Box>
  )
}
