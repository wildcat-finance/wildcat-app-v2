import { ReactNode, useState } from "react"

import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from "@mui/material"
import { isAddress } from "ethers/lib/utils"

import { CountrySelector } from "@/app/[locale]/borrower/profile/edit/components/CountrySelector"
import { EntityKindSelector } from "@/app/[locale]/borrower/profile/edit/components/EntityKindSelector"
import { JurisdictionSelector } from "@/app/[locale]/borrower/profile/edit/components/JurisdictionSelector"
import { privateValidationSchema } from "@/app/[locale]/borrower/profile/edit/hooks/useEditPrivateForm"
import { publicValidationSchema } from "@/app/[locale]/borrower/profile/edit/hooks/useEditPublicForm"
import { useUpdateBorrowerProfile } from "@/app/[locale]/borrower/profile/edit/hooks/useUpdateBorrowerProfile"
import {
  useGetBorrowerProfile,
  useInvalidateBorrowerProfile,
} from "@/app/[locale]/borrower/profile/hooks/useGetBorrowerProfile"
import { BorrowerProfile } from "@/app/api/profiles/interface"
import subdivisions from "@/config/jurisdictions-by-country.json"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { COLORS } from "@/theme/colors"

import { Wallet } from "./BorrowerDetails"
import { Borrower } from "../directory"
import { useInviteBorrower } from "../hooks/useInviteBorrower"
import { countryCode, entityLabel, jurisdictionLabel } from "../legal"
import { dialogStyle } from "../style"

const profileSchema = publicValidationSchema.pick({
  legalName: true,
  alias: true,
  founded: true,
  description: true,
})
const labels = {
  name: "Legal name",
  alias: "Alias",
  founded: "Founded",
  description: "Description",
  email: "Contact email",
  jurisdiction: "Jurisdiction",
  entityKind: "Entity form",
  physicalAddress: "Physical address",
}
type Field = keyof typeof labels
type Details = Record<Field, string>

function details(profile?: BorrowerProfile): Details {
  return {
    name: profile?.name ?? "",
    alias: profile?.alias ?? "",
    founded: profile?.founded ?? "",
    description: profile?.description ?? "",
    email: profile?.email ?? "",
    jurisdiction: profile?.jurisdiction ?? "",
    entityKind: profile?.entityKind ?? "",
    physicalAddress: profile?.physicalAddress ?? "",
  }
}

function preview(data: Details, field: Field) {
  if (field === "jurisdiction") return jurisdictionLabel(data.jurisdiction)
  if (field === "entityKind")
    return entityLabel(data.jurisdiction, data.entityKind)
  return data[field] || "Empty"
}

const fieldsStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: "16px",
  "& .MuiTextField-root": { height: "auto", width: "100%" },
  "& .wide": { gridColumn: "1/-1" },
  "& summary": { cursor: "pointer", marginBottom: "12px" },
  "@media (max-width: 600px)": { gridTemplateColumns: "1fr" },
}

interface EditorProps {
  borrower?: Borrower
  onClose: () => void
  onSuccess: (notice: string) => void
}

