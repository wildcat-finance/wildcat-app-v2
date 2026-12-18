import { COLORS } from "@/theme/colors"

import { directoryStyle } from "../admin/style"

const border = `1px solid ${COLORS.whiteLilac}`
const muted = COLORS.blackRock07

export const switcherStyle = {
  display: "flex",
  flexWrap: "wrap",
  gap: "4px",
  borderBottom: border,
  pb: "14px",
  mb: "24px",
  "@container (max-width: 815px)": {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    "& .MuiButton-root": { padding: "6px", fontSize: "13px" },
  },
  "@container (max-width: 510px)": {
    gridTemplateColumns: "1fr 1fr",
    "& .MuiButton-root:first-of-type:nth-last-of-type(3)": {
      gridColumn: "1/-1",
    },
  },
}

export const panelStyle = {
  ...directoryStyle,
  "& .toolbar": { ...directoryStyle["& .toolbar"], marginBottom: "6px" },
  "@container (max-width: 320px)": {
    "& .toolbar:has(.MuiFormControl-root) h1": { fontSize: "19px" },
  },
  "& .intro": {
    display: "grid",
    gap: "6px",
    color: muted,
    marginBottom: "16px",
    overflowWrap: "anywhere",
  },
  "& .controls .options .direction": {
    fontSize: "16px",
    width: "26px",
    borderRight: border,
    marginRight: "4px",
  },
  "& .filters select.more": {
    width: "114px",
    paddingLeft: "6px",
    color: muted,
    "&.active": {
      color: COLORS.ultramarineBlue,
      fontWeight: 600,
      width: "auto",
    },
  },
  "& .opsTable th:nth-of-type(n)": {
    width: "auto",
    height: "40px",
    fontWeight: 500,
    visibility: "visible",
    whiteSpace: "normal",
    overflow: "visible",
    "&:nth-of-type(2)": { padding: "5px 8px" },
  },
  "& .record": {
    cursor: "pointer",
    "&:hover": { backgroundColor: COLORS.hintOfRed },
    "&.expanded": { backgroundColor: COLORS.glitter07 },
  },
  "& .record td, & .policy td": {
    verticalAlign: "middle",
    padding: "6px 8px",
    height: "48px",
    borderBottom: border,
    overflowWrap: "anywhere",
    "&:first-of-type": { paddingLeft: "16px" },
    "&:last-child": { paddingRight: "16px", textAlign: "right" },
  },
  "& .sheet .record button.person": {
    justifyContent: "flex-start",
    textAlign: "left",
    maxWidth: "100%",
    fontWeight: 600,
    "& span": { minWidth: 0, overflowWrap: "anywhere" },
    "& > code": { fontSize: "13px", fontWeight: 500 },
    "& span code": {
      display: "block",
      fontSize: "12px",
      color: muted,
      fontWeight: 500,
    },
  },
  "& .sheet .record button.rowAction": { color: COLORS.ultramarineBlue },
  "& .recordBody": { padding: "12px 16px 16px 38px", overflowWrap: "anywhere" },
  "& .recordBody dl + dl": {
    borderTop: border,
    marginTop: "12px",
    paddingTop: "12px",
  },
  "& .recordTools": {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "8px",
    paddingBottom: "10px",
    marginBottom: "12px",
    borderBottom: border,
  },
  "& dl": {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(175px,100%),1fr))",
    gap: "14px",
    margin: 0,
  },
  "& dt": { color: muted, marginBottom: "3px" },
  "& dd": { margin: 0, fontWeight: 500 },
  "& .registryDetails": {
    gridTemplateColumns: "repeat(auto-fit, minmax(min(145px,100%),1fr))",
    "& dd + dd": { marginTop: "3px" },
    "& .tag.warn": { marginLeft: "6px", paddingBlock: "1px" },
  },
  "& .tags": {
    display: "flex",
    flexWrap: "wrap",
    gap: "4px",
    alignItems: "center",
  },
  "& .tag": {
    display: "inline-block",
    borderRadius: "6px",
    backgroundColor: COLORS.whiteSmoke,
    padding: "3px 7px",
    fontSize: "12px",
    lineHeight: "17px",
    fontWeight: 500,
    "&.good": { backgroundColor: COLORS.lightGreen },
    "&.warn": { backgroundColor: COLORS.oasis, color: COLORS.amberText },
    "&.bad": { backgroundColor: COLORS.remy, color: COLORS.dullRed },
    "&.blue": {
      backgroundColor: COLORS.glitter,
      color: COLORS.ultramarineBlue,
    },
  },
  "& .muted": { color: muted },
  "& .usage": {
    display: "flex",
    gap: "10px",
    alignItems: "center",
    fontVariantNumeric: "tabular-nums",
    flexWrap: "wrap",
    "& .track": {
      width: "72px",
      height: "5px",
      borderRadius: "4px",
      overflow: "hidden",
      background: COLORS.athensGrey,
      "& span": {
        display: "block",
        height: "100%",
        backgroundColor: COLORS.blueRibbon,
      },
      "& span.over": { backgroundColor: COLORS.galliano },
    },
  },
  "& .policy td": { height: "68px" },
  "& .policy td:first-of-type": { fontWeight: 600 },
  "& .policy td>div": { marginTop: "3px" },
  "@container (max-width: 760px)": {
    "& .controls .filters": {
      display: "flex",
      gap: "0 16px",
      justifyContent: "flex-start",
    },
    "& .usage .track": { display: "none" },
    "& .usage": { gap: "4px" },
    "& .record td[data-label='Granted'], & .record td[data-label='Used'], & .record td[data-label='Available']":
      { flex: "1 1 65px" },
    "& .record td[data-label='Registry flags']": { flexBasis: "100%" },
    "& .recordBody": { padding: "12px" },
    "& .opsTable, & .opsTable tbody, & .opsTable .detail, & .opsTable .detail td":
      { display: "block", width: "100%" },
    "& .opsTable thead": { display: "none" },
    "& .record, & .policy": {
      display: "flex",
      alignItems: "flex-start",
      flexWrap: "wrap",
      gap: "12px 16px",
      padding: "12px",
      borderBottom: border,
    },
    "& .opsTable td:nth-of-type(n)": {
      padding: 0,
      height: "auto",
      border: 0,
      minWidth: 0,
      maxWidth: "100%",
      "&[data-label]::before": {
        content: "attr(data-label)",
        display: "block",
        color: muted,
        fontSize: "12px",
        marginBottom: "3px",
      },
    },
    "& .record td:first-of-type, & .policy td:first-of-type": {
      order: -2,
      flex: "1 1 calc(100% - 150px)",
    },
    "& .record td:last-of-type, & .policy td:last-of-type": { order: -1 },
    "& .record td[data-label]": { flex: "1 1 110px" },
    "& .sheet .record button.person": { alignItems: "flex-start" },
    "& .opsTable .detail": { borderBottom: border },
    "& .opsTable .policy td:last-child": { textAlign: "left" },
  },
  "@container (max-width: 470px)": {
    ...directoryStyle["@container (max-width: 470px)"],
    "& .controls .filters:has(select.more)": {
      display: "grid",
      gridTemplateColumns: "1fr 1fr",
      paddingBottom: "6px",
    },
    "& .controls .filters select.more": { paddingLeft: 0, maxWidth: "100%" },
  },
  "@container (min-width: 471px) and (max-width: 660px)": {
    "& .controls .filters:has(select.more)": {
      display: "grid",
      width: "100%",
      gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
      "& button, & select.more": {
        justifyContent: "flex-start",
        paddingLeft: 0,
      },
    },
  },
}
