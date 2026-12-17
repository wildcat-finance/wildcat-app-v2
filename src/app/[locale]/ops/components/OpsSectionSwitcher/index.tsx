import React from "react"

import { Box, Button } from "@mui/material"
import { useTranslation } from "react-i18next"

import { COLORS } from "@/theme/colors"

import { switcherStyle } from "../../style"

export type OpsSection = "profiles" | "allowances" | "kyc"

const SwitcherButton = ({
  label,
  section,
  activeSection,
  onSetSection,
}: {
  label: string
  section: OpsSection
  activeSection: OpsSection
  onSetSection: (section: OpsSection) => void
}) => (
  <Button
    variant="text"
    aria-pressed={activeSection === section}
    onClick={() => onSetSection(section)}
    sx={{
      gap: "6px",
      padding: "6px 16px",
      fontWeight: activeSection === section ? 600 : 500,
      backgroundColor:
        activeSection === section ? COLORS.whiteSmoke : "transparent",
    }}
  >
    {label}
  </Button>
)

export const OpsSectionSwitcher = ({
  activeSection,
  setActiveSection,
  showKyc,
}: {
  activeSection: OpsSection
  setActiveSection: (section: OpsSection) => void
  showKyc: boolean
}) => {
  const { t } = useTranslation()

  return (
    <Box role="group" aria-label={t("ops.title")} sx={switcherStyle}>
      <SwitcherButton
        label="Lender profiles"
        section="profiles"
        activeSection={activeSection}
        onSetSection={setActiveSection}
      />

      {showKyc && (
        <SwitcherButton
          label={t("admin.allowances.title")}
          section="allowances"
          activeSection={activeSection}
          onSetSection={setActiveSection}
        />
      )}

      {showKyc && (
        <SwitcherButton
          label={t("admin.kyc.adminTitle")}
          section="kyc"
          activeSection={activeSection}
          onSetSection={setActiveSection}
        />
      )}
    </Box>
  )
}
