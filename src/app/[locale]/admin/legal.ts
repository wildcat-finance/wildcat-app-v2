import forms from "@/config/elfs-by-country.json"
import jurisdictions from "@/config/jurisdictions.json"

const lookup = (id?: string) =>
  id && Object.hasOwn(jurisdictions, id)
    ? jurisdictions[id as keyof typeof jurisdictions]
    : undefined

export const countryCode = (id?: string) => lookup(id)?.countryCode

export function jurisdictionLabel(id?: string) {
  const entry = lookup(id)
  return entry
    ? [entry.subDivisionName, entry.countryName].filter(Boolean).join(", ")
    : id
}

export function entityLabel(id?: string, kind?: string) {
  const code = countryCode(id)
  if (!code || !kind) return kind
  return (
    forms[code as keyof typeof forms]?.find((form) => form.elfCode === kind)
      ?.name || kind
  )
}
