import "./globals.css"

import { ReactNode, Suspense } from "react"

import { Box } from "@mui/material"
import { dir } from "i18next"
import type { Metadata } from "next"
import { Inter } from "next/font/google"
import { headers } from "next/headers"
import { Toaster } from "react-hot-toast"
import { cookieToInitialState } from "wagmi"

import {
  BackgroundContainer,
  ContentArea,
  ContentContainer,
  PageContainer,
  RootScaffold,
} from "@/app/[locale]/layout-style"
import { LenderKycDialogHost } from "@/app/[locale]/lender/components/LenderKyc/LenderKycDialogHost"
import initTranslations from "@/app/i18n"
import { DefaultedMarketsPrefetch } from "@/components/DefaultedMarketsPrefetch"
import Header from "@/components/Header"
import { HelpModal } from "@/components/HelpModal"
import { SafeMessageCoordinator } from "@/components/SafeMessageCoordinator"
import { SanctionsGate } from "@/components/SanctionsGate"
import { Sidebar } from "@/components/Sidebar"
import StoreProvider from "@/components/StoreProvider"
import ThemeRegistry from "@/components/ThemeRegistry/ThemeRegistry"
import { ToUReacceptanceModal } from "@/components/ToUReacceptanceModal"
import TranslationsProvider from "@/components/TranslationsProvider"
import { config } from "@/lib/config"
import { getSanctionsDevOverride } from "@/lib/sanctionsDev"
import { LenderVerificationProvider } from "@/providers/LenderVerificationProvider"
import { RedirectsProvider } from "@/providers/RedirectsProvider"
import { SafeOwnerLoginProvider } from "@/providers/SafeOwnerLoginProvider"
import { SafeProvider } from "@/providers/SafeProvider"
import { SubgraphProvider } from "@/providers/SubgraphProvider"
import { WagmiQueryProviders } from "@/providers/WagmiQueryProviders"

import i18nConfig from "../../../i18nConfig"

const i18nNamespaces = ["en"]

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
})

export const metadata: Metadata = {
  title: "Wildcat - Private Credit, On Your Terms",
}

export function generateStaticParams() {
  return i18nConfig.locales.map((locale) => ({ locale }))
}

export default async function RootLayout({
  children,
  params: { locale },
}: {
  children: ReactNode
  params: { locale: string }
}) {
  const initialState = cookieToInitialState(config, headers().get("cookie"))
  const { resources } = await initTranslations(locale, i18nNamespaces)

  return (
    <html lang={locale} dir={dir(locale)}>
      <head>
        <link rel="dns-prefetch" href="//t.me" />
        <link rel="dns-prefetch" href="//docs.wildcat.finance" />
        <link rel="dns-prefetch" href="//docs.google.com" />
        <link rel="preconnect" href="https://t.me" crossOrigin="anonymous" />
      </head>
      <body className={inter.className} style={{ height: "100dvh" }}>
        <WagmiQueryProviders initialState={initialState}>
          <SafeProvider>
            <StoreProvider>
              <TranslationsProvider
                namespaces={i18nNamespaces}
                locale={locale}
                resources={resources}
              >
                <ThemeRegistry>
                  <Box sx={BackgroundContainer} />
                  <SanctionsGate devOverride={getSanctionsDevOverride()}>
                    <DefaultedMarketsPrefetch />
                    <RedirectsProvider>
                      <SubgraphProvider>
                        <SafeOwnerLoginProvider>
                          <Toaster position="bottom-center" />
                          <LenderVerificationProvider>
                            <Box sx={RootScaffold}>
                              <Header />
                              <Box sx={PageContainer}>
                                <Box sx={ContentContainer}>
                                  <Suspense>
                                    <Sidebar />
                                  </Suspense>
                                  <Box sx={ContentArea}>{children}</Box>
                                </Box>
                              </Box>
                            </Box>
                            <LenderKycDialogHost />
                          </LenderVerificationProvider>
                          <HelpModal />
                          <SafeMessageCoordinator />
                          <ToUReacceptanceModal />
                        </SafeOwnerLoginProvider>
                      </SubgraphProvider>
                    </RedirectsProvider>
                  </SanctionsGate>
                </ThemeRegistry>
              </TranslationsProvider>
            </StoreProvider>
          </SafeProvider>
        </WagmiQueryProviders>
      </body>
    </html>
  )
}
