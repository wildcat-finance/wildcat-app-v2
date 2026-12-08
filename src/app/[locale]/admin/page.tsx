"use client"

import { useState } from "react"

import { Box } from "@mui/material"

import AuthWrapper from "@/components/AuthWrapper"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import {
  getKycFactoryAddress,
  getKycRegistryAddress,
} from "@/lib/kyc/deployments"

import { AdminSectionSwitcher } from "./components/AdminSectionSwitcher"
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
  const { chainId } = useSelectedNetwork()
  const kycFactory = getKycFactoryAddress(chainId)
  const kycRegistry = getKycRegistryAddress(chainId)
  const [section, setActiveSection] = useState("invitations")
  const activeSection =
    ((section === "kyc" || section === "allowances") && !kycFactory) ||
    (section === "registry" && !kycRegistry)
      ? "invitations"
      : section

  return (
    <AuthWrapper requiresAdmin title="Admin Panel">
      <Box sx={AdminPageContainer}>
        <AdminSectionSwitcher
          activeSection={activeSection}
          setActiveSection={setActiveSection}
          showKyc={!!kycFactory}
          showRegistry={!!kycRegistry}
        />
        {activeSection === "invitations" && <BorrowerInvitesTable />}
        {activeSection === "borrowers" && <BorrowersTable />}
        {activeSection === "kyc" && kycFactory && (
          <KycAdminSection
            key={chainId}
            chainId={chainId}
            factory={kycFactory}
          />
        )}
        {activeSection === "allowances" && kycFactory && (
          <BorrowerAllowancesSection
            key={chainId}
            chainId={chainId}
            factory={kycFactory}
          />
        )}
        {activeSection === "registry" && kycRegistry && (
          <LenderRegistrySection
            key={chainId}
            chainId={chainId}
            registry={kycRegistry}
          />
        )}
      </Box>
    </AuthWrapper>
  )
}

export default AdminPage
