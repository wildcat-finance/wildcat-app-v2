import * as React from "react"
import { Fragment } from "react"

import { Box, Divider, Typography } from "@mui/material"

import { TooltipButton } from "@/components/TooltipButton"
import { TransactionBlockProps } from "@/components/TransactionBlock/interface"
import { COLORS } from "@/theme/colors"

import {
  AmountContainer,
  BlockContainer,
  RowContainer,
  RowsContainer,
  TitleContainer,
  TopRowContainer,
} from "./style"

export const TransactionBlock = ({
  title,
  tooltip,
  amount,
  warning,
  asset,
  children,
  subtitle,
  status,
  extraContent,
  footerContent,
  rows,
}: TransactionBlockProps) => (
  <Box sx={BlockContainer}>
    {/* Header group: the subtitle sits OUTSIDE the row that holds the action
        button, so it spans the full card width instead of the leftover column. */}
    <Box>
      <Box sx={TopRowContainer}>
        <Box sx={{ flex: "1 1 auto", minWidth: 0 }}>
          <Box sx={TitleContainer}>
            <Typography
              variant="text4"
              sx={{
                color: COLORS.manate,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                minWidth: 0,
              }}
              title={title}
            >
              {title}
            </Typography>
            <TooltipButton value={tooltip} />
          </Box>

          <Box sx={AmountContainer}>
            <Typography
              variant="title3"
              sx={{
                color: warning ? COLORS.carminePink : "",
                minWidth: 0,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
              title={amount}
            >
              {amount}
            </Typography>
            <Typography
              variant="text4"
              sx={{
                marginTop: "6px",
                color: warning ? COLORS.carminePink : COLORS.bunker,
                flexShrink: 0,
              }}
            >
              {asset}
            </Typography>
          </Box>
        </Box>

        <Box
          sx={{
            flex: "0 1 152px",
            minWidth: "96px",
            maxWidth: "152px",
            display: "flex",
            justifyContent: "flex-end",
            "& > *": {
              width: "100%",
              minWidth: 0,
            },
            "& .MuiButton-root": {
              width: "100%",
              minWidth: "96px",
              paddingLeft: "12px",
              paddingRight: "12px",
            },
          }}
        >
          {children}
        </Box>
      </Box>

      {subtitle !== undefined && (
        <Typography
          variant="text4"
          sx={{
            color: COLORS.manate,
            marginTop: "4px",
            display: "block",
            whiteSpace: "nowrap",
          }}
        >
          {subtitle || "\u00A0"}
        </Typography>
      )}

      {status && (
        <Typography
          variant="text4"
          sx={{
            color: COLORS.santasGrey,
            marginTop: "8px",
            display: "block",
          }}
        >
          {status}
        </Typography>
      )}
    </Box>

    {extraContent && (
      <>
        <Divider sx={{ borderColor: COLORS.whiteLilac }} />
        <Box sx={{ width: "100%" }}>{extraContent}</Box>
      </>
    )}

    {!!rows?.length && (
      <>
        {!extraContent && <Divider sx={{ borderColor: COLORS.whiteLilac }} />}

        <Box sx={RowsContainer}>
          {rows.map((row) => (
            <Fragment key={row.label}>
              <Box sx={RowContainer}>
                <Typography
                  variant="text3"
                  sx={{
                    color: COLORS.manate,
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  {row.label}
                </Typography>
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-end",
                    minWidth: 0,
                  }}
                >
                  <Typography
                    variant="text3"
                    sx={{
                      color: COLORS.blackRock,
                      whiteSpace: "nowrap",
                      minWidth: 0,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                    title={row.value}
                  >
                    {row.value}
                  </Typography>
                  {row.subvalue && (
                    <Typography
                      variant="text4"
                      sx={{
                        color: COLORS.manate,
                        fontSize: "11px",
                        lineHeight: "14px",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {row.subvalue}
                    </Typography>
                  )}
                </Box>
              </Box>
              {row.details}
            </Fragment>
          ))}
        </Box>
      </>
    )}

    {footerContent && <Box sx={{ width: "100%" }}>{footerContent}</Box>}
  </Box>
)
