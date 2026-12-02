"use client"

import { useEffect, useRef } from "react"

import {
  usePathname,
  useRouter,
  useSelectedLayoutSegments,
} from "next/navigation"

import { useNetworkGate } from "@/hooks/useNetworkGate"
import { GenericProviderProps } from "@/providers/interface"
import { ROUTES } from "@/routes"

export const RedirectsProvider = ({ children }: GenericProviderProps) => {
  const router = useRouter()
  const pathname = usePathname()
  const { redirectPath, isRedirectLoading, selectedChainId, walletChainId } =
    useNetworkGate({ pathname })
  const segments = useSelectedLayoutSegments()

  const previousPathname = useRef(pathname)
  const previousNetworkRef = useRef({
    selectedChainId,
    walletChainId,
  })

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
    const prev = previousNetworkRef.current

    // Only redirect off borrower policy routes when the app's selected network
    // changes (a policy on chain A does not exist on chain B). External wallet
    // chain changes are handled in-place by the mismatch gate without losing
    // route state.
    const selectedNetworkChanged =
      prev.selectedChainId &&
      selectedChainId &&
      prev.selectedChainId !== selectedChainId

    const isBorrowerPolicyRoute =
      role === "borrower" &&
      (secondSegment === "policy" ||
        secondSegment === "edit-policy" ||
        secondSegment === "create-policy")

    if (selectedNetworkChanged && isBorrowerPolicyRoute) {
      router.replace(ROUTES.borrower.root)
    }

    previousNetworkRef.current = { selectedChainId, walletChainId }
  }, [role, secondSegment, router, selectedChainId, walletChainId])

  return children
}
