import {
  Box,
  Button,
  Dialog,
  Divider,
  SvgIcon,
  Typography,
} from "@mui/material"
import Image from "next/image"
import Link from "next/link"
import { useTranslation } from "react-i18next"
import { useAccount, useDisconnect } from "wagmi"

import Avatar from "@/assets/icons/avatar_icon.svg"
import Cross from "@/assets/icons/cross_icon.svg"
import Profile from "@/assets/icons/profile_icon.svg"
import {
  AddressContainer,
  ContentContainer,
  DialogContainer,
  ProfileContainer,
  WrongNetworkButton,
  WrongNetworkContainer,
} from "@/components/Header/HeaderButton/ProfileDialog/style"
import { ProfileDialogProps } from "@/components/Header/HeaderButton/ProfileDialog/type"
import { LinkGroup } from "@/components/LinkComponent"
import { WrongNetworkSwitchButtons } from "@/components/WrongNetworkAlert"
import { useBlockExplorer } from "@/hooks/useBlockExplorer"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useGetIsRegisteredBorrower } from "@/hooks/useIsRegisteredBorrower"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { ROUTES } from "@/routes"
import { COLORS } from "@/theme/colors"
import { trimAddress } from "@/utils/formatters"

export const ProfileDialog = ({
  open,
  handleClose,
  name,
  alias,
  avatar,
}: ProfileDialogProps) => {
  const { t } = useTranslation()

  const { address, isConnected, connector } = useAccount()
  const { disconnect } = useDisconnect()
  const { isWrongNetwork, walletNetworkName, isSafeConnected } =
    useCurrentNetwork()
  const selectedNetwork = useSelectedNetwork()
  const { getAddressUrl } = useBlockExplorer()

  const handleClickDisconnect = () => {
    disconnect()
    handleClose()
  }

  const { data: isRegisteredBorrower } = useGetIsRegisteredBorrower()

  return (
    <Dialog open={open} onClose={handleClose} sx={DialogContainer}>
      <Box sx={ContentContainer} className="test">
        {isConnected && isWrongNetwork && (
          <Box sx={WrongNetworkContainer}>
            <Typography variant="text3" color={COLORS.dullRed}>
              {walletNetworkName
                ? `Wallet on ${walletNetworkName}`
                : t("header.button.wrongNetwork")}
            </Typography>
            {isSafeConnected ? (
              <Typography
                variant="text4"
                color={COLORS.santasGrey}
                textAlign="center"
              >
                Open Wildcat from a Safe on {selectedNetwork.name} to switch
                networks.
              </Typography>
            ) : (
              <WrongNetworkSwitchButtons
                allowAppSwitch
                onSwitched={handleClose}
                direction="column"
                fullWidth
                gap="6px"
                primaryVariant="outlined"
                secondaryVariant="text"
                primaryLabel={`${t("header.button.switchNetwork")} ${
                  selectedNetwork.name
                }`}
                primarySx={WrongNetworkButton}
                secondarySx={{
                  color: COLORS.blackRock,
                  fontSize: "12px",
                  padding: "4px 8px",
                }}
              />
            )}
          </Box>
        )}

        <Box sx={ProfileContainer} marginTop={isWrongNetwork ? "24px" : "40px"}>
          {avatar ? (
            <Image src={avatar} alt="avatar" width={44} height={44} />
          ) : (
            <SvgIcon sx={{ fontSize: "44px" }}>
              <Avatar />
            </SvgIcon>
          )}

          <Box
            display="flex"
            flexDirection="column"
            alignItems="center"
            rowGap="2px"
            marginTop="18px"
          >
            {address && (
              <Box sx={AddressContainer}>
                <Typography variant="text1">{trimAddress(address)}</Typography>

                <LinkGroup
                  groupSX={{ columnGap: "8px" }}
                  copyValue={address?.toString()}
                  linkValue={getAddressUrl(address as string)}
                />
              </Box>
            )}

            {(alias || name) && (
              <Typography variant="text3" sx={{ color: COLORS.santasGrey }}>
                {alias || name}
              </Typography>
            )}
            {connector?.name && (
              <Typography
                variant="text3"
                sx={{ color: COLORS.santasGrey, marginTop: "4px" }}
              >
                {t("header.button.connectedWith")} {connector.name}
              </Typography>
            )}
          </Box>
        </Box>

        <Divider
          sx={{
            height: "1px",
            width: "100%",
            marginTop: isWrongNetwork ? "28px" : "56px",
            marginBottom: "20px",
          }}
        />

        <Box sx={{ width: "100%", display: "flex", flexDirection: "column" }}>
          {isRegisteredBorrower && (
            <Link href={ROUTES.borrower.profile} onClick={handleClose}>
              <Button
                variant="text"
                fullWidth
                sx={{
                  padding: "10px 12px 10px 8px !important",
                  gap: "8px",
                  alignItems: "center",
                }}
              >
                <SvgIcon
                  sx={{
                    "& path": {
                      fill: `${COLORS.greySuit}`,
                    },
                  }}
                >
                  <Profile />
                </SvgIcon>

                <Typography
                  variant="text2"
                  sx={{ width: "100%", fontWeight: 600, textAlign: "left" }}
                >
                  View Profile
                </Typography>
              </Button>
            </Link>
          )}

          <Button
            variant="text"
            fullWidth
            sx={{
              padding: "10px 12px 10px 8px !important",
              gap: "8px",
              alignItems: "center",
            }}
            onClick={handleClickDisconnect}
          >
            <SvgIcon
              sx={{
                "& path": {
                  fill: `${COLORS.greySuit}`,
                },
              }}
            >
              <Cross />
            </SvgIcon>

            <Typography
              variant="text2"
              sx={{ width: "100%", fontWeight: 600, textAlign: "left" }}
            >
              {t("header.button.disconnect")}
            </Typography>
          </Button>
        </Box>
      </Box>
    </Dialog>
  )
}
