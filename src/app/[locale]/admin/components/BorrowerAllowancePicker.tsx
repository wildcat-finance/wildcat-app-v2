import { useEffect, useMemo, useRef, useState } from "react"

import {
  Button,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Pagination,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import { useQuery } from "@tanstack/react-query"
import {
  getDeploymentAddress,
  type SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import {
  type Address,
  getAddress,
  isAddress,
  type PublicClient,
  zeroAddress,
} from "viem"

import { useBorrowerNames } from "@/app/[locale]/borrower/hooks/useBorrowerNames"
import { InputLabel } from "@/components/InputLabel"
import { QueryKeys } from "@/config/query-keys"
import { readRegisteredBorrowers } from "@/lib/kyc/borrowerAllowance"
import { trimAddress } from "@/utils/formatters"

const PAGE_SIZE = 10

export function BorrowerAllowancePicker({
  chainId,
  publicClient,
  selected,
  disabled,
  onSelect,
}: {
  chainId: SupportedChainId
  publicClient?: PublicClient
  selected?: Address
  disabled: boolean
  onSelect: (borrower?: Address) => void
}) {
  const { t } = useTranslation()
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const searchInput = useRef<HTMLInputElement>(null)
  const selectedHeading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (selected) selectedHeading.current?.focus()
  }, [selected])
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
  const profiles = useMemo(
    () =>
      new Map(
        names.data?.map((profile) => {
          const alias = profile.alias?.trim()
          const name = profile.name?.trim()
          return [
            profile.address.toLowerCase(),
            {
              label: alias || name,
              secondaryName:
                alias && name && alias.toLowerCase() !== name.toLowerCase()
                  ? name
                  : undefined,
            },
          ]
        }),
      ),
    [names.data],
  )
  const roster = useMemo(
    () =>
      (registered.data ?? [])
        .map((address) => {
          const profile = profiles.get(address.toLowerCase())
          return {
            address,
            ...profile,
            searchText: [profile?.label, profile?.secondaryName, address]
              .join(" ")
              .toLowerCase(),
          }
        })
        .sort((a, b) => {
          if (!!a.label !== !!b.label) return a.label ? -1 : 1
          return (
            (a.label ?? "").localeCompare(b.label ?? "") ||
            a.address.localeCompare(b.address)
          )
        }),
    [registered.data, profiles],
  )
  const words = search.toLowerCase().trim().split(/\s+/)
  const matches = roster.filter((entry) =>
    words.every((word) => entry.searchText.includes(word)),
  )
  const pages = Math.ceil(matches.length / PAGE_SIZE)
  const displayedPage = Math.min(page, Math.max(1, pages))
  const start = (displayedPage - 1) * PAGE_SIZE
  const query = search.trim()
  const invalidAddress =
    /^0x\S{40}$/i.test(query) && (!isAddress(query) || query === zeroAddress)
  const selectedProfile = selected && profiles.get(selected.toLowerCase())
  const retryQuery = registered.isError ? registered : names

  return (
    <Stack spacing={1.5}>
      <InputLabel label={t("admin.allowances.search")}>
        <TextField
          id="kyc-borrower"
          type="search"
          inputRef={searchInput}
          placeholder={t("admin.allowances.searchPlaceholder")}
          inputProps={{
            spellCheck: false,
            autoCapitalize: "none",
            "aria-label": t("admin.allowances.search"),
          }}
          value={search}
          disabled={disabled}
          error={invalidAddress}
          helperText={invalidAddress && t("common.kyc.invalidAddress")}
          onChange={(event) => {
            const text = event.target.value
            const address = text.trim()
            setSearch(text)
            setPage(1)
            onSelect(
              isAddress(address) && address !== zeroAddress
                ? getAddress(address)
                : undefined,
            )
          }}
          sx={{ height: "auto" }}
        />
      </InputLabel>
      {selected ? (
        <Stack spacing={0.5}>
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            gap={1}
          >
            <Typography
              component="h2"
              variant="title3"
              ref={selectedHeading}
              tabIndex={-1}
              sx={{ overflowWrap: "anywhere" }}
            >
              {selectedProfile?.label || t("admin.allowances.address")}
            </Typography>
            <Button
              variant="text"
              disabled={disabled}
              onClick={() => {
                if (isAddress(query)) setSearch("")
                onSelect(undefined)
                searchInput.current?.focus()
              }}
            >
              {t("admin.allowances.back")}
            </Button>
          </Stack>
          {selectedProfile?.secondaryName && (
            <Typography variant="text3" sx={{ overflowWrap: "anywhere" }}>
              {selectedProfile.secondaryName}
            </Typography>
          )}
          <Typography variant="text3" sx={{ overflowWrap: "anywhere" }}>
            {selected}
          </Typography>
        </Stack>
      ) : (
        <>
          {retryQuery.isError && (
            <Typography role="alert" variant="text3">
              {t(
                registered.isError
                  ? "admin.allowances.directoryError"
                  : "admin.allowances.namesError",
              )}{" "}
              <Button
                variant="text"
                disabled={retryQuery.isFetching}
                onClick={() => retryQuery.refetch()}
              >
                {t("common.buttons.retry")}
              </Button>
            </Typography>
          )}
          {registered.isPending && (
            <Typography role="status" variant="text3">
              {t("admin.allowances.loading")}
            </Typography>
          )}
          {registered.isSuccess && names.isLoading && (
            <Typography role="status" variant="text3">
              {t("admin.allowances.loadingNames")}
            </Typography>
          )}
          {registered.isSuccess &&
            !matches.length &&
            (roster.length === 0 || names.isSuccess) &&
            !invalidAddress && (
              <Typography role="status" variant="text3">
                {t(
                  roster.length
                    ? "admin.allowances.noMatches"
                    : "admin.allowances.noBorrowers",
                )}
              </Typography>
            )}
          {matches.length > 0 && (
            <List
              disablePadding
              aria-label={t("admin.allowances.registeredList")}
            >
              {matches
                .slice(start, start + PAGE_SIZE)
                .map(({ address, label, secondaryName }) => (
                  <ListItem key={address} disablePadding divider>
                    <ListItemButton
                      component="button"
                      type="button"
                      onClick={() => onSelect(address)}
                    >
                      <ListItemText
                        primary={label || address}
                        secondary={
                          label &&
                          [secondaryName, trimAddress(address)]
                            .filter(Boolean)
                            .join(" · ")
                        }
                        primaryTypographyProps={{
                          variant: "text3Highlighted",
                          sx: { overflowWrap: "anywhere" },
                        }}
                        secondaryTypographyProps={{ variant: "text3" }}
                      />
                    </ListItemButton>
                  </ListItem>
                ))}
            </List>
          )}
          {pages > 1 && (
            <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1}>
              <Pagination
                count={pages}
                page={displayedPage}
                onChange={(_, next) => setPage(next)}
                size="small"
                siblingCount={0}
              />
              <Typography variant="text3">
                {t("admin.allowances.range", {
                  from: start + 1,
                  to: Math.min(start + PAGE_SIZE, matches.length),
                  total: matches.length,
                })}
              </Typography>
            </Stack>
          )}
        </>
      )}
    </Stack>
  )
}
