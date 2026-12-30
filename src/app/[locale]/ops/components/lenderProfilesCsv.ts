/* eslint-disable no-bitwise */
import { KycMasks } from "@wildcatfi/wildcat-sdk"
import type { TFunction } from "i18next"

import type { LenderFlag } from "@/lib/kyc/lenderRegistry"
import { dayjs } from "@/utils/dayjs"

import type { LenderProfile } from "./LenderProfilesSection"
import { shortLabels } from "./RegistryRecords"

const formatCsvUtcDateTime = (iso: string | undefined) =>
  iso ? dayjs.utc(iso).format("YYYY-MM-DD HH:mm:ss") : ""

const flagNames = (flags?: readonly LenderFlag[]) =>
  flags?.map((flag) => shortLabels[flag]).join(", ") ?? ""

const formulaPrefix = /^[=+\-@\t\r]/

const quotedCsvCell = (value: unknown) => {
  let text = value === undefined || value === null ? "" : String(value)
  if (formulaPrefix.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

const buildLenderKycCsv = (headers: string[], rows: unknown[][]): string =>
  `${[headers, ...rows]
    .map((row) => row.map(quotedCsvCell).join(","))
    .join("\r\n")}\r\n`

export function buildProfilesCsv(
  rows: LenderProfile[],
  t: TFunction,
  hasRegistry: boolean,
) {
  const yesNo = (value: boolean | undefined) => {
    if (!hasRegistry || value === undefined) return ""
    return value ? "Yes" : "No"
  }
  const headers = [
    ...[
      "wallet",
      "firstSigned",
      "lastSigned",
      "termsVersion",
      "name",
      "email",
      "company",
      "lenderType",
    ].map((key) => t(`ops.lenderKyc.columns.${key}`)),
    "Registered",
    "Verified",
    "Investor flags",
    "Jurisdiction",
    "Restrictions",
    "Sanctioned",
    "Data sources",
    "Flags with expiry",
    "Other core flags",
  ]
  const values = rows.map(({ address, verification, record }) => {
    const missing = verification?.detailsUnreadable
      ? t("ops.lenderKyc.values.unreadable")
      : ""
    const { bank, tags } = record ?? {}
    return [
      address,
      formatCsvUtcDateTime(verification?.firstSignedAt),
      formatCsvUtcDateTime(verification?.lastSignedAt),
      verification?.termsLabel,
      verification?.details?.fullName || missing,
      verification?.details?.email || missing,
      verification?.details?.companyName || missing,
      verification?.types.join(", ") || missing,
      yesNo(!!record),
      yesNo(record ? bank?.verified : false),
      flagNames(tags?.tiers),
      flagNames(tags?.countries),
      tags?.restrictionLabels.join(", "),
      yesNo(record ? tags?.sanctioned : false),
      flagNames(tags?.sources),
      flagNames(
        tags?.labels.filter((flag) => bank && bank.expiring & KycMasks[flag]),
      ),
      tags?.other ? `0x${tags.other.toString(16)}` : "",
    ]
  })
  return buildLenderKycCsv(headers, values)
}

export const downloadCsv = (fileName: string, csv: string) => {
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
