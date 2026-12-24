import { useState } from "react"

import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  ListItemButton,
  TextField,
  Typography,
} from "@mui/material"
import { useRouter } from "next/navigation"
import { getAddress } from "viem"

import { dialogStyle } from "@/app/[locale]/admin/style"
import { ROUTES } from "@/routes"
import { COLORS } from "@/theme/colors"

type Option = { id: string; name: string }

export function PolicySelect({
  policies,
  selected,
  loading,
}: {
  policies: Option[]
  selected?: string
  loading: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const term = search.trim().toLowerCase()
  const results = policies.filter(
    ({ name, id }) =>
      name.toLowerCase().includes(term) || id.toLowerCase().includes(term),
  )

  return (
    <>
      <Button
        variant="outlined"
        size="small"
        onClick={() => {
          setSearch("")
          setOpen(true)
        }}
      >
        {selected ? "Switch policy" : "Choose policy"}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        aria-labelledby="choose-policy"
        sx={dialogStyle}
        maxWidth="sm"
      >
        <DialogTitle id="choose-policy">Choose a policy</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            type="search"
            size="small"
            fullWidth
            placeholder="Search by name or address"
            inputProps={{ "aria-label": "Search policies" }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ mb: "12px" }}
          />
          {results.map(({ id, name }) => {
            const current = id.toLowerCase() === selected?.toLowerCase()
            return (
              <ListItemButton
                key={id}
                selected={current}
                onClick={() => {
                  setOpen(false)
                  if (!current)
                    router.push(
                      `${ROUTES.borrower.policy}?policy=${encodeURIComponent(
                        id,
                      )}`,
                    )
                }}
                sx={{
                  flexDirection: "column",
                  alignItems: "flex-start",
                  borderRadius: "8px",
                  gap: "3px",
                  py: "10px",
                  overflowWrap: "anywhere",
                  "& .MuiTypography-root": { maxWidth: "100%" },
                }}
              >
                <Typography variant="text2Highlighted">{name}</Typography>
                <Typography
                  component="code"
                  variant="text3"
                  sx={{ fontFamily: "monospace", color: COLORS.blackRock07 }}
                >
                  {getAddress(id)}
                </Typography>
              </ListItemButton>
            )
          })}
          {!results.length && (
            <Typography variant="text2" component="div" role="status">
              {loading ? "Loading policies…" : "No matching policies"}
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
