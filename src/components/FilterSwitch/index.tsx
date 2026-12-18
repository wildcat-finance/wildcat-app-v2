import { FormControlLabel, Switch } from "@mui/material"

import { COLORS } from "@/theme/colors"

export type FilterSwitchProps = {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}

export const FilterSwitch = ({
  label,
  checked,
  onChange,
}: FilterSwitchProps) => (
  <FormControlLabel
    label={label}
    control={
      <Switch
        disableRipple
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        sx={{
          width: 27,
          height: 15,
          borderRadius: "7.5px",
          "&:active .MuiSwitch-thumb": { width: 14 },
          "& .MuiSwitch-switchBase": {
            padding: "1.5px",
            "&.Mui-checked": { transform: "translateX(12px)" },
          },
          "& .MuiSwitch-thumb": {
            width: 12,
            height: 12,
            borderRadius: "6px",
            boxShadow: "none",
          },
          "& .MuiSwitch-track": {
            borderRadius: "7.5px",
            backgroundColor: COLORS.iron,
          },
          "& .MuiSwitch-switchBase.Mui-focusVisible + .MuiSwitch-track": {
            outline: `2px solid ${COLORS.ultramarineBlue}`,
            outlineOffset: "1px",
          },
        }}
      />
    }
    sx={{
      margin: 0,
      gap: "8px",
      padding: { xs: "3px 10px 3px 6px", md: "2px 12px" },
      borderRadius: "20px",
      "& .MuiFormControlLabel-label": {
        fontSize: { xs: "12px", md: "13px" },
        lineHeight: "20px",
        fontWeight: 500,
        color: COLORS.blackRock,
        whiteSpace: "nowrap",
      },
    }}
  />
)
