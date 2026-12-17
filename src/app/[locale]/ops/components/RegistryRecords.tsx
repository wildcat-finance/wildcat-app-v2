/* eslint-disable no-bitwise */
import { skipToken, useQuery } from "@tanstack/react-query"
import { KycMasks, type SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import type { Address, PublicClient } from "viem"
import { usePublicClient } from "wagmi"

import { NETWORKS_BY_ID } from "@/config/network"
import { QueryKeys } from "@/config/query-keys"
import {
  EDITABLE_LENDER_MASK,
  FLAG_GROUPS,
  LENDER_FLAGS,
  readRegisteredKycLenders,
  type LenderFlag,
} from "@/lib/kyc/lenderRegistry"

import { readCoreFlags } from "../directoryReads"

export const shortLabels: Record<LenderFlag, string> = {
  verified: "Verified",
  retail: "Retail",
  accredited: "Accredited",
  institutional: "Institutional",
  countryUS: "US",
  countryNonUS: "Non-US",
  sourceSoma: "Soma",
  sourceWildcat: "Wildcat",
  blacklisted: "Blacklisted",
  locked: "Locked",
  paused: "Paused",
  unknownRestriction: "Unknown restriction",
}

const restrictions = KycMasks.allRestrictions | KycMasks.sanctioned

function flagLabels(flags: bigint) {
  const groups = FLAG_GROUPS.map(({ title, flags: group }) => ({
    title,
    flags: group.filter((flag) => !!(flags & KycMasks[flag])),
  }))
  const labels = groups.flatMap((group) => group.flags)
  const other = flags & ~(EDITABLE_LENDER_MASK | KycMasks.sanctioned)
  const restrictionLabels = labels
    .filter((flag) => !!(KycMasks[flag] & restrictions))
    .map((flag) => shortLabels[flag])
  if (other & restrictions) restrictionLabels.push("Other restriction")
  const sanctioned = !!(flags & KycMasks.sanctioned)
  const tiers = labels.filter(
    (f) => f === "retail" || f === "accredited" || f === "institutional",
  )
  const countries = labels.filter(
    (f) => f === "countryUS" || f === "countryNonUS",
  )
  return {
    groups,
    labels,
    alerts: sanctioned
      ? [...restrictionLabels, "Sanctioned"]
      : restrictionLabels,
    other,
    identity: [...tiers, ...countries],
    tiers,
    countries,
    restrictionLabels,
    sanctioned,
    sources: labels.filter(
      (flag) => flag === "sourceSoma" || flag === "sourceWildcat",
    ),
  }
}

function verificationLabel(verified: boolean | undefined) {
  if (verified === undefined) return "Verification unavailable"
  return verified ? "Verified" : "Verification expired"
}

export function useRegistryRecords(
  chainId: SupportedChainId,
  registry?: Address,
) {
  const publicClient = usePublicClient({ chainId }) as PublicClient | undefined
  const { t } = useTranslation()
  const directory = useQuery({
    queryKey: QueryKeys.Kyc.GET_KYC_REGISTERED_LENDERS(chainId, registry),
    queryFn:
      publicClient && registry
        ? () => readRegisteredKycLenders(publicClient, registry)
        : skipToken,
    staleTime: 30_000,
    refetchInterval: 30_000,
  })
  const addresses = directory.isSuccess ? directory.data : []
  const banks = useQuery({
    queryKey: [
      ...QueryKeys.Kyc.GET_KYC_LENDER_BANK(chainId, registry),
      "directory",
      addresses,
    ],
    queryFn:
      publicClient && registry && addresses.length
        ? () => readCoreFlags(publicClient, registry, addresses)
        : skipToken,
    staleTime: 30_000,
    refetchInterval: 30_000,
  })

  const records = addresses.map((address, i) => {
    const bank = banks.isError ? undefined : banks.data?.[i]
    const tags = bank ? flagLabels(bank.flags) : undefined
    return {
      address,
      bank,
      tags,
      searchText: [
        ...(tags?.labels ?? []).map((f) =>
          f === "verified"
            ? verificationLabel(bank?.verified)
            : t(LENDER_FLAGS[f]),
        ),
        ...(tags?.alerts ?? []),
      ].join(" "),
    }
  })
  const loading =
    !!registry &&
    (directory.isPending || (!!addresses.length && banks.isPending))
  const failed =
    banks.isError || banks.data?.some((bank) => bank?.verified === undefined)
  return { directory, banks, records, loading, failed }
}

export type RegistryRecord = ReturnType<
  typeof useRegistryRecords
>["records"][number]

export function RegistryFlags({
  record: { tags, bank },
  missing,
}: {
  record: RegistryRecord
  missing: string
}) {
  if (!tags || !bank) return missing
  return (
    <div className="tags">
      {!!(bank.flags & KycMasks.verified) && (
        <span className={bank.verified ? "tag good" : "tag warn"}>
          {verificationLabel(bank.verified)}
        </span>
      )}
      {tags.identity.map((f) => (
        <span key={f} className="tag">
          {shortLabels[f]}
        </span>
      ))}
      {tags.other !== 0n && (
        <span className="tag">0x{tags.other.toString(16)}</span>
      )}
      {!!(bank.verified
        ? bank.expiring
        : bank.expiring & ~KycMasks.verified) && (
        <span className="tag warn">Expiry</span>
      )}
      {!bank.flags && <span className="muted">No flags</span>}
      {!!bank.flags &&
        !(bank.flags & KycMasks.verified) &&
        !tags.identity.length &&
        !tags.other &&
        "—"}
    </div>
  )
}

export function RegistryRestrictions({
  record: { tags },
}: {
  record: RegistryRecord
}) {
  if (!tags) return "—"
  if (!tags.alerts.length) return <span className="muted">None</span>
  return (
    <div className="tags">
      {tags.alerts.map((f) => (
        <span key={f} className="tag bad">
          {f}
        </span>
      ))}
    </div>
  )
}

export function RegistryDetails({
  record: { tags, bank },
  chainId,
  missing,
}: {
  record: RegistryRecord
  chainId: SupportedChainId
  missing: string
}) {
  const { t } = useTranslation()
  return (
    <dl className="registryDetails">
      {bank && tags ? (
        <>
          {tags.groups.map(({ title, flags }) => {
            const isRestrictions = title === "admin.registry.restrictions"
            if (!flags.length && !isRestrictions) return null
            return (
              <div key={title}>
                <dt>
                  {title === "admin.registry.verification"
                    ? "Verification & type"
                    : t(title)}
                </dt>
                {flags.map((flag) => (
                  <dd key={flag}>
                    {flag === "verified"
                      ? verificationLabel(bank.verified)
                      : shortLabels[flag]}
                    {!!(bank.expiring & KycMasks[flag]) &&
                      (flag !== "verified" || bank.verified) && (
                        <span className="tag warn">Expiry</span>
                      )}
                  </dd>
                ))}
                {isRestrictions && (
                  <dd>
                    {bank.flags & KycMasks.sanctioned ? (
                      <span className="tag bad">
                        Sanctioned
                        {!NETWORKS_BY_ID[chainId].isTestnet && " · read only"}
                      </span>
                    ) : (
                      <span className="muted">Sanctions flag clear</span>
                    )}
                  </dd>
                )}
              </div>
            )
          })}
          {!!tags.other && (
            <div>
              <dt>Other core flags</dt>
              <dd>0x{tags.other.toString(16)}</dd>
            </div>
          )}
        </>
      ) : (
        <div>
          <dt>Registry flags</dt>
          <dd>{missing}</dd>
        </div>
      )}
    </dl>
  )
}
