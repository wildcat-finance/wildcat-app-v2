/* eslint-disable no-await-in-loop */

import { usesLegacySubgraphSchema } from "@wildcatfi/wildcat-sdk"
import { NextRequest, NextResponse } from "next/server"
import { start } from "workflow/api"
import { ZodError } from "zod"

import { prisma } from "@/lib/db"
import {
  admitExportJob,
  ExportAdmissionError,
} from "@/lib/export/jobs/admission"
import { finishExportCancellation } from "@/lib/export/jobs/cancellation"
import { getExportClientId } from "@/lib/export/jobs/client"
import { exportWorkflow } from "@/lib/export/jobs/exportWorkflow"
import { exportObjectExists } from "@/lib/export/jobs/storage"
import {
  findUnsupportedExportMarkets,
  resolveSnapshotBlock,
} from "@/lib/export/sources/discovery"
import { ExportRpcClient } from "@/lib/export/sources/rpc"
import {
  canonicalizeExportRequest,
  hashExportRequest,
  parseExportRequest,
} from "@/lib/export/validation"

export const runtime = "nodejs"
const MAX_REQUEST_BYTES = 64 * 1_024

const clientIp = (request: NextRequest) =>
  request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
  request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
  "local"

export async function POST(request: NextRequest) {
  try {
    const clientId = getExportClientId(request)
    if (!clientId)
      return NextResponse.json(
        { error: "A valid X-Export-Client UUID is required" },
        { status: 400 },
      )
    const contentLength = Number(request.headers.get("content-length") ?? 0)
    if (contentLength > MAX_REQUEST_BYTES) {
      return NextResponse.json(
        { error: "Export request is too large" },
        { status: 413 },
      )
    }
    const body = await request.text()
    if (Buffer.byteLength(body, "utf8") > MAX_REQUEST_BYTES) {
      return NextResponse.json(
        { error: "Export request is too large" },
        { status: 413 },
      )
    }
    const parsed = parseExportRequest(JSON.parse(body))
    const rpc = new ExportRpcClient(parsed.chainId, undefined, 1)
    const snapshot = await resolveSnapshotBlock(rpc, parsed.snapshotBlock)
    const canonical = canonicalizeExportRequest(
      parsed,
      snapshot.blockNumber,
      snapshot.blockHash,
    )
    if (!usesLegacySubgraphSchema(canonical.chainId)) {
      const unsupportedMarkets = await findUnsupportedExportMarkets(
        rpc,
        canonical.markets,
        snapshot.blockNumber,
      )
      if (unsupportedMarkets.length) {
        return NextResponse.json(
          {
            error: "Statements support v2.0, v2.1 and v2.5 markets.",
            unsupportedMarkets,
          },
          { status: 400 },
        )
      }
    }
    const paramsHash = hashExportRequest(canonical)
    const snapshotTimestampUtc = new Date(snapshot.timestamp * 1_000)
    let admission = await admitExportJob(
      canonical,
      paramsHash,
      clientIp(request),
      clientId,
      snapshotTimestampUtc,
    )
    while (
      admission.completed &&
      admission.artifactKey &&
      !(await exportObjectExists(admission.artifactKey))
    ) {
      await prisma.exportJob.updateMany({
        where: { id: admission.jobId, status: "Completed" },
        data: {
          status: "Failed",
          errorClass: "ArtifactMissing",
          error: "The cached export artifact is no longer available",
          completedAt: new Date(),
        },
      })
      admission = await admitExportJob(
        canonical,
        paramsHash,
        clientIp(request),
        clientId,
        snapshotTimestampUtc,
      )
    }
    if (admission.created) {
      let run
      try {
        run = await start(exportWorkflow, [admission.jobId])
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Workflow failed to start"
        await prisma.exportJob.updateMany({
          where: { id: admission.jobId, status: { in: ["Queued", "Running"] } },
          data: {
            status: "Failed",
            errorClass: "WorkflowStartError",
            error: message.slice(0, 4_000),
            completedAt: new Date(),
          },
        })
        throw error
      }
      const startedJob = await prisma.$transaction(
        async (transaction) => {
          const job = await transaction.exportJob.update({
            where: { id: admission.jobId },
            data: { workflowRunId: run.runId },
          })
          if (job.status === "Cancelled") {
            await transaction.exportJob.updateMany({
              where: { id: admission.jobId, status: "Cancelled" },
              data: { phase: "cancelling" },
            })
          }
          return job
        },
        { maxWait: 5_000, timeout: 5_000 },
      )
      if (startedJob.status === "Cancelled") {
        try {
          await finishExportCancellation(admission.jobId, run.runId)
        } catch {
          // The reconciler retains and retries the pending cancellation.
        }
      }
    }
    const downloadUrl =
      admission.completed && admission.artifactKey
        ? `/api/export/jobs/${admission.jobId}/download`
        : undefined
    return NextResponse.json(
      {
        jobId: admission.jobId,
        status: admission.status.toLowerCase(),
        request: canonical,
        ...(downloadUrl ? { downloadUrl } : {}),
        generatedAtUtc: admission.generatedAtUtc?.toISOString(),
        snapshotTimestampUtc: snapshotTimestampUtc.toISOString(),
      },
      { status: admission.completed ? 200 : 202 },
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid request"
    if (error instanceof ZodError || error instanceof SyntaxError) {
      return NextResponse.json({ error: message }, { status: 400 })
    }
    if (error instanceof ExportAdmissionError) {
      return NextResponse.json(
        { error: message },
        {
          status: error.unavailable ? 503 : 429,
          headers: { "Retry-After": error.unavailable ? "1" : "60" },
        },
      )
    }
    // eslint-disable-next-line no-console
    console.error("[Export API] Unable to create export", error)
    return NextResponse.json(
      { error: "Unable to start the export; please try again" },
      { status: 500 },
    )
  }
}
