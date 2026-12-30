import { Box, Typography } from "@mui/material"
import { HooksKind } from "@wildcatfi/wildcat-sdk"

import { PolicyAddress } from "@/components/RoleProviders/PolicyAddress"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"

const terms = {
  [HooksKind.OpenTerm]: "Open term",
  [HooksKind.FixedTerm]: "Fixed term",
  [HooksKind.PeriodicTerm]: "Periodic term",
  [HooksKind.Unknown]: "Unknown term",
}

export function PolicyDetails({
  address,
  kind,
}: {
  address: string
  kind?: HooksKind
}) {
  const network = useSelectedNetwork()
  return (
    <Box className="policyMeta">
      <span className="badge">{kind ? terms[kind] : "V1 controller"}</span>
      <Typography variant="text3">{network.name}</Typography>
      <PolicyAddress address={address} label={kind ? "policy" : "controller"} />
    </Box>
  )
}
