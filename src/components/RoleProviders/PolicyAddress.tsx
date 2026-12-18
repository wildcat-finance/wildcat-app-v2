import { useEffect, useState } from "react"

import { Box, IconButton, SvgIcon, Tooltip } from "@mui/material"
import { getAddress } from "viem"

import Copy from "@/assets/icons/copy_icon.svg"
import External from "@/assets/icons/link_icon.svg"
import { useBlockExplorer } from "@/hooks/useBlockExplorer"
import { COLORS } from "@/theme/colors"

export function PolicyAddress({
  address,
  label,
}: {
  address: string
  label: string
}) {
  const { getAddressUrl } = useBlockExplorer()
  const value = getAddress(address)
  const [feedback, setFeedback] = useState("")
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setFeedback("Copied")
    } catch {
      setFeedback("Select the address to copy")
    }
  }
  useEffect(() => {
    if (!feedback) return undefined
    const timer = setTimeout(() => setFeedback(""), 1800)
    return () => clearTimeout(timer)
  }, [feedback])

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        minWidth: 0,
        maxWidth: "100%",
        gap: "3px",
        "& code": {
          fontFamily: "monospace",
          fontSize: "12px",
          userSelect: "all",
          wordBreak: "break-all",
          textWrap: "balance",
          "@container (max-width: 415px)": {
            fontSize: "11px",
            letterSpacing: "-0.35px",
          },
          minWidth: 0,
          lineHeight: "18px",
        },
        "& .MuiIconButton-root": {
          p: "4px",
          color: COLORS.blackRock07,
          "&:hover": { color: COLORS.ultramarineBlue },
        },
        "& svg": { width: "17px", height: "17px" },
        "& path": { fill: "currentColor" },
      }}
    >
      <code>{value}</code>
      <Tooltip
        describeChild
        open={!!feedback}
        title={feedback || "Copy address"}
      >
        <IconButton aria-label={`Copy ${label} address`} onClick={copy}>
          <SvgIcon>
            <Copy />
          </SvgIcon>
        </IconButton>
      </Tooltip>
      <IconButton
        aria-label={`View ${label} on block explorer`}
        title="View on block explorer"
        href={getAddressUrl(value)}
        target="_blank"
        rel="noopener noreferrer"
      >
        <SvgIcon>
          <External />
        </SvgIcon>
      </IconButton>
    </Box>
  )
}
