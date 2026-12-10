"use client"

import { useRouter } from "next/navigation"
import { useAccount } from "wagmi"

import { EditPageContainer } from "@/app/[locale]/borrower/profile/edit/style"
import { ROUTES } from "@/routes"

import EditProfileForm from "./components/EditProfileForm"

export default function EditProfile() {
  const router = useRouter()
  const { address } = useAccount()
  const returnToProfile = () => {
    if (window.history.state?.openedFromProfile === true) router.back()
    else router.replace(ROUTES.borrower.profile)
  }

  return (
    <EditProfileForm
      sx={EditPageContainer}
      address={address as `0x${string}`}
      onCancel={returnToProfile}
      afterSubmit={returnToProfile}
    />
  )
}
