import { Box, Button, Typography } from "@mui/material"

import Check from "@/assets/icons/check_icon.svg"
import Clock from "@/assets/icons/clock_icon.svg"
import Stack from "@/assets/icons/stack_icon.svg"
import { LinkGroup } from "@/components/LinkComponent"
import { useBlockExplorer } from "@/hooks/useBlockExplorer"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { COLORS } from "@/theme/colors"
import { dayjs } from "@/utils/dayjs"

import { Borrower, dateLabel, shortWallet, stages } from "../directory"
import { entityLabel, jurisdictionLabel } from "../legal"
import { detailStyle, directoryIconProps } from "../style"

const statusIcons = { registered: Check, awaiting: Clock, ready: Stack }

export const Status = ({ stage }: Pick<Borrower, "stage">) => {
  const Icon = statusIcons[stage]
  return (
    <span className={`badge ${stage}`}>
      <Icon {...directoryIconProps} />
      {stages[stage]}
    </span>
  )
}

export const Wallet = ({ address }: { address: string }) => {
  const { getAddressUrl } = useBlockExplorer()
  return (
    <Box display="flex" gap="10px" alignItems="center" minWidth={0}>
      <Typography
        variant="text3"
        component="code"
        sx={{
          overflowWrap: "anywhere",
          fontFamily: "monospace",
          userSelect: "all",
        }}
      >
        {address}
      </Typography>
      <LinkGroup linkValue={getAddressUrl(address)} copyValue={address} />
    </Box>
  )
}

function Step({
  title,
  time,
  note,
  status = "registered",
}: {
  title: string
  time: string
  note?: string
  status?: Borrower["stage"] | "pending"
}) {
  const Icon = status === "pending" ? null : statusIcons[status]
  return (
    <li>
      <span className={`node ${status}`}>
        {Icon && <Icon {...directoryIconProps} />}
      </span>
      <div className="event">
        <div className="spread">
          <Typography variant="text2Highlighted">{title}</Typography>
          <span>{time}</span>
        </div>
        {note && <span>{note}</span>}
      </div>
    </li>
  )
}

function Timeline({ borrower }: { borrower: Borrower }) {
  const { name, isTestnet } = useSelectedNetwork()
  const { inviter, timeInvited, timeSigned, registeredOnChain } = borrower
  let registrationNote = "After the borrower signs."
  if (timeSigned)
    registrationNote = isTestnet
      ? "Testnet wallet transaction required."
      : "The Foundation registers this wallet outside the app."
  return (
    <section>
      <Typography variant="text1" component="h3">
        Onboarding
      </Typography>
      <ol>
        {timeInvited && (
          <Step
            title="Invited"
            time={dateLabel(timeInvited, true)}
            note={inviter ? `By ${shortWallet(inviter)}` : undefined}
          />
        )}
        {timeSigned ? (
          <Step
            title="Last signed"
            time={dateLabel(timeSigned, true)}
            note="Borrower terms"
          />
        ) : (
          <Step
            title="Awaiting signature"
            status="awaiting"
            time={timeInvited ? `Invited ${dayjs(timeInvited).fromNow()}` : ""}
          />
        )}
        {registeredOnChain ? (
          <Step title="Registered onchain" time={name} />
        ) : (
          <Step
            title="Registration pending"
            time={name}
            status={timeSigned ? "ready" : "pending"}
            note={registrationNote}
          />
        )}
      </ol>
    </section>
  )
}

function Profile({ borrower }: { borrower: Borrower }) {
  const {
    invitedName,
    alias,
    founded,
    email,
    entityKind,
    jurisdiction,
    physicalAddress,
    description,
    headquarters,
  } = borrower
  const fields = [
    ["Entity form", entityLabel(jurisdiction, entityKind)],
    ["Founded", founded],
    ["Alias", alias],
    ["Invited as", invitedName],
    ["Jurisdiction", jurisdictionLabel(jurisdiction)],
    ["Physical address", physicalAddress],
    ["Headquarters", headquarters],
    ["Description", description],
  ].filter(([, value]) => value)
  return (
    <section>
      <div className="spread">
        <Typography variant="text1" component="h3">
          {borrower.stage === "registered"
            ? "Profile details"
            : "Invitation details"}
        </Typography>
        {email && <span>{email}</span>}
      </div>
      {fields.length ? (
        <dl className={alias && founded && entityKind ? "withAlias" : ""}>
          {fields.map(([key, value]) => (
            <div
              key={key}
              className={key === "Description" ? "wide" : undefined}
            >
              <dt>{key}</dt>
              <Typography component="dd" variant="text2">
                {value}
              </Typography>
            </div>
          ))}
        </dl>
      ) : (
        <span>No additional details available.</span>
      )}
    </section>
  )
}

export type Action = "edit" | "cancel" | "register"

export function BorrowerDetails({
  borrower,
  onAction,
}: {
  borrower: Borrower
  onAction: (action: Action) => void
}) {
  const { name, isTestnet } = useSelectedNetwork()
  return (
    <Box sx={detailStyle}>
      <div className="spread tools">
        <Wallet address={borrower.address} />
        <Box display="flex" alignItems="center" gap="10px" flexWrap="wrap">
          {borrower.stage === "registered" ? (
            <Button variant="contained" onClick={() => onAction("edit")}>
              Edit profile
            </Button>
          ) : (
            <>
              <Button
                sx={{ color: COLORS.dullRed }}
                onClick={() => onAction("cancel")}
              >
                Cancel invitation
              </Button>
              {borrower.stage === "ready" && (
                <Button
                  variant="contained"
                  onClick={() => onAction("register")}
                >
                  {isTestnet ? `Register on ${name}` : "Registration details"}
                </Button>
              )}
            </>
          )}
        </Box>
      </div>
      <div className="panels">
        <Timeline borrower={borrower} />
        <Profile borrower={borrower} />
      </div>
    </Box>
  )
}
