import { directoryStyle } from "@/app/[locale]/admin/style"
import { COLORS } from "@/theme/colors"
import { pageCalcHeights } from "@/utils/constants"

const border = `1px solid ${COLORS.whiteLilac}`
const muted = COLORS.blackRock07

export const policyStyle = {
  ...directoryStyle,
  width: "100%",
  minWidth: 0,
  height: `calc(100dvh - ${pageCalcHeights.page})`,
  "& .toolbar": {
    ...directoryStyle["& .toolbar"],
    marginBottom: "8px",
    "& h1": { marginRight: "auto", overflowWrap: "anywhere", minWidth: 0 },
  },
  "& .policyMeta": {
    display: "flex",
    gap: "8px 14px",
    alignItems: "center",
    flexWrap: "wrap",
    color: muted,
    marginBottom: "22px",
    "& .badge": { backgroundColor: COLORS.whiteSmoke, color: COLORS.blackRock },
  },
  "& .sheet .filters": {
    display: "flex",
    gap: "0 16px",
    width: "auto",
    justifyContent: "flex-start",
  },
  "& .sheet .controls": { backgroundColor: COLORS.white },
  "& .sheet .filters button:not(.MuiButtonBase-root)": {
    ...directoryStyle["& .sheet .filters button:not(.MuiButtonBase-root)"],
    minHeight: "46px",
  },
  "& .sectionTools": {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "12px",
    justifyContent: "space-between",
    padding: "14px 16px",
    color: muted,
    "& .MuiFormControl-root": { height: "auto" },
    "& .MuiInputBase-root": { height: "36px" },
    "& .MuiButton-root": { flexShrink: 0 },
  },
  "& .policyGrid": {
    border: 0,
    borderTop: border,
    borderRadius: 0,
    minHeight: "96px",
    maxHeight: "62vh",
    "& .MuiDataGrid-columnHeader": {
      backgroundColor: COLORS.hintOfRed,
      color: muted,
    },
    "& .MuiDataGrid-cell": {
      display: "flex",
      alignItems: "center",
      minHeight: "54px",
      height: "auto",
      py: "6px",
    },
    "& .MuiDataGrid-footerContainer": { borderTop: border },
  },
  "& .providerHead, & .providerRow": {
    display: "grid",
    alignItems: "center",
    gridTemplateColumns:
      "minmax(170px,1fr) minmax(365px,1.55fr) minmax(132px,0.65fr) 90px",
    gap: "10px 16px",
    padding: "13px 16px",
    borderTop: border,
  },
  "& .providerHead": {
    backgroundColor: COLORS.hintOfRed,
    color: muted,
    py: "9px",
  },
  "& .providerRow": {
    overflowWrap: "anywhere",
    "& .method": {
      display: "flex",
      alignItems: "center",
      gap: "4px 8px",
      flexWrap: "wrap",
    },
    "& .sub": { color: muted, marginTop: "3px" },
    "& .manage": { justifySelf: "end" },
    "& .badge": {
      padding: "1px 6px",
      fontSize: "11px",
      backgroundColor: COLORS.whiteSmoke,
    },
    "& .badge.kyc": {
      color: COLORS.ultramarineBlue,
      backgroundColor: COLORS.glitter,
    },
    "& .lifetimeLabel": { display: "none" },
    "& .explanation": {
      gridColumn: "1/-1",
      color: muted,
      "& summary": { cursor: "pointer", color: COLORS.ultramarineBlue },
      "& p": { margin: "6px 0 0" },
    },
  },
  "& .statusLine": {
    padding: "8px 16px",
    color: muted,
    "&:empty": { display: "none" },
  },
  "@container (max-width: 910px)": {
    "& .providerHead": { display: "none" },
    "& .providerRow": {
      gridTemplateColumns: "minmax(0,1fr) auto",
      gap: "6px 12px",
      "& .address": { gridColumn: "1/-1", gridRow: 2 },
      "& .lifetime": { gridColumn: "1/-1", gridRow: 3 },
      "& .lifetimeLabel": { display: "inline", color: muted },
      "& .manage": { gridColumn: 2, gridRow: 1 },
    },
  },
  "@container (max-width: 490px)": {
    "& .toolbar h1": { fontSize: "20px", lineHeight: "26px" },
    "& .policyMeta": { gap: "6px 10px", mb: "14px" },
    "& .sheet .controls": { px: "9px" },
    "& .sheet .filters": {
      width: "100%",
      gap: "0 8px",
      justifyContent: "space-between",
    },
    "& .sheet .filters button:not(.MuiButtonBase-root)": {
      minHeight: "42px",
      gap: "3px",
    },
    "& .providerRow, & .sectionTools, & .statusLine": { px: "10px" },
    "& .sectionTools .MuiFormControl-root": { width: "100%" },
  },
}
