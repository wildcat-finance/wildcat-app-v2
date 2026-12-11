import { useState } from "react"

import {
  Box,
  Button,
  List,
  ListItem,
  ListItemButton,
  Pagination,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import { useQuery } from "@tanstack/react-query"
import type { SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import {
  type Address,
  getAddress,
  isAddress,
  type PublicClient,
  zeroAddress,
} from "viem"
import { usePublicClient } from "wagmi"

import { InputLabel } from "@/components/InputLabel"
import { AuthorityStatus } from "@/components/RoleProviders/AuthorityStatus"
import { QueryKeys } from "@/config/query-keys"
import { useHooksTransaction } from "@/hooks/useHooksTransaction"
import { readRegisteredKycLenders } from "@/lib/kyc/lenderRegistry"

import { EditLenderFlagsDialog } from "./EditLenderFlagsDialog"

const PAGE_SIZE = 10

export function LenderRegistrySection({
  chainId,
  registry,
}: {
  chainId: SupportedChainId
  registry: Address
}) {
  const { t } = useTranslation()
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Address>()
  const publicClient = usePublicClient({ chainId })
  const tx = useHooksTransaction({
    chainId,
    admin: { kind: "kycRegistry", contract: registry },
  })
  const directory = useQuery({
    queryKey: QueryKeys.Kyc.GET_KYC_REGISTERED_LENDERS(chainId, registry),
    enabled: !!publicClient,
    queryFn: () =>
      readRegisteredKycLenders(publicClient as PublicClient, registry),
    staleTime: 30_000,
    refetchInterval: 30_000,
  })
  const term = search.trim()
  const wallet =
    isAddress(term) && term !== zeroAddress ? getAddress(term) : undefined
  const invalid =
    !wallet &&
    (term.length >= 42 || (term.length > 0 && !/^(0x?)?[a-f\d]*$/i.test(term)))
  const matches = (directory.data ?? []).filter((lender) =>
    lender.toLowerCase().includes(term.toLowerCase()),
  )
  const pages = Math.ceil(matches.length / PAGE_SIZE)
  const displayedPage = Math.min(page, Math.max(1, pages))
  const start = (displayedPage - 1) * PAGE_SIZE
  function openWallet(address: Address) {
    tx.send.reset()
    setSelected(address)
  }

  return (
    <Stack spacing={2} sx={{ maxWidth: 620, py: 3 }}>
      <Typography component="h1" variant="title2">
        {t("admin.registry.title")}
      </Typography>
      <Typography variant="text3">{t("admin.registry.description")}</Typography>
      <Box
        component="form"
        onSubmit={(event) => {
          event.preventDefault()
          if (wallet) openWallet(wallet)
        }}
      >
        <InputLabel label={t("admin.registry.search")}>
          <TextField
            id="registry-wallet"
            type="search"
            value={search}
            inputProps={{
              spellCheck: false,
              autoCapitalize: "none",
              "aria-label": t("admin.registry.search"),
            }}
            placeholder={t("admin.registry.placeholder")}
            error={invalid}
            helperText={invalid && t("common.kyc.invalidAddress")}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            sx={{ height: "auto" }}
          />
        </InputLabel>
        {wallet && !matches.length && (
          <Button type="submit" variant="outlined" sx={{ mt: 1 }}>
            {t("admin.registry.open")}
          </Button>
        )}
      </Box>
      {!selected && <AuthorityStatus tx={tx} />}
      {directory.isError && (
        <Typography variant="text3" role="alert">
          {t("admin.registry.listError")}{" "}
          <Button
            variant="text"
            disabled={directory.isFetching}
            onClick={() => directory.refetch()}
          >
            {t("common.buttons.retry")}
          </Button>
        </Typography>
      )}
      {directory.isPending && (
        <Typography variant="text3" role="status">
          {t("admin.registry.loading")}
        </Typography>
      )}
      {directory.isSuccess && !matches.length && !wallet && !invalid && (
        <Typography variant="text3" role="status">
          {t(
            directory.data.length
              ? "admin.registry.noMatches"
              : "admin.registry.empty",
          )}
        </Typography>
      )}
      {matches.length > 0 && (
        <List disablePadding aria-label={t("admin.registry.registered")}>
          {matches.slice(start, start + PAGE_SIZE).map((address) => (
            <ListItem key={address} disablePadding divider>
              <ListItemButton
                component="button"
                type="button"
                onClick={() => openWallet(address)}
                sx={{
                  gap: 2,
                  justifyContent: "space-between",
                  textAlign: "left",
                }}
              >
                <Typography
                  variant="text3Highlighted"
                  sx={{ overflowWrap: "anywhere" }}
                >
                  {address}
                </Typography>
                <Typography variant="text3" sx={{ flexShrink: 0 }}>
                  {t("admin.registry.flags")}
                </Typography>
              </ListItemButton>
            </ListItem>
          ))}
        </List>
      )}
      {pages > 1 && (
        <Pagination
          page={displayedPage}
          count={pages}
          onChange={(_, value) => setPage(value)}
          size="small"
        />
      )}
      {selected && (
        <EditLenderFlagsDialog
          key={selected}
          chainId={chainId}
          account={selected}
          registry={registry}
          tx={tx}
          onClose={() => setSelected(undefined)}
        />
      )}
    </Stack>
  )
}
