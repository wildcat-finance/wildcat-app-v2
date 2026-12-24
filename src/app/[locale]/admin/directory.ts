import type { BorrowerWithName } from "@/app/[locale]/borrower/hooks/useBorrowerNames"
import type { BorrowerInvitationForAdminView } from "@/app/api/invite/interface"
import type { BorrowerProfileForAdminView } from "@/app/api/profiles/interface"
import { dayjs } from "@/utils/dayjs"

export const stages = {
  all: "All",
  awaiting: "Awaiting signature",
  ready: "To register",
  registered: "Registered",
}

export const sorts = {
  recent: "Latest activity",
  oldest: "Oldest activity",
  nameAsc: "Name A–Z",
  nameDesc: "Name Z–A",
  invitedDesc: "Newest invitations",
  invitedAsc: "Oldest invitations",
  signedDesc: "Latest signatures",
  signedAsc: "Oldest signatures",
}

export type Scope = keyof typeof stages
export type Sort = keyof typeof sorts
export type Borrower = BorrowerProfileForAdminView & {
  stage: Exclude<Scope, "all">
  inviter?: string
  invitedName?: string
}

export const shortWallet = (address: string) =>
  `${address.slice(0, 6)}…${address.slice(-4)}`

export const dateLabel = (date?: Date, full = false) =>
  date
    ? dayjs.utc(date).format(full ? "MMM D, YYYY · HH:mm [UTC]" : "MMM D, YYYY")
    : "—"

export const displayName = ({ name, alias }: Borrower) => {
  if (!name || /^borrower\s*\d+$/i.test(name.trim()))
    return alias || name || "Unnamed borrower"
  return name
}

const parseDate = (value?: Date) =>
  value && Number.isFinite(+new Date(value)) ? new Date(value) : undefined

export function buildDirectory(
  chainId: number,
  invitations: BorrowerInvitationForAdminView[],
  profiles: BorrowerProfileForAdminView[],
  names: BorrowerWithName[] = [],
): Borrower[] {
  const identities = new Map(names.map((n) => [n.address.toLowerCase(), n]))
  const rows = new Map<string, Borrower>()
  // The two requests can straddle a registration. The registered record wins.
  const records = [...invitations, ...profiles]
  records.forEach((item) => {
    if (item.chainId === chainId) {
      const address = item.address.toLowerCase()
      const identity = identities.get(address)
      const timeSigned = parseDate(item.timeSigned)
      let stage: Borrower["stage"] = "awaiting"
      if (timeSigned) stage = item.registeredOnChain ? "registered" : "ready"
      // A borrower may change their name on signing. Keep the invitation searchable.
      const name = stage === "ready" ? identity?.name || item.name : item.name
      rows.set(address, {
        ...item,
        address,
        stage,
        name,
        invitedName: item.name !== name ? item.name : undefined,
        alias: item.alias || identity?.alias,
        timeInvited: parseDate(item.timeInvited),
        timeSigned,
      })
    }
  })
  return Array.from(rows.values())
}

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" })

export function matchingBorrowers(rows: Borrower[], query: string) {
  const term = query.trim().toLowerCase().replace("...", "…")
  return rows.filter(
    ({ name, invitedName, alias, address }) =>
      !term ||
      [name, invitedName, alias, address, shortWallet(address)].some(
        (value) => value?.toLowerCase().includes(term),
      ),
  )
}

export function sortedBorrowers(rows: Borrower[], scope: Scope, sort: Sort) {
  const date = (row: Borrower) => {
    if (sort.startsWith("invited")) return row.timeInvited
    if (sort.startsWith("signed")) return row.timeSigned
    return row.timeSigned ?? row.timeInvited
  }
  const direction = sort === "recent" || sort.endsWith("Desc") ? -1 : 1
  return rows
    .filter((r) => scope === "all" || r.stage === scope)
    .sort((a, b) => {
      const byName =
        collator.compare(displayName(a), displayName(b)) ||
        a.address.localeCompare(b.address)
      if (sort.startsWith("name")) return direction * byName
      const x = date(a)
      const y = date(b)
      if (!x || !y) return Number(!!y) - Number(!!x) || byName
      return direction * (+x - +y) || byName
    })
}
