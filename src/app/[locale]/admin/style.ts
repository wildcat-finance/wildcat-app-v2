import { COLORS } from "@/theme/colors"
import { TYPOGRAPHY } from "@/theme/typography"

const line = `1px solid ${COLORS.whiteLilac}`
const muted = COLORS.blackRock07

// The SVG loader can strip the viewBox. Keep 24px icons scalable in the directories.
export const directoryIconProps = {
  viewBox: "0 0 24 24",
  "aria-hidden": true,
} as const

const spread = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  flexWrap: "wrap",
  gap: "8px 12px",
}
const icon = {
  width: "14px",
  height: "14px",
  flexShrink: 0,
  "& path": { fill: "currentColor" },
}

export const directoryStyle = {
  containerType: "inline-size",
  flex: "1 1 auto",
  minHeight: 0,
  overflow: "auto",
  padding: "44px 24px 44px 44px",
  "@media (max-width:1000px)": {
    padding: "20px 14px",
    backgroundColor: COLORS.white,
    borderRadius: "12px",
  },
  ...TYPOGRAPHY.text3,
  color: COLORS.blackRock,
  fontVariantNumeric: "tabular-nums",
  "& .toolbar": {
    ...spread,
    marginBottom: "20px",
    "& h1": { marginRight: "auto" },
    "& .MuiButton-startIcon path": { fill: "currentColor" },
    "& .MuiInputBase-root": { height: "36px" },
    "& .MuiFormControl-root": { height: "auto" },
    "& .MuiInputBase-root svg path": { fill: muted },
  },
  "& .notice": {
    ...spread,
    background: COLORS.lightGreen,
    padding: "4px 12px",
    borderRadius: "10px",
    marginBottom: "14px",
  },
  "& .sheet": { border: line, borderRadius: "12px", overflow: "hidden" },
  "& .controls": {
    ...spread,
    padding: "0 14px",
    gap: "0 10px",
    borderBottom: line,
  },
  "& .filters, & .options": {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "0 14px",
  },
  "& .options": { marginLeft: "auto", gap: "6px", padding: "5px 0" },
  "& .sheet button:not(.MuiButtonBase-root), & select": {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    font: "inherit",
    color: "inherit",
    background: "transparent",
    border: 0,
    padding: 0,
    cursor: "pointer",
    minHeight: "28px",
    "& svg": icon,
    "&:disabled": { color: COLORS.greySuit, cursor: "default" },
    "&:enabled:hover": { color: COLORS.ultramarineBlue },
  },
  "& :focus-visible": {
    outline: `2px solid ${COLORS.blueRibbon}`,
    outlineOffset: "2px",
  },
  "& .sheet .filters button:not(.MuiButtonBase-root)": {
    minHeight: "48px",
    borderBottom: "2px solid transparent",
    color: muted,
    "& span": {
      ...TYPOGRAPHY.text4Highlighted,
      borderRadius: "5px",
      padding: "1px 5px",
      backgroundColor: COLORS.whiteSmoke,
    },
    "&[aria-pressed=true]": {
      borderColor: COLORS.ultramarineBlue,
      color: COLORS.ultramarineBlue,
      fontWeight: 600,
      "& span": { backgroundColor: COLORS.glitter },
    },
  },
  "& select": { maxWidth: "100%" },
  "& .options select + select": { borderLeft: line, paddingLeft: "10px" },
  "& .pager": {
    ...spread,
    padding: "5px 14px",
    color: muted,
    minHeight: "46px",
  },
  "& .pager .options button": { width: "28px" },
  "& .empty": {
    ...TYPOGRAPHY.text2,
    display: "flex",
    gap: "12px",
    padding: "48px 16px",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    color: muted,
  },
  "& table": {
    borderCollapse: "collapse",
    tableLayout: "fixed",
    textAlign: "left",
    width: "100%",
    font: "inherit",
  },
  "& th, & .entry td": {
    boxSizing: "border-box",
    padding: "5px 8px",
    borderBottom: line,
    overflowWrap: "anywhere",
    verticalAlign: "middle",
    "&:first-of-type": { paddingLeft: "16px" },
    "&:last-child": { textAlign: "right", paddingRight: "16px" },
  },
  "& th": {
    fontWeight: 500,
    color: muted,
    backgroundColor: COLORS.hintOfRed,
    "&:nth-of-type(2)": { width: "12%" },
    "&:nth-of-type(3)": { width: "19%" },
    "&:nth-of-type(4), &:nth-of-type(5)": { width: "13.5%" },
    "&:last-child": { width: "15%" },
  },
  "& .entry": {
    cursor: "pointer",
    "&:hover": { backgroundColor: COLORS.hintOfRed },
  },
  "& .entry.expanded, & .entry.expanded:hover": {
    backgroundColor: COLORS.glitter07,
  },
  "& .entry .identity:not(.MuiButtonBase-root)": {
    textAlign: "left",
    justifyContent: "flex-start",
    maxWidth: "100%",
    fontWeight: 600,
  },
  "& .entry .rowAction:not(.MuiButtonBase-root)": {
    color: COLORS.ultramarineBlue,
  },
  "& .up": { transform: "rotate(180deg)" },
  "& .right": { transform: "rotate(-90deg)" },
  "& .left": { transform: "rotate(90deg)" },
  "& .entry code": {
    fontFamily: "monospace",
    fontSize: "12px",
    fontWeight: 500,
    color: muted,
  },
  "& .identity code, & .mobileDate": { display: "none" },
  "& .badge, & .node": {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "5px",
    padding: "3px 7px",
    borderRadius: "7px",
    fontSize: "12px",
    lineHeight: "18px",
    "& svg": icon,
  },
  "& .registered": {
    backgroundColor: COLORS.lightGreen,
    color: COLORS.blackRock,
  },
  "& .ready": {
    backgroundColor: COLORS.glitter,
    color: COLORS.ultramarineBlue,
  },
  "& .awaiting": { backgroundColor: COLORS.oasis, color: COLORS.amberText },
  "& .detail>td": {
    backgroundColor: COLORS.hintOfRed,
    borderBottom: line,
    padding: 0,
  },
  "@container (max-width: 875px)": {
    "& .identity code": { display: "block" },
    "& th:nth-of-type(2), & .entry td:nth-of-type(2)": {
      width: 0,
      padding: 0,
      overflow: "hidden",
      whiteSpace: "nowrap",
      visibility: "hidden",
    },
    "& th:nth-of-type(3)": { width: "24%" },
    "& th:nth-of-type(4), & th:nth-of-type(5), & th:last-child": {
      width: "16%",
    },
    "& .controls": { padding: "0 10px" },
    "& .filters": { gap: "0 10px" },
    "& .sheet .filters button:not(.MuiButtonBase-root)": { minHeight: "40px" },
  },
  "@container (max-width: 680px)": {
    "& .toolbar .MuiFormControl-root": { order: 1, width: "100%" },
    "& table, & tbody, & .detail, & .detail>td": {
      display: "block",
      width: "100%",
    },
    "& thead, & .entry td:nth-of-type(2), & .entry td:nth-of-type(4), & .dash":
      { display: "none" },
    "& .entry": {
      display: "grid",
      gridTemplateColumns: "minmax(0,1fr) minmax(0,auto)",
      gap: "6px",
      alignItems: "center",
      padding: "10px",
      borderBottom: line,
    },
    "& .entry td:nth-of-type(n)": { padding: 0, border: 0 },
    "& .entry td:nth-of-type(3)": { textAlign: "right", maxWidth: "145px" },
    "& .entry td:nth-of-type(5)": { color: muted, fontSize: "12px" },
    "& .mobileDate": { display: "inline" },
    "& .options": { marginLeft: 0 },
    "& .filters": { justifyContent: "space-between" },
  },
  "@container (max-width: 470px)": {
    "& .filters": {
      display: "grid",
      gridTemplateColumns: "auto auto",
      width: "100%",
    },
    "& .sheet .filters button:not(.MuiButtonBase-root)": {
      justifyContent: "flex-start",
    },
    "& .options": { gap: "3px" },
  },
}

