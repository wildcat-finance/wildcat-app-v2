import { useEffect, useState } from "react"

import {
  Box,
  Button,
  Dialog,
  IconButton,
  Typography,
  SvgIcon,
  Link as MuiLink,
} from "@mui/material"
import Link from "next/link"
import { useTranslation } from "react-i18next"
import { Connector, CreateConnectorFn, useConnect } from "wagmi"

import CoinBase from "@/assets/icons/coinbase_icon.svg"
import Cross from "@/assets/icons/cross_icon.svg"
import Keplr from "@/assets/icons/keplr_icon.svg"
import MetaMask from "@/assets/icons/meta_icon.svg"
import Phantom from "@/assets/icons/phantom_icon.svg"
import Rabby from "@/assets/icons/rabby_icon.svg"
import Rainbow from "@/assets/icons/rainbow_icon.svg"
import Safe from "@/assets/icons/safe.svg"
import WalletConnect from "@/assets/icons/walletConnect_icon.svg"
import { Trans } from "@/components/Translation"
import { COLORS } from "@/theme/colors"

import {
  Buttons,
  ButtonsContainer,
  CloseButtonIcon,
  DialogContainer,
  Terms,
  TitleContainer,
} from "./style"
import { ConnectWalletDialogProps } from "./type"

const SAFE_CONNECTOR_NAME = "Safe"

const walletIcons = {
  // Rainbow: <Rainbow />,
  // Keplr: <Keplr />,
  // "Rabby Wallet": <Rabby />,
  // Phantom: <Phantom />,
  MetaMask: <MetaMask />,
  WalletConnect: <WalletConnect />,
  // "Coinbase Wallet": <CoinBase />,
  [SAFE_CONNECTOR_NAME]: <Safe />,
}

export const MobileConnectWallet = ({
  open,
  handleClose,
  onDismiss,
}: ConnectWalletDialogProps) => {
  const [activeConnectors, setActiveConnectors] = useState<Connector[]>([])
  const { connectors, connect } = useConnect()
  const { t } = useTranslation()

  useEffect(() => {
    async function setConnectors() {
      const filteredConnectors = connectors
        .filter(
          (connector) =>
            !(
              connector.name === SAFE_CONNECTOR_NAME ||
              connector.name === "Injected"
            ),
        )
        .reverse()

      const safeConnector = connectors.find(
        (connector) => connector.name === SAFE_CONNECTOR_NAME,
      )
      const safeIsAuthorised = await safeConnector?.isAuthorized()

      if (safeConnector && safeIsAuthorised) {
        setActiveConnectors([...filteredConnectors, safeConnector])
      } else {
        setActiveConnectors(filteredConnectors)
      }
    }

    setConnectors()
  }, [connectors])

  const handleClickConnect = (connector: CreateConnectorFn | Connector) => {
    connect({ connector })
    handleClose()
  }

  return (
    <Dialog open={open} onClose={onDismiss ?? handleClose} sx={DialogContainer}>
      <Box sx={TitleContainer}>
        <Box width="20px" height="20px" />
        <Typography variant="text1" textAlign="center">
          {t("header.modal.title")}
        </Typography>
        <IconButton disableRipple onClick={onDismiss ?? handleClose}>
          <SvgIcon sx={CloseButtonIcon}>
            <Cross />
          </SvgIcon>
        </IconButton>
      </Box>
      <Box sx={ButtonsContainer}>
        {activeConnectors.map((connector) => (
          <Button
            key={connector.id}
            variant="contained"
            color="secondary"
            fullWidth
            onClick={() => handleClickConnect(connector)}
            sx={Buttons}
          >
            <SvgIcon fontSize="medium">
              {walletIcons[connector.name as keyof typeof walletIcons]}
            </SvgIcon>
            <Typography variant="text2">{connector.name}</Typography>
          </Button>
        ))}
      </Box>
      <Typography variant="text3" sx={Terms}>
        <Trans
          i18nKey="header.modal.mobileNote"
          components={{
            1: (
              <MuiLink
                component={Link}
                href="https://docs.wildcat.finance/legal/protocol-ui-privacy-policy"
                variant="inherit"
                underline="always"
                color="inherit"
              />
            ),
          }}
        />
      </Typography>
    </Dialog>
  )
}
