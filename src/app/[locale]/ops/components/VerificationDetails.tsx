import { useTranslation } from "react-i18next"

import type { LenderType } from "@/config/lender-kyc"
import type { LenderKycWalletRow } from "@/lib/lenderKyc/types"
import { dayjs } from "@/utils/dayjs"
import { DATE_FORMAT_WITH_TIME } from "@/utils/formatters"
import { isLenderKycDetailsEmpty } from "@/utils/lenderKycMessage"

const formatUtcDateTime = (iso: string) =>
  dayjs.utc(iso).format(DATE_FORMAT_WITH_TIME)

const compactTypes: Record<LenderType, string> = {
  individual: "Individual",
  defiAllocatorDaoTreasury: "DeFi / DAO treasury",
  assetManagerInstitutionalFund: "Asset manager / fund",
  familyOfficePrivateWealth: "Family office / wealth",
  corporateTreasury: "Corporate treasury",
  marketMakingTradingFirm: "Market maker / trading",
}

export function useVerificationRows(data: LenderKycWalletRow[]) {
  const { t } = useTranslation()
  return data.map((row) => {
    const { fullName, companyName, email, lenderTypes = [] } = row.details ?? {}
    const types = lenderTypes.map((type) =>
      t(`lenderKyc.modal.lenderTypes.${type}`),
    )
    return {
      ...row,
      noDetails:
        !row.detailsUnreadable &&
        (!row.details || isLenderKycDetailsEmpty(row.details)),
      types,
      searchText: [
        fullName,
        companyName,
        email,
        row.termsLabel,
        ...types,
        ...lenderTypes.map((type) => compactTypes[type]),
      ].join(" "),
    }
  })
}

export type VerificationRow = ReturnType<typeof useVerificationRows>[number]

export function ReportedType({ row }: { row: VerificationRow }) {
  const { t } = useTranslation()
  if (row.detailsUnreadable)
    return (
      <span className="tag warn">{t("ops.lenderKyc.values.unreadable")}</span>
    )
  if (row.noDetails) return <span className="muted">No details</span>
  const first = row.details?.lenderTypes[0]
  return first ? (
    <div className="tags" title={row.types.join(", ")}>
      <span className="tag">{compactTypes[first]}</span>
      {row.types.length > 1 && (
        <span className="muted">+{row.types.length - 1}</span>
      )}
    </div>
  ) : (
    "—"
  )
}

export function VerificationDetails({ row }: { row: VerificationRow }) {
  const { t } = useTranslation()
  const absent = t("ops.lenderKyc.values.notProvided")
  const unreadable = t("ops.lenderKyc.values.unreadable")
  const missing = row.detailsUnreadable ? unreadable : absent
  return (
    <dl>
      <div>
        <dt>Contact</dt>
        <dd>{row.details?.fullName || missing}</dd>
        {row.details?.companyName && <dd>{row.details.companyName}</dd>}
        <dd>{row.details?.email || missing}</dd>
      </div>
      <div>
        <dt>Self-reported lender types</dt>
        {row.types.length ? (
          row.types.map((label) => <dd key={label}>{label}</dd>)
        ) : (
          <dd>{missing}</dd>
        )}
      </div>
      <div>
        <dt>{t("ops.lenderKyc.columns.firstSigned")}</dt>
        <dd>{formatUtcDateTime(row.firstSignedAt)}</dd>
      </div>
      <div>
        <dt>{t("ops.lenderKyc.columns.lastSigned")}</dt>
        <dd>{formatUtcDateTime(row.lastSignedAt)}</dd>
        <dd>Terms {row.termsLabel}</dd>
      </div>
    </dl>
  )
}
