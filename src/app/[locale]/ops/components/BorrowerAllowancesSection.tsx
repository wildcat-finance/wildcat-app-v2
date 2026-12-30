import { useState } from "react"

import { Typography } from "@mui/material"
import { useQuery } from "@tanstack/react-query"
import {
  getDeploymentAddress,
  type SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import { getAddress, type Address, type PublicClient } from "viem"
import { usePublicClient } from "wagmi"

import { useBorrowerNames } from "@/app/[locale]/borrower/hooks/useBorrowerNames"
import { AuthorityStatus } from "@/components/RoleProviders/AuthorityStatus"
import { QueryKeys } from "@/config/query-keys"
import { useHooksTransaction } from "@/hooks/useHooksTransaction"
import { readRegisteredBorrowers } from "@/lib/kyc/borrowerAllowance"

import { AllowanceDialog } from "./AllowanceDialog"
import { Directory, QueryError } from "./Directory"
import { readAllowances } from "../directoryReads"

export function BorrowerAllowancesSection({
  chainId,
  factory,
}: {
  chainId: SupportedChainId
  factory: Address
}) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<Address>()
  const publicClient = usePublicClient({ chainId }) as PublicClient | undefined
  const tx = useHooksTransaction({
    chainId,
    admin: { kind: "kycFactory", contract: factory },
  })
  const controller = getAddress(
    getDeploymentAddress(chainId, "WildcatArchController"),
  )
  const registered = useQuery({
    queryKey: QueryKeys.Kyc.GET_KYC_REGISTERED_BORROWERS(chainId, controller),
    enabled: !!publicClient,
    queryFn: () =>
      readRegisteredBorrowers(publicClient as PublicClient, controller),
    staleTime: 60_000,
    refetchInterval: 60_000,
  })
  const names = useBorrowerNames()
  const profiles = new Map(
    names.data?.map((profile) => [profile.address.toLowerCase(), profile]),
  )
  const addresses = registered.data ?? []
  const slots = useQuery({
    queryKey: [
      ...QueryKeys.Kyc.GET_KYC_BORROWER_ALLOWANCE(chainId, factory),
      "directory",
      addresses,
    ],
    enabled: !!publicClient && !!addresses.length,
    queryFn: () =>
      readAllowances(publicClient as PublicClient, factory, addresses),
    staleTime: 30_000,
    refetchInterval: 30_000,
  })
  const rows = addresses.map((address, i) => {
    const profile = profiles.get(address.toLowerCase())
    return {
      address,
      label: profile?.alias?.trim() || profile?.name?.trim(),
      name: profile?.name,
      searchText: profile?.name,
      slots: slots.isError ? undefined : slots.data?.[i],
    }
  })
  const openWallet = (address: Address) => {
    if (tx.send.isPending) return
    tx.send.reset()
    setSelected(address)
  }
  const missing = slots.isLoading ? "…" : "Unavailable"
  return (
    <>
      <Directory
        title={t("admin.allowances.title")}
        description={t("admin.allowances.description")}
        entity="Borrower"
        placeholder="Search name, alias or wallet"
        rows={rows}
        empty={
          registered.isError
            ? "Use a wallet address to look up an allowance."
            : t("admin.allowances.noBorrowers")
        }
        loading={registered.isPending}
        status={
          <>
            {!selected && <AuthorityStatus tx={tx} />}
            {registered.isError && (
              <QueryError
                message={t("admin.allowances.directoryError")}
                retry={registered.refetch}
              />
            )}
            {names.isError && (
              <QueryError
                message={t("admin.allowances.namesError")}
                retry={names.refetch}
              />
            )}
            {(slots.isError || slots.data?.includes(null)) && (
              <QueryError
                message="Some allowances could not be read. Open a wallet to check its current allowance."
                retry={slots.refetch}
              />
            )}
            {slots.isLoading && (
              <Typography role="status" variant="text3">
                Reading allowances…
              </Typography>
            )}
          </>
        }
        action={{
          label: tx.canWrite ? "Edit allowance" : "View allowance",
          open: (r) => openWallet(r.address),
          lookup: openWallet,
          disabled: tx.send.isPending,
        }}
        filters={[
          { id: "all", label: "All", matches: () => true },
          {
            id: "available",
            label: "Available",
            matches: (r) => !!r.slots?.available,
          },
          {
            id: "full",
            label: "At capacity",
            matches: (r) =>
              !!r.slots &&
              r.slots.allowance > 0 &&
              r.slots.used >= r.slots.allowance,
          },
          {
            id: "none",
            label: "No allowance",
            matches: (r) => r.slots?.allowance === 0,
          },
        ]}
        columns={[
          {
            label: "Granted",
            width: "15%",
            sort: (r) => r.slots?.allowance,
            renderCell: (r) => r.slots?.allowance ?? missing,
          },
          {
            label: "Used",
            sort: (r) => r.slots?.used,
            renderCell: ({ slots: s }) =>
              s ? (
                <div className="usage">
                  {s.used}
                  {s.allowance > 0 && (
                    <span className="track" aria-hidden>
                      <span
                        className={s.used > s.allowance ? "over" : undefined}
                        style={{
                          width: `${Math.min(
                            100,
                            (s.used / s.allowance) * 100,
                          )}%`,
                        }}
                      />
                    </span>
                  )}
                  {s.used > s.allowance && (
                    <span className="tag warn">Over limit</span>
                  )}
                </div>
              ) : (
                missing
              ),
          },
          {
            label: "Available",
            width: "18%",
            sort: (r) => r.slots?.available,
            renderCell: ({ slots: s }) =>
              s ? (
                <span className={s.available ? "tag good" : "muted"}>
                  {s.available}
                </span>
              ) : (
                missing
              ),
          },
        ]}
        renderDetails={(r) => (
          <dl>
            <div>
              <dt>Borrower</dt>
              <dd>{r.name || r.label || "Name unavailable"}</dd>
            </div>
            <div>
              <dt>Market slots</dt>
              <dd>
                {r.slots
                  ? `${r.slots.used} of ${r.slots.allowance} in use across all policies`
                  : missing}
              </dd>
            </div>
          </dl>
        )}
      />
      {selected && (
        <AllowanceDialog
          key={selected}
          chainId={chainId}
          factory={factory}
          borrower={selected}
          name={profiles.get(selected.toLowerCase())?.name}
          tx={tx}
          onClose={() => setSelected(undefined)}
        />
      )}
    </>
  )
}
