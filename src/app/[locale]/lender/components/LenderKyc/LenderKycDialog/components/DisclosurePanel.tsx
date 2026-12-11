import { ReactNode, Ref, useId } from "react"

import { Box, ButtonBase, SvgIcon, Typography } from "@mui/material"

import UpArrow from "@/assets/icons/upArrow_icon.svg"

import {
  DisclosureButtonSx,
  DisclosureContentSx,
  DisclosurePanelSx,
  PANEL_TRANSITION,
} from "../style"

type DisclosurePanelProps = {
  label: string
  /// Closed rows stack up from the foot of the body; 0 is the lowest.
  row: number
  isOpen: boolean
  /// Drawn over the other rows, so it stays on top while it closes.
  isRaised: boolean
  /// Another panel is open over this row.
  isCovered: boolean
  buttonRef?: Ref<HTMLButtonElement>
  onToggle: () => void
  onTransitionEnd?: () => void
  children: ReactNode
}

/// A row at the foot of the dialog body that expands over the form.
export const DisclosurePanel = ({
  label,
  row,
  isOpen,
  isRaised,
  isCovered,
  buttonRef,
  onToggle,
  onTransitionEnd,
  children,
}: DisclosurePanelProps) => {
  const contentId = useId()

  return (
    <Box
      aria-hidden={isCovered || undefined}
      sx={DisclosurePanelSx({ row, isOpen, isRaised, isCovered })}
      onTransitionEnd={(event) => {
        if (
          event.target === event.currentTarget &&
          event.propertyName === "height"
        )
          onTransitionEnd?.()
      }}
    >
      <ButtonBase
        ref={buttonRef}
        disableRipple
        aria-expanded={isOpen}
        aria-controls={contentId}
        onClick={onToggle}
        sx={DisclosureButtonSx}
      >
        <SvgIcon
          fontSize="small"
          sx={{
            transform: isOpen ? "rotate(0deg)" : "rotate(-90deg)",
            transition: `transform ${PANEL_TRANSITION}`,
          }}
        >
          <UpArrow />
        </SvgIcon>
        <Typography variant="text3Highlighted" color="inherit">
          {label}
        </Typography>
      </ButtonBase>
      <Box
        id={contentId}
        aria-hidden={!isOpen}
        sx={DisclosureContentSx(isOpen)}
      >
        {children}
      </Box>
    </Box>
  )
}
