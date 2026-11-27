import { COLORS } from "@/theme/colors"

export const CardSx = {
  position: "relative",
  overflow: "hidden",
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
  gap: "10px",
  width: "100%",
  boxSizing: "border-box",
  padding: "10px 12px 12px",
  borderRadius: "14px",
  backgroundColor: COLORS.bunker,
}

export const BackgroundLayerSx = {
  position: "absolute",
  inset: 0,
  overflow: "hidden",
  pointerEvents: "none",
}

export const BackgroundSx = {
  position: "absolute",
  left: "calc(50% + 204.36px)",
  top: "690.73px",
  width: "752.722px",
  height: "1445.456px",
  transform: "translate(-50%, -50%)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
}

export const BackgroundRotationSx = {
  flex: "none",
  transform: "rotate(88.12deg)",
}

export const BackgroundImageSx = {
  width: "1423.035px",
  height: "706.391px",
  opacity: 0.6,
  backgroundSize: "100% 100%",
  backgroundRepeat: "no-repeat",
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
