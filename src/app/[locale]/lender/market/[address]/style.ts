import { Theme, SxProps } from "@mui/material"

export const LenderBannerWrapper: SxProps<Theme> = {
  padding: "4px 32.3% 0 44px",
  flex: "0 0 auto",
}

// Banners bring no spacing below them, so the actions add 12px of their own
// when they follow one.
export const StandaloneActionsWrapper = (
  afterNotice: boolean,
): SxProps<Theme> => ({
  padding: "0 32.3% 0 44px",
  flex: "0 0 auto",
  ...(!afterNotice && {
    "&:not(:first-child)": {
      paddingTop: "12px",
    },
  }),
})

export const StandaloneActionsDivider: SxProps<Theme> = {
  margin: "32px 0 8px",
}

export const DefaultNoticeWrapper = (
  beforeActions: boolean,
): SxProps<Theme> => ({
  padding: {
    xs: 0,
    md: `0 32.3% ${beforeActions ? "12px" : "26px"} 44px`,
  },
  flex: "0 0 auto",
  "&:not(:first-child)": {
    paddingTop: { md: "12px" },
  },
})

export const MarketPageContainer = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  containerType: "inline-size",
}

export const MarketContentColumn = {
  display: "flex",
  flexDirection: "column",
}

export const SectionContainer = (theme: Theme): SxProps<Theme> => ({
  width: "100%",
  padding: "0 32.3% 24px 44px",
  [theme.breakpoints.down("md")]: {
    padding: "12px 0px 0px",
  },
})
