import type { SxProps, Theme } from "@mui/material"

import { COLORS } from "@/theme/colors"
import { pageCalcHeights } from "@/utils/constants"

import { BORROWER_PROFILE_VERIFICATION_GUTTER } from "../components/VerificationDisclosure/style"

export const MobileContentContainer = {
  height: "100%",
  display: "flex",
  flexDirection: "column",
}

export const PageContentContainer: SxProps<Theme> = (theme) => ({
  width: "100%",
  height: `calc(100vh - ${pageCalcHeights.page})`,
  padding: `44px ${BORROWER_PROFILE_VERIFICATION_GUTTER} 44px 44px`,
  overflow: "scroll",
  [theme.breakpoints.down("lg")]: {
    paddingRight: "44px",
  },
})

export const DefaultNoticeContainer: SxProps<Theme> = {
  marginBottom: "28px",
}

export const MobileDefaultNoticeContainer = {
  marginBottom: "4px",
}

// On phones the analytics sit on the page gradient, so they get a surface.
export const MobileAnalyticsContainer: SxProps<Theme> = {
  backgroundColor: COLORS.white,
  borderRadius: "14px",
  padding: "12px 16px",
}
