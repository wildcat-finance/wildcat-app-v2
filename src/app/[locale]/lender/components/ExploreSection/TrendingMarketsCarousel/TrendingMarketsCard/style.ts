import { COLORS } from "@/theme/colors"
import { lh, pxToRem } from "@/theme/units"

export const CardTextStyle = {
  fontSize: pxToRem(11),
  lineHeight: lh(16, 11),
}

export const CardContainerStyle = {
  width: "100%",
  minWidth: "222px",
  height: "100%",
  display: "flex",
  flexDirection: "column",
  gap: "4px",
  overflow: "hidden",
  padding: "4px",
  border: `1px solid ${COLORS.iron}`,
  borderRadius: "12px",
  backgroundColor: COLORS.white,
}

export const CardHeaderStyle = {
  width: "100%",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "8px",
  padding: "6px 6px 7px",
  borderBottom: `1px solid ${COLORS.iron}`,
}

export const CardIconStyle = {
  width: "16px",
  height: "16px",
  flexShrink: 0,
}

export const CardContentStyle = {
  width: "100%",
  flexGrow: 1,
  display: "flex",
  flexDirection: "column",
  gap: "4px",
}

export const CtaAreaStyle = {
  display: "flex",
  flexDirection: "column",
  margin: "auto 4px 0",
}

export const VerifiedOnlyTabStyle = {
  height: "40px",
  display: "flex",
  alignItems: "flex-start",
  justifyContent: "center",
  gap: "3px",
  marginBottom: "-24px",
  padding: "2px 4px 0 2px",
  border: `1px solid ${COLORS.hawkesBlue}`,
  borderRadius: "8px",
  "& svg": { marginTop: "1px" },
}

export const MarketContainerStyle = {
  position: "relative",
  width: "100%",
  boxSizing: "border-box",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "6px",
  minHeight: "36px",
  margin: 0,
  padding: "10px 8px",
  borderRadius: "10px",
  backgroundColor: COLORS.bunker,
  color: COLORS.white,
  textDecoration: "none",
  cursor: "pointer",
}

export const VerificationCtaStyle = {
  border: "none",
  font: "inherit",
  textAlign: "left",
}

export const VerificationPendingCtaStyle = {
  backgroundColor: COLORS.athensGrey,
  cursor: "default",
}

export const SupplyProgressTrackStyle = {
  width: "100%",
  height: "3px",
  borderRadius: "1.5px",
  backgroundColor: COLORS.whiteLilac,
  overflow: "hidden",
}

export const SupplyProgressFillStyle = {
  height: "100%",
  borderRadius: "inherit",
  backgroundColor: COLORS.blueRibbon,
  opacity: 0.8,
}

export const CardChipStyle = {
  width: "fit-content",
  display: "flex",
  alignItems: "center",
  gap: "2px",
  padding: "0 6px 0 4px",
  borderRadius: "20px",
  backgroundColor: COLORS.blackHaze,
}