function ProfileFields({
  address,
  walletField,
  profile,
  editing,
  onClose,
  onSuccess,
  busy,
}: {
  address?: `0x${string}`
  walletField: ReactNode
  profile?: BorrowerProfile
  editing: boolean
  busy: (pending: boolean) => void
} & Pick<EditorProps, "onClose" | "onSuccess">) {
  const { chainId } = useSelectedNetwork()
  const invite = useInviteBorrower(address)
  const update = useUpdateBorrowerProfile()
  const invalidate = useInvalidateBorrowerProfile(address)
  const mutation = editing ? update : invite
  const [initial] = useState(() => details(profile))
  const [draft, setDraft] = useState(initial)
  const [country, setCountry] = useState(
    countryCode(initial.jurisdiction) || "",
  )
  const [legal, setLegal] = useState(false)
  const [review, setReview] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const options = subdivisions[country as keyof typeof subdivisions] || []
  const fields = (Object.keys(labels) as Field[]).filter((field) =>
    editing
      ? draft[field] !== initial[field]
      : field !== "email" && draft[field] !== "",
  )

  const change = (values: Partial<Details>) => {
    setDraft({ ...draft, ...values })
    setErrors({})
  }
  const field = (key: Field, required = false) => (
    <TextField
      key={key}
      name={key}
      value={draft[key]}
      label={labels[key]}
      required={required}
      multiline={key === "description"}
      minRows={key === "description" ? 2 : undefined}
      className={
        key === "description" || key === "physicalAddress" ? "wide" : undefined
      }
      inputProps={{
        maxLength: (
          {
            name: 64,
            alias: 64,
            founded: 128,
            physicalAddress: 128,
            description: 1024,
          } as Partial<Record<Field, number>>
        )[key],
      }}
      onChange={(event) => change({ [key]: event.target.value })}
      error={!!errors[key]}
      helperText={errors[key]}
    />
  )

  const check = () => {
    mutation.reset()
    const publicResult = profileSchema.safeParse({
      ...draft,
      legalName: draft.name,
    })
    const privateResult = privateValidationSchema.safeParse({
      ...draft,
      country,
    })
    const issues: Record<string, string> = {}
    if (!publicResult.success)
      publicResult.error.issues.forEach(({ path, message }) => {
        issues[path[0] === "legalName" ? "name" : path[0]] = message
      })
    if (!privateResult.success)
      privateResult.error.issues.forEach(({ path, message }) => {
        issues[path[0]] = message
      })
    if (
      draft.founded !== initial.founded &&
      Number.isNaN(Number(draft.founded))
    )
      issues.founded = "Enter a numeric year."
    if (Object.keys(issues).length) {
      setErrors(issues)
      setLegal(
        !issues.name &&
          !issues.email &&
          !issues.description &&
          !issues.alias &&
          !issues.founded,
      )
      return
    }
    setReview(true)
  }
  const save = () => {
    if (!address || mutation.isPending) return
    const values = Object.fromEntries(fields.map((key) => [key, draft[key]]))
    busy(true)
    const onError = () => busy(false)
    if (editing) {
      update.mutate(
        { address, chainId, ...values },
        {
          onError,
          onSuccess: () => {
            invalidate()
            onSuccess(`Profile updated for ${draft.name}.`)
          },
        },
      )
    } else {
      invite.mutate(
        { address, chainId, ...values, name: draft.name },
        {
          onError,
          onSuccess: () => onSuccess(`Invitation created for ${draft.name}.`),
        },
      )
    }
  }

  const legalFields = (
    <>
      <CountrySelector
        value={country || null}
        error={!!errors.country}
        helperText={errors.country}
        handleSelect={(item) => {
          const next = item?.id ?? ""
          if (country === next) return
          const choices = subdivisions[next as keyof typeof subdivisions] || []
          setCountry(next)
          change({
            jurisdiction: choices.length === 1 ? choices[0].id : "",
            entityKind: "",
          })
        }}
      />
      {options.length > 1 && (
        <JurisdictionSelector
          options={options}
          value={draft.jurisdiction || null}
          handleSelect={(item) => {
            if (item?.id !== draft.jurisdiction)
              change({ jurisdiction: item?.id ?? "", entityKind: "" })
          }}
          error={!!errors.jurisdiction}
          helperText={errors.jurisdiction}
        />
      )}
      <Box className={options.length > 1 ? "wide" : undefined}>
        <EntityKindSelector
          countryCode={country}
          jurisdictionCode={draft.jurisdiction}
          disabled={!country}
          value={draft.entityKind || null}
          handleSelect={(item) =>
            change({
              entityKind: item?.elfCode ?? "",
              jurisdiction: draft.jurisdiction || item?.jurisdictionCode || "",
            })
          }
          error={!!errors.entityKind}
          helperText={errors.entityKind}
        />
      </Box>
      {field("physicalAddress", true)}
    </>
  )
  const reviewLabel = editing ? "Review changes" : "Review invitation"
  const saveLabel = editing ? "Save profile" : "Create invitation"
  const buttonLabel = review ? saveLabel : reviewLabel
  const identity = (
    <>
      {field("name", true)}
      {field("alias")}
    </>
  )
  return (
    <>
      <DialogContent sx={{ paddingTop: 0 }}>
        <Box mb="16px">
          {review && address ? <Wallet address={address} /> : walletField}
        </Box>
        {review && (
          <Box sx={{ overflowWrap: "anywhere" }}>
            <Typography component="h3" variant="text1">
              {reviewLabel}
            </Typography>
            {fields.map((key) => (
              <Box
                key={key}
                sx={{
                  display: "grid",
                  gridTemplateColumns: "30% 1fr",
                  gap: "12px",
                  borderBottom: `1px solid ${COLORS.athensGrey}`,
                  py: "10px",
                }}
              >
                <Typography variant="text3" color={COLORS.blackRock07}>
                  {labels[key]}
                </Typography>
                <Typography variant="text2">
                  {editing && (
                    <>
                      <del>{preview(initial, key)}</del> →{" "}
                    </>
                  )}
                  {preview(draft, key)}
                </Typography>
              </Box>
            ))}
          </Box>
        )}
        {!review && editing && (
          <>
            <Box
              role="group"
              aria-label="Profile section"
              display="flex"
              gap="8px"
              mb="16px"
            >
              <Button
                aria-pressed={!legal}
                color="secondary"
                variant={legal ? "text" : "contained"}
                onClick={() => setLegal(false)}
              >
                Profile
              </Button>
              <Button
                aria-pressed={legal}
                color="secondary"
                variant={legal ? "contained" : "text"}
                onClick={() => setLegal(true)}
              >
                Legal details
              </Button>
            </Box>
            <Box sx={fieldsStyle}>
              {legal ? (
                legalFields
              ) : (
                <>
                  {identity}
                  {field("founded")}
                  {field("email")}
                  {field("description")}
                </>
              )}
            </Box>
          </>
        )}
        {!review && !editing && (
          <Box sx={fieldsStyle}>
            {identity}
            <Typography className="wide" variant="text1">
              Legal details
            </Typography>
            {legalFields}
            <details
              className="wide"
              open={!!(errors.description || errors.founded) || undefined}
            >
              <Typography component="summary" variant="text2">
                Optional profile details
              </Typography>
              <Box sx={fieldsStyle}>
                {field("founded")}
                {field("description")}
              </Box>
            </details>
          </Box>
        )}
        {mutation.isError && (
          <Typography
            role="alert"
            component="p"
            variant="text2"
            color={COLORS.dullRed}
            mt="12px"
          >
            {editing
              ? "Could not save this profile. Please try again."
              : "Could not create the invitation. Check whether this wallet already has one."}
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Typography
          variant="text3"
          color={COLORS.blackRock07}
          sx={{ flex: { xs: "1 1 100%", sm: "1 1 160px" } }}
        >
          {editing
            ? "Updates the borrower profile in Wildcat’s database. Registration and past signatures stay unchanged."
            : "Creates an invitation in Wildcat. No email is sent."}
        </Typography>
        <Button
          disabled={mutation.isPending}
          onClick={() => {
            if (review) {
              mutation.reset()
              setReview(false)
            } else onClose()
          }}
        >
          {review ? "Keep editing" : "Cancel"}
        </Button>
        <Button
          variant="contained"
          disabled={
            !address || mutation.isPending || (editing && !fields.length)
          }
          onClick={review ? save : check}
        >
          {mutation.isPending ? "Saving…" : buttonLabel}
        </Button>
      </DialogActions>
    </>
  )
}

export function BorrowerEditor({ borrower, onClose, onSuccess }: EditorProps) {
  const { name } = useSelectedNetwork()
  const [wallet, setWallet] = useState(borrower?.address || "")
  const [saving, setSaving] = useState(false)
  const address =
    isAddress(wallet) && wallet.startsWith("0x")
      ? (wallet as `0x${string}`)
      : undefined
  const {
    data: profile,
    isLoading,
    isError,
    refetch,
  } = useGetBorrowerProfile(address)
  const lookupStatus = (
    <>
      {isLoading && <Typography variant="text3">Loading profile…</Typography>}
      {isError && (
        <Typography role="alert" variant="text2">
          Could not load this profile.{" "}
          <Button onClick={() => refetch()}>Retry</Button>
        </Typography>
      )}
    </>
  )
  return (
    <Dialog
      open
      fullWidth
      maxWidth="md"
      aria-labelledby="borrower-editor-title"
      onClose={saving ? undefined : onClose}
      PaperProps={{ sx: { maxWidth: "720px" } }}
      sx={{
        ...dialogStyle,
        "& .MuiTextField-root .MuiInputLabel-root.MuiFormLabel-root": {
          display: "block",
          position: "static",
          transform: "none",
          marginBottom: "6px",
          color: COLORS.blackRock07,
          fontSize: "13px",
          maxWidth: "100%",
          "&.Mui-focused": {
            transform: "translateX(16px)",
            color: `${COLORS.blackRock} !important`,
          },
        },
        "& .MuiInputBase-multiline": { padding: 0 },
        "& .MuiAutocomplete-root label::after": { content: '" *"' },
      }}
      data-hj-suppress
    >
      <DialogTitle component="div" id="borrower-editor-title">
        <Box display="flex" alignItems="center" justifyContent="space-between">
          {borrower ? "Edit profile" : "Invite borrower"}
          <Typography variant="text3" color={COLORS.blackRock07}>
            {name}
          </Typography>
        </Box>
      </DialogTitle>
      {borrower && (isLoading || isError) ? (
        <>
          <DialogContent>{lookupStatus}</DialogContent>
          <DialogActions>
            <Button onClick={onClose}>Cancel</Button>
          </DialogActions>
        </>
      ) : (
        <ProfileFields
          key={profile?.address ?? "new"}
          address={isLoading || isError ? undefined : address}
          profile={profile ?? borrower}
          editing={!!borrower}
          onClose={onClose}
          onSuccess={onSuccess}
          busy={setSaving}
          walletField={
            borrower ? (
              <Wallet address={wallet} />
            ) : (
              <>
                <TextField
                  fullWidth
                  required
                  label="Wallet address"
                  value={wallet}
                  onChange={(event) => setWallet(event.target.value.trim())}
                  disabled={saving}
                  error={!!wallet && !address}
                  helperText={
                    wallet && !address
                      ? "Enter a valid wallet address."
                      : undefined
                  }
                  sx={{ height: "auto" }}
                />
                {lookupStatus}
              </>
            )
          }
        />
      )}
    </Dialog>
  )
}
