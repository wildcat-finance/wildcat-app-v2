import { GridColDef } from "@mui/x-data-grid"

import { COLORS } from "@/theme/colors"

const DEFAULT_COLUMN_WIDTH = 100
const DEFAULT_COLUMN_MIN_WIDTH = 50
const MAX_PINNED_ACTION_WIDTH = 100

type ColumnWidthDef = Pick<GridColDef, "flex" | "width" | "minWidth">

export const getGridMinWidth = (
  columns: readonly ColumnWidthDef[],
  horizontalPadding = 0,
) =>
  columns.reduce((total, column) => {
    const minWidth = column.minWidth ?? DEFAULT_COLUMN_MIN_WIDTH
    const width = column.flex
      ? minWidth
      : Math.max(column.width ?? DEFAULT_COLUMN_WIDTH, minWidth)
    return total + width
  }, horizontalPadding)

export const getPinnedActionColumnSx = (rightInset = 0) => ({
  "& .MuiDataGrid-cell[data-field='button']": {
    position: "sticky" as const,
    right: rightInset,
    zIndex: 1,
    marginLeft: "auto",
    backgroundColor: COLORS.white,
    ...(rightInset > 0 && { boxShadow: `${rightInset}px 0 0 ${COLORS.white}` }),
  },
  "& .MuiDataGrid-row:hover .MuiDataGrid-cell[data-field='button']": {
    backgroundImage: `linear-gradient(${COLORS.alabaster05}, ${COLORS.alabaster05})`,
  },
  "& .MuiDataGrid-cell[data-field='destinationsCount'] button": {
    scrollMarginRight: `${MAX_PINNED_ACTION_WIDTH + rightInset}px`,
  },
})
