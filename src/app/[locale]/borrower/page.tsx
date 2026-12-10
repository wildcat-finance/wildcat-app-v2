"use client"

import React, { useEffect } from "react"

import { Box, Button, Typography } from "@mui/material"
import { GridRowsProp } from "@mui/x-data-grid"
import { HooksKind, type RoleProvider } from "@wildcatfi/wildcat-sdk"
import Link from "next/link"
import { useTranslation } from "react-i18next"
import { useAccount } from "wagmi"

import { LendersSection } from "@/app/[locale]/borrower/components/LendersSection"
import { useGetBorrowerMarkets } from "@/app/[locale]/borrower/hooks/getMaketsHooks/useGetBorrowerMarkets"
import { useGetBorrowerHooksDataWithSubgraph } from "@/app/[locale]/borrower/hooks/useGetBorrowerHooksData"
import { WrongNetworkAlert } from "@/components/WrongNetworkAlert"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useKycClosedPolicies } from "@/hooks/useKycClosedPolicies"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { ROUTES } from "@/routes"
import { useAppDispatch, useAppSelector } from "@/store/hooks"
import { setSectionAmount } from "@/store/slices/borrowerDashboardAmountsSlice/borrowerDashboardAmountsSlice"
import {
  BorrowerDashboardSections,
  setShowFullFunctionality,
} from "@/store/slices/borrowerDashboardSlice/borrowerDashboardSlice"
import { COLORS } from "@/theme/colors"
import { hasActivePullRoleProvider } from "@/utils/marketCapabilities"

import { MarketsSection } from "./components/MarketsSection"
import { PoliciesSection, PolicyDataT } from "./components/PoliciesSection"

export default function BorrowerPage() {
  const { t } = useTranslation()

  const dispatch = useAppDispatch()
  const isMobile = useMobileResolution()

  const section = useAppSelector((state) => state.borrowerDashboard.section)

  const { isConnected } = useAccount()

  const {
    data: unfilteredBorrowerMarkets,
    isLoading: isBorrowerMarketsLoading,
  } = useGetBorrowerMarkets(undefined)

  const { chainId, targetChainId, isWrongNetwork } = useCurrentNetwork()

  const { data: hooksData, isLoading: isPoliciesLoading } =
    useGetBorrowerHooksDataWithSubgraph()
  const isRegisteredBorrower = hooksData?.isRegisteredBorrower

  const isKycClosedPolicy = useKycClosedPolicies(
    chainId ?? targetChainId,
    hooksData?.hooksInstances ?? [],
  )

  const getAccessRequirements = (roleProviders: RoleProvider[]) => {
    if (isKycClosedPolicy(roleProviders)) return t("borrower.kyc.policies")
    return hasActivePullRoleProvider(roleProviders)
      ? "Self-Onboard"
      : "Manual Approval"
  }

  const showTables = !isWrongNetwork && isConnected && isRegisteredBorrower

  console.log(
    `Right Network: ${!isWrongNetwork} | Connected: ${isConnected} | Registered: ${isRegisteredBorrower}`,
  )

  const policies: GridRowsProp<PolicyDataT> = [
    ...(hooksData?.hooksInstances.map((policy) => ({
      id: policy.address,
      name: policy.name || "Unnamed Policy",
      type: policy.kind,
      markets: unfilteredBorrowerMarkets
        ? unfilteredBorrowerMarkets
            .filter(
              (market) => market.hooksConfig?.hooksAddress === policy.address,
            )
            .map((market) => ({ name: market.name, address: market.address }))
        : [],
      accessRequirements: getAccessRequirements(policy.roleProviders),
    })) ?? []),
    ...(hooksData?.controller
      ? [
          {
            id: hooksData.controller.address,
            name: "V1 Markets",
            type: HooksKind.OpenTerm,
            markets: unfilteredBorrowerMarkets
              ? unfilteredBorrowerMarkets.filter(
                  (market) => market.hooksConfig?.hooksAddress === undefined,
                )
              : [],
            accessRequirements: "Manual Approval",
          },
        ]
      : []),
  ]

  const policiesAmount = policies.length

  useEffect(() => {
    dispatch(setShowFullFunctionality(!!showTables))
  }, [showTables])

  useEffect(() => {
    dispatch(setSectionAmount({ name: "policies", value: policiesAmount }))
  }, [policiesAmount])

  if (isMobile)
    return (
      <Box
        sx={{
          width: "100%",
          backgroundColor: COLORS.white,
          padding: "20px",
          borderRadius: "14px",
          display: "flex",
          flexDirection: "column",
          gap: "4px",
          marginTop: "4px",
          justifyContent: "center",
        }}
      >
        <Typography variant="mobH3">
          The Borrower UI is not configured for mobile, sorry!
        </Typography>
        <Typography variant="mobText3" color={COLORS.santasGrey}>
          Hop on a desktop or laptop instead: we are aiming to sort this out in
          time.
        </Typography>
        <Link
          href={ROUTES.lender.root}
          style={{
            textDecoration: "none",
            marginTop: "14px",
            display: "flex",
            width: "fit-content",
          }}
        >
          <Button variant="contained" size="medium" color="secondary">
            Switch to the Lenders
          </Button>
        </Link>
      </Box>
    )

  return (
    <Box
      sx={{
        padding: "32px 0 0",
        flex: "1 1 0",
        minHeight: 0,
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
      }}
    >
      {section === BorrowerDashboardSections.MARKETS && <MarketsSection />}

      {section === BorrowerDashboardSections.LENDERS &&
        (isWrongNetwork ? (
          <WrongNetworkAlert />
        ) : (
          <LendersSection
            markets={unfilteredBorrowerMarkets}
            isMarketsLoading={isBorrowerMarketsLoading}
          />
        ))}

      {section === BorrowerDashboardSections.POLICIES &&
        (isWrongNetwork ? (
          <WrongNetworkAlert />
        ) : (
          <PoliciesSection
            policies={policies}
            markets={unfilteredBorrowerMarkets}
            isMarketsLoading={isBorrowerMarketsLoading}
            isPoliciesLoading={isPoliciesLoading}
          />
        ))}
    </Box>
  )
}
