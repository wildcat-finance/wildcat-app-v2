import { NextRequest, NextResponse } from "next/server"

import {
  isLenderKycStorageConfigured,
  issueLenderKycNonce,
  lenderKycRepository,
} from "@/lib/lenderKyc/server"
import { LenderKycIssuedNonce } from "@/lib/lenderKyc/types"

import { LenderKycNonceInputDTO } from "../dto"
import {
  lenderKycErrorResponse,
  lenderKycStorageUnavailable,
  parseLenderKycBody,
  withNoStore,
} from "../respond"

export const POST = withNoStore(async (request: NextRequest) => {
  if (!isLenderKycStorageConfigured()) return lenderKycStorageUnavailable()
  const parsed = await parseLenderKycBody(request, LenderKycNonceInputDTO)
  if ("response" in parsed) return parsed.response
  try {
    const issued = await issueLenderKycNonce(
      lenderKycRepository,
      parsed.data.address,
      parsed.data.chainId,
    )
    const response: LenderKycIssuedNonce = {
      nonce: issued.nonce,
      secret: issued.secret,
      issuedAt: issued.issuedAt.toISOString(),
      expiresAt: issued.expiresAt.toISOString(),
      terms: issued.terms,
    }
    return NextResponse.json(response)
  } catch (error) {
    return lenderKycErrorResponse(error)
  }
})

export const dynamic = "force-dynamic"
