import { Box } from "@mui/material"

/// A small coloured dot beside a sidebar entry. With a title it explains
/// itself on hover and to screen readers; without one it is decorative.
export const StatusDot = ({
  color,
  title,
}: {
  color: string
  title?: string
}) => (
  <Box
    component="span"
    title={title}
    role={title ? "img" : undefined}
    aria-label={title}
    aria-hidden={title ? undefined : true}
    sx={{
      display: "inline-block",
      width: "6px",
      height: "6px",
      flexShrink: 0,
      borderRadius: "50%",
      marginLeft: "6px",
      backgroundColor: color,
    }}
  />
)
