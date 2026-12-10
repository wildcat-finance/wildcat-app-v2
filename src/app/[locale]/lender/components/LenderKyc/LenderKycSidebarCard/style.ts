import { COLORS } from "@/theme/colors"

const CardBaseSx = {
  position: "relative",
  overflow: "hidden",
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
  width: "100%",
  boxSizing: "border-box",
  borderRadius: "14px",
  backgroundColor: COLORS.bunker,
}

export const NotStartedCardSx = {
  ...CardBaseSx,
  gap: "10px",
  padding: "10px 12px 12px",
}

export const PendingCardSx = {
  ...CardBaseSx,
  gap: "12px",
  padding: "10px 12px",
}

export const BackgroundLayerSx = {
  position: "absolute",
  inset: 0,
  overflow: "hidden",
  pointerEvents: "none",
}

const BackgroundBaseSx = {
  position: "absolute",
  width: "752.722px",
  height: "1445.456px",
  transform: "translate(-50%, -50%)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
}

export const NotStartedBackgroundSx = {
  ...BackgroundBaseSx,
  left: "calc(50% + 204.36px)",
  top: "690.73px",
}

export const PendingBackgroundSx = {
  ...BackgroundBaseSx,
  left: "calc(50% - 59.64px)",
  top: "-202.27px",
}

export const BackgroundRotationSx = {
  flex: "none",
  transform: "rotate(88.12deg)",
}

const BackgroundImageBaseSx = {
  width: "1423.035px",
  height: "706.391px",
  opacity: 0.6,
  backgroundRepeat: "no-repeat",
}

export const NotStartedBackgroundImageSx = {
  ...BackgroundImageBaseSx,
  backgroundSize: "100% 100%",
}

export const PendingBackgroundImageSx = {
  ...BackgroundImageBaseSx,
  backgroundSize: "100% 113.16%",
  backgroundPosition: "left top",
}

export const ContentSx = {
  position: "relative",
}

export const TitleRowSx = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  paddingLeft: "4px",
  paddingTop: "4px",
}

export const ButtonSx = {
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

export const PendingRowSx = {
  display: "flex",
  alignItems: "flex-start",
  gap: "10px",
}

export const PendingIconSx = {
  display: "flex",
  alignItems: "center",
  flexShrink: 0,
  padding: "4px 0",
}

export const PendingTextSx = {
  display: "flex",
  flexDirection: "column",
  gap: "4px",
  flex: "1 0 0",
  minWidth: 0,
}

export const SomaLinkSx = {
  color: "inherit",
  textDecorationColor: "currentColor",
  textUnderlinePosition: "from-font",
  textDecorationThickness: "from-font",
}

export const PendingCardButtonSx = {
  position: "absolute",
  inset: 0,
  zIndex: 1,
  borderRadius: "inherit",
  color: COLORS.white,
  "&:hover": {
    backgroundColor: "rgba(255, 255, 255, 0.06)",
  },
  "&.Mui-focusVisible": {
    outline: `2px solid ${COLORS.white}`,
    outlineOffset: "-2px",
  },
}
