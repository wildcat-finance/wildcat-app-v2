import { NextResponse } from "next/server"

import { lenderKycRepository } from "@/lib/lenderKyc/server"
import { isOpsDatabaseConfigured } from "@/lib/opsDb"

import {
  lenderKycErrorResponse,
  lenderKycStorageUnavailable,
  withNoStore,
} from "../../respond"

export const GET = withNoStore(async () => {
  if (!isOpsDatabaseConfigured()) return lenderKycStorageUnavailable()
  try {
    return NextResponse.json(await lenderKycRepository.getCurrentTermsContent())
  } catch (error) {
    return lenderKycErrorResponse(error)
  }
})

export const dynamic = "force-dynamic"
