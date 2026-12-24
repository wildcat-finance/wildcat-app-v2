// Local labels are optional. A blocked storage API or malformed entry must
// not prevent the borrower from seeing the actual addresses.
export function readLenderNames(): Record<string, string> {
  try {
    const value = JSON.parse(localStorage.getItem("lenders-name") || "{}")
    if (!value || typeof value !== "object" || Array.isArray(value)) return {}
    return Object.fromEntries(
      Object.entries(value).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    )
  } catch {
    return {}
  }
}
