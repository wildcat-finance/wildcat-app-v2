"use client"

import AuthWrapper from "@/components/AuthWrapper"
import { useAuthToken } from "@/hooks/useApiAuth"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"

import { BorrowerDirectory } from "./components/BorrowerDirectory"

export default function AdminPage() {
  const { chainId } = useSelectedNetwork()
  const token = useAuthToken()
  return (
    <AuthWrapper requiresAdmin title="Admin Panel">
      <BorrowerDirectory key={`${chainId}:${token?.address}`} />
    </AuthWrapper>
  )
}
