"use client"

import { useState } from "react"

import { Box } from "@mui/material"
import { SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"

import AuthWrapper from "@/components/AuthWrapper"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"

import {
  AdminSectionSwitcher,
  type AdminSection,
} from "./components/AdminSectionSwitcher"
import { BorrowerAllowancesSection } from "./components/BorrowerAllowancesSection"
import { BorrowerInvitesTable } from "./components/BorrowerInvitesTable"
import { BorrowersTable } from "./components/BorrowersTable"
import { KycAdminSection } from "./components/KycAdminSection"
import { LenderRegistrySection } from "./components/LenderRegistrySection"

const AdminPageContainer = {
  height: "calc(100vh - 43px - 43px - 52px)",
  overflow: "scroll",
  padding: "52px 20px 0 44px",
  display: "flex",
  flexDirection: "column",
}
const AdminPage = () => {
  const { t } = useTranslation()

  const { chainId } = useSelectedNetwork()
  const showRegistry = chainId === SupportedChainId.Sepolia
  const [section, setActiveSection] = useState<AdminSection>("invitations")
  const activeSection =
    section === "registry" && !showRegistry ? "invitations" : section

  return (
    <AuthWrapper requiresAdmin title={t("admin.title")}>
      <Box sx={AdminPageContainer}>
        <AdminSectionSwitcher
          showRegistry={showRegistry}
          activeSection={activeSection}
          setActiveSection={setActiveSection}
        />
        {activeSection === "invitations" && <BorrowerInvitesTable />}
        {activeSection === "borrowers" && <BorrowersTable />}
        {activeSection === "kyc" && <KycAdminSection />}
        {activeSection === "allowances" && <BorrowerAllowancesSection />}
        {activeSection === "registry" && <LenderRegistrySection />}
      </Box>
    </AuthWrapper>
  )
}

export default AdminPage
