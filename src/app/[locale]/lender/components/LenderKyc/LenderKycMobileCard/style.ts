import { COLORS } from "@/theme/colors"

const CardBaseSx = {
  position: "relative",
  overflow: "hidden",
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
  width: "100%",
  flexShrink: 0,
  boxSizing: "border-box",
  borderRadius: "14px",
  backgroundColor: COLORS.bunker,
}

export const MenuNotStartedCardSx = {
  ...CardBaseSx,
  gap: "10px",
  padding: "16px 12px 12px",
}

export const MenuPendingCardSx = {
  ...CardBaseSx,
  gap: "12px",
  padding: "10px 12px",
}

export const StickyNotStartedCardSx = {
  ...CardBaseSx,
  gap: "12px",
  padding: "10px 12px 12px",
}

export const StickyPendingCardSx = {
  ...CardBaseSx,
  gap: "12px",
  padding: "12px",
}

const FrameBaseSx = {
  position: "absolute",
  transform: "translate(-50%, -50%)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
}

const LargeFrameSx = {
  ...FrameBaseSx,
  width: "752.722px",
  height: "1445.456px",
}

export const MenuNotStartedFrameSx = {
  ...LargeFrameSx,
  left: "calc(50% + 204.86px)",
  top: "calc(50% + 619.73px)",
}

export const MenuPendingFrameSx = {
  ...LargeFrameSx,
  left: "calc(50% - 59.14px)",
  top: "calc(50% - 240.27px)",
}

export const BannerNotStartedFrameSx = {
  ...MenuNotStartedFrameSx,
  left: "min(calc(50% + 204.86px), 360px)",
  "@media (min-width: 600px)": {
    left: "50%",
    transform: "translate(-50%, -50%) scale(1.5)",
  },
}

export const BannerPendingFrameSx = {
  ...MenuPendingFrameSx,
  "@media (min-width: 600px)": {
    top: "calc(50% - 384.43px)",
    transform: "translate(-50%, -50%) scale(1.6)",
  },
}

export const StickyNotStartedFrameSx = {
  ...FrameBaseSx,
  width: "642.563px",
  height: "1233.918px",
  left: "calc(50% - 34.22px)",
  top: "calc(50% + 373.96px)",
}

export const StickyPendingFrameSx = {
  ...LargeFrameSx,
  left: "calc(50% + 55.86px)",
  top: "calc(50% + 23.73px)",
}

const ImageBaseSx = {
  opacity: 0.6,
  backgroundRepeat: "no-repeat",
}

export const NotStartedImageSx = {
  ...ImageBaseSx,
  width: "1423.035px",
  height: "706.391px",
  backgroundSize: "100% 100%",
}

export const StickyNotStartedImageSx = {
  ...ImageBaseSx,
  width: "1214.778px",
  height: "603.012px",
  backgroundSize: "100% 100%",
}

export const PendingImageSx = {
  ...ImageBaseSx,
  width: "1423.035px",
  height: "706.391px",
  backgroundSize: "100% 113.16%",
  backgroundPosition: "left top",
}

const ContentSx = {
  position: "relative",
  display: "flex",
  width: "100%",
}

export const MenuNotStartedContentSx = {
  ...ContentSx,
  flexDirection: "column",
  gap: "4px",
  paddingBottom: "8px",
}

export const MenuNotStartedTitleSx = {
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: "8px",
  padding: "4px 8px 0 0",
}

export const StickyNotStartedContentSx = {
  ...ContentSx,
  flexDirection: "column",
  gap: "2px",
}

export const StickyNotStartedTitleSx = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  padding: "4px 0 0 4px",
}

export const MenuPendingContentSx = {
  ...ContentSx,
  flexDirection: "column",
  gap: "10px",
}

export const StickyPendingContentSx = {
  ...ContentSx,
  alignItems: "flex-start",
  gap: "10px",
}

export const MenuLoaderSx = {
  display: "flex",
  alignItems: "center",
  padding: "5px 0",
}

export const StickyLoaderSx = {
  display: "flex",
  alignItems: "center",
  flexShrink: 0,
  height: "24px",
}

const TextColumnSx = {
  display: "flex",
  flexDirection: "column",
  flex: "1 0 0",
  minWidth: 0,
}

export const MenuPendingTextSx = {
  ...TextColumnSx,
  gap: "4px",
}

export const StickyPendingTextSx = {
  ...TextColumnSx,
  gap: "2px",
}

export const ButtonSx = {
  position: "relative",
  height: "28px",
  minHeight: "28px",
  padding: "6px 12px",
  borderRadius: "8px",
  boxShadow: "none",
  backgroundColor: COLORS.white,
  "&:hover": {
    backgroundColor: COLORS.whiteLilac,
    boxShadow: "none",
  },
  "&.Mui-focusVisible": {
    backgroundColor: COLORS.whiteLilac,
    outline: `2px solid ${COLORS.white}`,
    outlineOffset: "2px",
  },
}
