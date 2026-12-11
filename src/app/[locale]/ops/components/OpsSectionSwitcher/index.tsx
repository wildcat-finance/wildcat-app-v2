import React from "react"

import { Box, Button } from "@mui/material"
import { useTranslation } from "react-i18next"

import { COLORS } from "@/theme/colors"

export type OpsSection = "verifications" | "kyc" | "allowances" | "registry"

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
  showRegistry,
}: {
  activeSection: OpsSection
  setActiveSection: (section: OpsSection) => void
  showKyc: boolean
  showRegistry: boolean
}) => {
  const { t } = useTranslation()

  return (
    <Box
      sx={{
        width: "fit-content",
        display: "flex",
        flexWrap: "wrap",
        gap: "12px",
      }}
    >
      <SwitcherButton
        label={t("ops.lenderKyc.title")}
        section="verifications"
        activeSection={activeSection}
        onSetSection={setActiveSection}
      />

      {showKyc && (
        <SwitcherButton
          label={t("admin.kyc.adminTitle")}
          section="kyc"
          activeSection={activeSection}
          onSetSection={setActiveSection}
        />
      )}

      {showKyc && (
        <SwitcherButton
          label={t("admin.allowances.title")}
          section="allowances"
          activeSection={activeSection}
          onSetSection={setActiveSection}
        />
      )}

      {showRegistry && (
        <SwitcherButton
          label={t("admin.registry.title")}
          section="registry"
          activeSection={activeSection}
          onSetSection={setActiveSection}
        />
      )}
    </Box>
  )
}