export const detailStyle = {
  padding: "0 18px 0 38px",
  overflowWrap: "anywhere",
  "& .spread": spread,
  "& .tools": { padding: "11px 0", borderBottom: line },
  "& .panels": {
    display: "grid",
    gridTemplateColumns: "1fr 1.06fr",
    gap: "24px",
    padding: "15px 0 17px",
    color: muted,
  },
  "& section": {
    minWidth: 0,
    "&+section": { borderLeft: line, paddingLeft: "24px" },
  },
  "& h3, & dd, & .MuiTypography-text2Highlighted": { color: COLORS.blackRock },
  "& ol, & dl": {
    display: "grid",
    margin: "10px 0 0",
    padding: 0,
    gap: "11px 14px",
    listStyle: "none",
  },
  "& li": {
    position: "relative",
    display: "flex",
    gap: "10px",
    minHeight: "40px",
    "&:not(:last-child)::after": {
      content: '""',
      position: "absolute",
      borderLeft: `1px solid ${COLORS.iron}`,
      left: "11px",
      top: "25px",
      bottom: "-9px",
    },
  },
  "& .node": {
    padding: 0,
    width: "23px",
    height: "23px",
    borderRadius: "50%",
    flexShrink: 0,
  },
  "& .pending": {
    backgroundColor: COLORS.athensGrey,
    "&:after": {
      content: '""',
      width: "9px",
      height: "9px",
      border: `1px solid ${COLORS.manate}`,
      borderRadius: "50%",
    },
  },
  "& .event": { flex: 1, "& .spread": { gap: "0 8px" } },
  "& dl": { gridTemplateColumns: "repeat(6,minmax(0,1fr))" },
  "& dl>div": { gridColumn: "span 3" },
  "& dl.withAlias>div:nth-of-type(-n+3)": { gridColumn: "span 2" },
  "& dl .wide": { gridColumn: "1/-1", whiteSpace: "pre-wrap" },
  "& dd": { margin: 0 },
  "@container (max-width: 875px)": {
    "& .panels": { gap: "14px" },
    "& section+section": { paddingLeft: "14px" },
    padding: "0 14px",
  },
  "@container (max-width: 680px)": {
    "& .panels": { gridTemplateColumns: "1fr" },
    "& section+section": {
      borderLeft: 0,
      borderTop: line,
      padding: "14px 0 0",
    },
    "& .tools>div": { flexWrap: "wrap" },
  },
}

export const dialogStyle = {
  "&& .MuiDialog-paper": {
    minWidth: "0 !important",
    margin: "16px",
    width: "calc(100% - 32px)",
    maxHeight: "calc(100% - 32px)",
    borderRadius: "16px",
    padding: 0,
    overflowWrap: "anywhere",
  },
  "& .MuiDialogActions-root": {
    padding: "16px 24px",
    flexWrap: "wrap",
    gap: "10px",
    borderTop: line,
  },
  "& .MuiDialogTitle-root": { ...TYPOGRAPHY.title2 },
}
