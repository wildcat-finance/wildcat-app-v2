import { useState } from "react"

import { Button, Typography } from "@mui/material"
import type { SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import { getAddress, type Address } from "viem"

import { Alert } from "@/components/Alert"
import { AuthorityStatus } from "@/components/RoleProviders/AuthorityStatus"
import { NETWORKS_BY_ID } from "@/config/network"
import { useHooksTransaction } from "@/hooks/useHooksTransaction"
import type { LenderKycWalletRow } from "@/lib/lenderKyc/types"
import { dayjs } from "@/utils/dayjs"

import { Directory, QueryError } from "./Directory"
import { EditLenderFlagsDialog } from "./EditLenderFlagsDialog"
import { buildProfilesCsv, downloadCsv } from "./lenderProfilesCsv"
import {
  useRegistryRecords,
  RegistryFlags,
  RegistryRestrictions,
  RegistryDetails,
  type RegistryRecord,
} from "./RegistryRecords"
import {
  ReportedType,
  useVerificationRows,
  VerificationDetails,
  type VerificationRow,
} from "./VerificationDetails"

export type LenderProfile = {
  address: string
  verification?: VerificationRow
  record?: RegistryRecord
}

// Membership comes from the roster, even if the wallet has no flags or the flag read failed.
function mergeProfiles(signers: VerificationRow[], records: RegistryRecord[]) {
  const wallets = new Map<string, LenderProfile>()
  signers.forEach((verification) => {
    wallets.set(verification.address.toLowerCase(), {
      address: verification.address,
      verification,
    })
  })
  records.forEach((record) => {
    const key = record.address.toLowerCase()
    wallets.set(key, {
      address: record.address,
      verification: wallets.get(key)?.verification,
      record,
    })
  })
  return Array.from(wallets.values(), (profile) => ({
    ...profile,
    searchText: [
      profile.verification?.searchText,
      profile.record?.searchText,
    ].join(" "),
  }))
}

export function LenderProfilesSection({
  chainId,
  registry,
  data,
  stale = false,
  dataUpdatedAt,
}: {
  chainId: SupportedChainId
  registry?: Address
  data: LenderKycWalletRow[]
  stale?: boolean
  dataUpdatedAt?: number
}) {
  const { t } = useTranslation()
  const network = NETWORKS_BY_ID[chainId]
  const [selected, setSelected] = useState<Address>()
  const tx = useHooksTransaction({
    chainId,
    admin: registry ? { kind: "kycRegistry", contract: registry } : undefined,
  })
  const { directory, banks, records, loading, failed } = useRegistryRecords(
    chainId,
    registry,
  )
  const signers = useVerificationRows(
    data.filter((row) => row.chainId === chainId),
  )
  const rows = mergeProfiles(signers, records)
  const missing = loading ? "…" : "Unavailable"
  const incomplete = loading || directory.isError || failed

  function openWallet(address: Address) {
    if (tx.send.isPending) return
    tx.send.reset()
    setSelected(address)
  }

  return (
    <>
      <Directory
        title="Lender profiles"
        description={
          registry
            ? `${network.name} · Each wallet that signed the terms counts once. Search includes all wallets in the registry.`
            : `Wallets that signed the verification terms on ${network.name}. No registry is configured on this network.`
        }
        entity="Wallet"
        entityWidth="17%"
        placeholder="Search name, email, wallet or flag"
        rows={rows}
        initialSort="Last signed"
        initialDesc
        loading={loading}
        empty="No signatures or registry records on this network."
        action={
          registry
            ? {
                label: tx.canWrite ? "Edit flags" : t("admin.registry.flags"),
                open: (r) => openWallet(getAddress(r.address)),
                lookup: openWallet,
                disabled: tx.send.isPending,
              }
            : undefined
        }
        status={
          <>
            {stale && (
              <Alert
                color="amber"
                variant="text3"
                sx={{ maxWidth: "none" }}
                text={t("ops.lenderKyc.staleData", {
                  time: dayjs.utc(dataUpdatedAt).format("YYYY-MM-DD HH:mm:ss"),
                })}
              />
            )}
            {registry && !selected && <AuthorityStatus tx={tx} />}
            {directory.isError && (
              <QueryError
                message="Registry unavailable. Showing signed wallets only. CSV export is paused."
                retry={directory.refetch}
              />
            )}
            {failed && (
              <QueryError
                message="Some registry flags are unavailable. Filter counts may be incomplete. CSV export is paused."
                retry={banks.refetch}
              />
            )}
            {loading && (
              <Typography role="status" variant="text3">
                Reading registry…
              </Typography>
            )}
          </>
        }
        renderTools={(matches, filter) => (
          <Button
            variant="contained"
            disabled={!matches.length || stale || incomplete}
            title={`Export all ${matches.length} matching wallets, including contact details`}
            onClick={() =>
              downloadCsv(
                `lender-profiles-${network.stringID}-${filter}-${dayjs
                  .utc()
                  .format("YYYY-MM-DD")}.csv`,
                buildProfilesCsv(matches, t, !!registry),
              )
            }
          >
            {t("ops.lenderKyc.exportCsv")}
          </Button>
        )}
        filters={[
          {
            id: "opted-in",
            label: "Opted in",
            matches: (r) => !!r.verification,
            empty: "No wallets have signed the terms on this network.",
          },
          { id: "all", label: "All wallets", matches: () => true },
          {
            id: "unverified",
            label: "Unverified",
            disabled: !directory.isSuccess || loading,
            matches: (r) =>
              !!r.verification &&
              directory.isSuccess &&
              (!r.record || r.record.bank?.verified === false),
          },
          {
            id: "restricted",
            label: "Restricted",
            disabled: !directory.isSuccess || loading,
            matches: (r) => !!r.record?.tags?.alerts.length,
          },
          {
            id: "noDetails",
            label: "No details",
            matches: (r) => !!r.verification?.noDetails,
          },
        ]}
        moreFilters={
          registry && directory.isSuccess
            ? [
                {
                  id: "verified",
                  label: "Verified",
                  matches: (r) => !!r.record?.bank?.verified,
                },
                {
                  id: "sanctioned",
                  label: "Sanctioned",
                  matches: (r) => !!r.record?.tags?.sanctioned,
                },
                {
                  id: "registry",
                  label: "Registry only",
                  matches: (r) => !r.verification,
                },
                {
                  id: "expiry",
                  label: "With expiry",
                  matches: (r) => !!r.record?.bank?.expiring,
                },
                {
                  id: "empty",
                  label: "No flags",
                  matches: (r) => r.record?.bank?.flags === 0n,
                },
              ]
            : []
        }
        extraSorts={[
          { label: "First signed", sort: (r) => r.verification?.firstSignedAt },
          {
            label: "Name",
            sort: (r) => r.verification?.details?.fullName || undefined,
          },
          {
            label: "Company",
            sort: (r) => r.verification?.details?.companyName || undefined,
          },
          {
            label: "Email",
            sort: (r) => r.verification?.details?.email || undefined,
          },
          { label: "Terms", sort: (r) => r.verification?.termsLabel },
          { label: "Source", sort: (r) => r.record?.tags?.sources.join(" ") },
        ]}
        columns={[
          {
            label: "Last signed",
            width: "14%",
            sort: (r) => r.verification?.lastSignedAt,
            renderCell: ({ verification }) =>
              verification ? (
                dayjs.utc(verification.lastSignedAt).format("MMM D, YYYY")
              ) : (
                <span className="muted">No signature</span>
              ),
          },
          {
            label: "Self-reported type",
            width: "19%",
            sort: (r) => r.verification?.types[0],
            renderCell: ({ verification }) =>
              verification ? <ReportedType row={verification} /> : "—",
          },
          {
            label: "Registry flags",
            sort: (r) => r.record?.tags?.labels.join(" "),
            renderCell: ({ record }) =>
              record ? (
                <RegistryFlags record={record} missing={missing} />
              ) : (
                <span className="muted">
                  {directory.isSuccess ? "Not registered" : missing}
                </span>
              ),
          },
          {
            label: "Restrictions",
            width: "15%",
            sort: (r) => r.record?.tags?.alerts.length,
            renderCell: ({ record }) =>
              record ? <RegistryRestrictions record={record} /> : "—",
          },
        ]}
        renderDetails={({ verification, record }) => (
          <>
            {verification && <VerificationDetails row={verification} />}
            {record && (
              <RegistryDetails
                chainId={chainId}
                record={record}
                missing={missing}
              />
            )}
          </>
        )}
      />
      {selected && registry && (
        <EditLenderFlagsDialog
          key={selected}
          chainId={chainId}
          account={selected}
          registry={registry}
          tx={tx}
          onClose={() => setSelected(undefined)}
        />
      )}
    </>
  )
}
