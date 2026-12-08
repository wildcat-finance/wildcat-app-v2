import React from "react"

import { Box, Button, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import { useAppDispatch, useAppSelector } from "@/store/hooks"
import { setMarketSection } from "@/store/slices/borrowerDashboardSlice/borrowerDashboardSlice"
import { COLORS } from "@/theme/colors"

const SwitcherButton = ({
  label,
  section,
  activeSection,
  onSetSection,
}: {
  label: string
  section: string
  activeSection: string
  onSetSection: (section: string) => void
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

export const AdminSectionSwitcher = ({
  activeSection,
  setActiveSection,
  showKyc,
  showRegistry,
}: {
  activeSection: string
  setActiveSection: (section: string) => void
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
        label="Pending Invitations"
        section="invitations"
        activeSection={activeSection}
        onSetSection={setActiveSection}
      />

      <SwitcherButton
        label="Registered Borrowers"
        section="borrowers"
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
