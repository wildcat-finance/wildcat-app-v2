import { COLORS } from "@/theme/colors"

const BannerBaseSx = {
  position: "relative",
  overflow: "hidden",
  display: "flex",
  alignItems: "center",
  gap: "12px",
  width: "100%",
  boxSizing: "border-box",
  backgroundColor: COLORS.bunker,
}

export const NotStartedBannerSx = {
  ...BannerBaseSx,
  padding: "12px 20px",
  borderRadius: "40px",
}

export const PendingBannerSx = {
  ...BannerBaseSx,
  padding: "12px 16px",
  borderRadius: "46px",
}

const BackgroundFrameBaseSx = {
  position: "absolute",
  transform: "translate(-50%, -50%)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
}

export const NotStartedBackgroundFrameSx = {
  ...BackgroundFrameBaseSx,
  width: "1107.187px",
  height: "2126.137px",
  left: "calc(50% - 81.41px)",
  top: "calc(50% + 893.07px)",
}

export const PendingBackgroundFrameSx = {
  ...BackgroundFrameBaseSx,
  width: "1269.155px",
  height: "2437.165px",
  left: "calc(50% - 32.41px)",
  top: "calc(50% - 333.93px)",
}

const BackgroundImageBaseSx = {
  opacity: 0.5,
  backgroundRepeat: "no-repeat",
  backgroundSize: "100% 113.16%",
  backgroundPosition: "left top",
}

export const NotStartedBackgroundImageSx = {
  ...BackgroundImageBaseSx,
  width: "2093.158px",
  height: "1039.038px",
}

export const PendingBackgroundImageSx = {
  ...BackgroundImageBaseSx,
  width: "2399.361px",
  height: "1191.036px",
}

export const ContentSx = {
  position: "relative",
}

export const IconSx = {
  ...ContentSx,
  display: "flex",
  flexShrink: 0,
}

export const PendingIconSx = {
  ...IconSx,
  padding: "4px 0",
}

export const TextColumnSx = {
  ...ContentSx,
  display: "flex",
  flexDirection: "column",
  flex: "1 0 0",
  minWidth: 0,
}

export const ButtonSx = {
  ...ContentSx,
  flexShrink: 0,
  height: "28px",
  minHeight: "28px",
  padding: "6px 12px",
  borderRadius: "28px",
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
