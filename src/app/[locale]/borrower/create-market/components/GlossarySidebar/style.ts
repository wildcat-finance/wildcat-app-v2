import { COLORS } from "@/theme/colors"

export const GlossaryContainer = {
  width: "267px",
  minWidth: "267px",
  minHeight: "100%",
  height: "max-content",
  padding: "44px 44px 0 24px",
  display: "flex",
  flexDirection: "column",
  borderLeft: `1px solid ${COLORS.blackRock006}`,
}

export const GlossaryItem = {
  display: "flex",
  flexDirection: "column",
  gap: "4px",
  margin: "0 -10px 8px",
  padding: "6px 10px",
  borderRadius: "8px",
  transition: "opacity 160ms ease, background-color 160ms ease",
}
