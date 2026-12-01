import { Box, Checkbox, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import { FLAG_GROUPS } from "@/lib/kyc/lenderRegistry"
import {
  type FlagRule,
  type FlagRules,
  POLICY_FLAGS,
  type PolicyFlag,
} from "@/lib/kyc/policyCatalog"
import { COLORS } from "@/theme/colors"

const choices = [
  { rule: "required", label: "admin.kyc.require" },
  { rule: "forbidden", label: "admin.kyc.exclude" },
] as const

export function KycPolicyRuleGrid({
  rules,
  onChange,
  disabled,
}: {
  rules: FlagRules
  onChange: (rules: FlagRules) => void
  disabled: boolean
}) {
  const { t } = useTranslation()

  const changeRule = (
    flag: PolicyFlag,
    rule: Exclude<FlagRule, "ignored">,
    checked: boolean,
  ) => {
    const next: FlagRules = { ...rules, [flag]: checked ? rule : "ignored" }
    if (checked && flag === "countryUS" && next.countryNonUS === rule)
      delete next.countryNonUS
    if (checked && flag === "countryNonUS" && next.countryUS === rule)
      delete next.countryUS
    onChange(next)
  }

  return (
    <Box
      component="table"
      aria-label={t("admin.kyc.lenderFlags")}
      sx={{
        width: "100%",
        borderCollapse: "collapse",
        textAlign: "left",
        "& th, & td": { p: 0 },
        "& thead th": {
          px: 1,
          py: 0.75,
          bgcolor: COLORS.whiteSmoke,
          typography: "text3Highlighted",
        },
        "& thead th:not(:first-of-type)": {
          width: { xs: 62, sm: 80 },
          textAlign: "center",
        },
        "& tbody th[scope=rowgroup]": {
          px: 1,
          pt: 0.5,
          pb: 0.25,
          typography: "text4Highlighted",
          color: COLORS.blackRock07,
        },
        "& tbody th[scope=row]": { px: 1, typography: "text3" },
        "& tbody td": { textAlign: "center" },
        "& tbody + tbody": { borderTop: `1px solid ${COLORS.whiteLilac}` },
      }}
    >
      <thead>
        <tr>
          <th scope="col">{t("admin.kyc.lenderFlags")}</th>
          {choices.map(({ rule, label }) => (
            <th key={rule} id={`kyc-column-${rule}`} scope="col">
              {t(label)}
            </th>
          ))}
        </tr>
      </thead>
      {FLAG_GROUPS.map((group) => {
        if (group.title === "admin.registry.restrictions") return null
        return (
          <tbody key={group.title}>
            <tr>
              <th scope="rowgroup" colSpan={3}>
                {t(group.title)}
                {group.title === "admin.registry.jurisdiction" && (
                  <Typography component="span" variant="text4" sx={{ ml: 1 }}>
                    {t("admin.kyc.onePerColumn")}
                  </Typography>
                )}
                {group.title === "admin.registry.provenance" && (
                  <Typography component="span" variant="text4" sx={{ ml: 1 }}>
                    {t("admin.kyc.attestationSource")}
                  </Typography>
                )}
              </th>
            </tr>
            {group.flags.map((flag) => (
              <tr key={flag}>
                <th scope="row" id={`kyc-flag-${flag}`}>
                  {t(POLICY_FLAGS[flag])}
                </th>
                {choices.map(({ rule }) => (
                  <td key={rule}>
                    {(flag !== "verified" || rule === "required") && (
                      <Checkbox
                        checked={rules[flag] === rule}
                        disabled={disabled}
                        onChange={(_, checked) =>
                          changeRule(flag, rule, checked)
                        }
                        inputProps={{
                          "aria-labelledby": `kyc-column-${rule} kyc-flag-${flag}`,
                        }}
                        size="small"
                        sx={{
                          width: "100%",
                          height: { xs: 36, sm: 30 },
                          borderRadius: 1,
                          "& .MuiSvgIcon-root": {
                            width: 22,
                            height: 22,
                            fontSize: 22,
                          },
                          "&.Mui-checked": {
                            color:
                              rule === "required"
                                ? COLORS.ultramarineBlue
                                : COLORS.dullRed,
                            bgcolor:
                              rule === "required" ? COLORS.zircon : COLORS.remy,
                          },
                          "&.Mui-focusVisible": {
                            outline: `2px solid ${COLORS.ultramarineBlue}`,
                            outlineOffset: -2,
                          },
                        }}
                      />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        )
      })}
    </Box>
  )
}
