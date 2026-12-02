import { useId, useRef, useState } from "react"

import { Box, MenuItem, Select, Typography } from "@mui/material"
import type { KycBankPolicy } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"

import ExtendedCheckbox from "@/components/@extended/ExtendedСheckbox"
import {
  describeKycAudience,
  type SelectedKycPolicy,
} from "@/lib/kyc/policyCatalog"
import { COLORS } from "@/theme/colors"

type Props = {
  policies: (SelectedKycPolicy & { banks: readonly KycBankPolicy[] })[]
  selected: SelectedKycPolicy[]
  canSelect: boolean
  onChange: (policies: SelectedKycPolicy[]) => void
}

export function KycPolicySelect({
  policies,
  selected,
  canSelect,
  onChange,
}: Props) {
  const { t } = useTranslation()
  const labelId = useId()
  const anchor = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState<number>()
  const values = selected.map(({ address }) => address.toLowerCase())

  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography component="p" id={labelId} variant="text3" sx={{ mb: "6px" }}>
        {t("borrower.kyc.policies")}
      </Typography>
      <Select<string[]>
        ref={anchor}
        labelId={labelId}
        multiple
        fullWidth
        displayEmpty
        value={values}
        onOpen={() => setWidth(anchor.current?.clientWidth)}
        onChange={(event) => {
          const next = event.target.value
          if (!canSelect || typeof next === "string") return
          const options = [...policies, ...selected]
          onChange(
            next.flatMap((value) => {
              const policy = options.find(
                ({ address }) => address.toLowerCase() === value,
              )
              return policy
                ? [{ address: policy.address, name: policy.name }]
                : []
            }),
          )
        }}
        renderValue={() => {
          if (!selected.length)
            return (
              <Box component="span" sx={{ color: COLORS.santasGrey }}>
                {t("borrower.kyc.choosePolicies")}
              </Box>
            )
          const names = selected
            .map(({ name, address }) => name || address)
            .join(", ")
          return (
            <Box component="span" title={names}>
              {names}
            </Box>
          )
        }}
        MenuProps={{
          anchorOrigin: { vertical: "bottom", horizontal: "left" },
          transformOrigin: { vertical: "top", horizontal: "left" },
          PaperProps: { sx: { width, maxWidth: "calc(100vw - 16px)" } },
        }}
        sx={{
          height: "44px",
          "& .MuiSelect-select.MuiInputBase-input": {
            height: "20px",
            minHeight: "20px",
            padding: "11px 40px 11px 15px",
          },
        }}
      >
        {policies.map(({ address, name, banks }) => (
          <MenuItem
            key={address}
            value={address.toLowerCase()}
            disabled={!canSelect}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              whiteSpace: "normal",
              "&.Mui-disabled": { opacity: 1, color: COLORS.santasGrey },
              "&.Mui-selected": {
                color: COLORS.blackRock,
                background: "transparent",
                "&:hover, &.Mui-focusVisible": { background: COLORS.hintOfRed },
              },
            }}
          >
            <ExtendedCheckbox
              checked={values.includes(address.toLowerCase())}
              disabled
              inputProps={{ "aria-hidden": true, tabIndex: -1 }}
              sx={{
                padding: 0,
                "& ::before": {
                  transform: "translate(-3px, -3px) scale(0.75)",
                },
              }}
            />
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "baseline",
                columnGap: "12px",
                minWidth: 0,
                overflowWrap: "anywhere",
              }}
            >
              <Typography component="span" variant="text3">
                {name || address}
              </Typography>
              <Typography
                component="span"
                variant="text4"
                color={COLORS.blackRock07}
              >
                {describeKycAudience(banks, t)}
              </Typography>
            </Box>
          </MenuItem>
        ))}
      </Select>
    </Box>
  )
}
