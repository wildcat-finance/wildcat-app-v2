"use client"

import { useEffect, useRef } from "react"

import {
  usePathname,
  useRouter,
  useSelectedLayoutSegments,
} from "next/navigation"

import { useTrackInAppHistory } from "@/hooks/useHistoryBack"
import { useNetworkGate } from "@/hooks/useNetworkGate"
import { useIsSelectedNetworkRehydrated } from "@/hooks/useSelectedNetwork"
import { GenericProviderProps } from "@/providers/interface"
import { ROUTES } from "@/routes"

export const RedirectsProvider = ({ children }: GenericProviderProps) => {
  const router = useRouter()
  const pathname = usePathname()
  const {
    redirectPath,
    isRedirectLoading,
    selectedChainId,
    walletChainId,
    isSafeConnected,
  } = useNetworkGate({ pathname })
  const isNetworkRehydrated = useIsSelectedNetworkRehydrated()
  const segments = useSelectedLayoutSegments()
  useTrackInAppHistory()

  const previousPathname = useRef(pathname)
  const previousNetworkRef = useRef<
    { selectedChainId?: number; walletChainId?: number } | undefined
  >(undefined)

  const [role, secondSegment] = segments

  useEffect(() => {
    const { history } = window
    if (
      pathname === ROUTES.borrower.editProfile &&
      history.state?.openedFromProfile === undefined
    ) {
      // Keep the editor's origin on its history entry across reloads and Back.
      const openedFromProfile =
        previousPathname.current === ROUTES.borrower.profile ||
        previousPathname.current === ROUTES.lender.profile
      history.replaceState({ ...history.state, openedFromProfile }, "")
    }
    previousPathname.current = pathname
  }, [pathname])

  useEffect(() => {
    if (redirectPath && !isRedirectLoading) {
      router.push(redirectPath)
    }
  }, [router, redirectPath, isRedirectLoading])

  useEffect(() => {
    if (!isNetworkRehydrated) return
    const prev = previousNetworkRef.current

    const networkChanged =
      !isSafeConnected &&
      prev !== undefined &&
      ((prev.selectedChainId &&
        selectedChainId &&
        prev.selectedChainId !== selectedChainId) ||
        (prev.walletChainId &&
          walletChainId &&
          prev.walletChainId !== walletChainId))

    const isBorrowerPolicyRoute =
      role === "borrower" &&
      (secondSegment === "policy" ||
        secondSegment === "edit-policy" ||
        secondSegment === "create-policy")

    if (networkChanged && isBorrowerPolicyRoute) {
      router.replace(ROUTES.borrower.root)
    }

    previousNetworkRef.current = { selectedChainId, walletChainId }
  }, [
    role,
    secondSegment,
    router,
    selectedChainId,
    walletChainId,
    isSafeConnected,
    isNetworkRehydrated,
  ])

  return children
}
