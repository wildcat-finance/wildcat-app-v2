/** @jest-environment node */

import { readFile } from "node:fs/promises"
import path from "node:path"

import ExcelJS from "exceljs"
import JSZip from "jszip"
import { PDFDocument } from "pdf-lib"

import { buildExportBundle } from "./bundle"
import { buildMarketDataset } from "./ledger/buildMarketDataset"
import { AccountingState, pendingGrowth } from "./ledger/v25Accounting"
import { discoverMarketUniverse } from "./sources/discovery"
import { decodeRecording } from "./sources/recording"
import { contractRead } from "./sources/state"
import { borrowerStatement } from "./statements/render"
import { CanonicalExportRequest, MarketDataset } from "./types"

const lender = "0x70997970c51812dc3a010c7d01b50e0d17dc79c8"
const transferee = "0x9965507d1a55bcc2695c58ba16fb37d819b0a4dc"
const firstBorrower = "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc"
const nextBorrower = "0x90f79bf6eb2c4f870365e785982e1f101e93b906"
const payer = "0x976ea74026e726554db657fa54763abd0c3a0aa9"
const collector = "0x14dc79964da2c08b23698b3d3cc7ca32193d9955"
const feeRecipient = "0x15d34aaf54267db7d7c367839aaf71a00a2c6a65"

// Expected amounts are direct reads from the v2.5.10 release bytecode.
const cases = [
  {
    kind: "standard",
    address: "0xcafac3dd18ac6c6e92c921884f9e4176737c052c",
    partialDebt: "100068861",
    partialSupply: "90056517",
    paid: "10007207",
    partialFees: "5137",
    carry: "290517216730663307468206564",
    lenderShares: 82020252n,
    projectedDebt: "82473940",
    finalDebt: "82473940",
    finalFees: "16903",
    finalAssets: "165159838",
    finalScale: "1005324123263356788546509942",
  },
  {
    kind: "revolving",
    address: "0x9f1ac54bef0dd2f6f3462ea0fa94fc62300d3a8e",
    partialDebt: "100078899",
    partialSupply: "90066554",
    paid: "10006294",
    partialFees: "6050",
    carry: "833231294694255834624406265",
    lenderShares: 82021896n,
    projectedDebt: "82532138",
    finalDebt: "82532139",
    finalFees: "18013",
    finalAssets: "165152967",
    finalScale: "1005999991986314685930171151",
  },
]

describe.each(cases)("v2.5 $kind statements", (fixture) => {
  let partial: MarketDataset
  let projected: MarketDataset
  let lastOpenWrite: AccountingState
  let final: MarketDataset
  let request: CanonicalExportRequest

  beforeAll(async () => {
    const { rpc, explorer } = decodeRecording(
      await readFile(
        path.join(
          process.cwd(),
          "src/lib/export/__fixtures__",
          `v25-${fixture.kind}.json.gz`,
        ),
      ),
    )
    const build = async (block: number, checkpoint?: MarketDataset) => {
      const snapshot = await rpc.getBlock(block)
      const { markets } = await discoverMarketUniverse(rpc, 11155111, block, [
        fixture.address,
      ])
      return buildMarketDataset(
        rpc,
        markets[0],
        block,
        snapshot.hash,
        Number(snapshot.timestamp),
        [lender, transferee],
        explorer,
        undefined,
        checkpoint,
      )
    }
    partial = await build(30)
    projected = await build(55, partial)
    lastOpenWrite = await contractRead<AccountingState>(
      rpc,
      fixture.address,
      "previousState",
      [],
      55,
    )
    final = await build(57, projected)
    const fromDeployment = await build(57)
    expect(final.dailySeries).toEqual(fromDeployment.dailySeries)
    expect(final.positions).toEqual(fromDeployment.positions)
    expect(final.manifest.reconciliation).toEqual(
      fromDeployment.manifest.reconciliation,
    )
    request = {
      chainId: 11155111,
      markets: [fixture.address],
      statements: ["borrower", "position", "market_condition"],
      format: "pdf",
      addresses: [lender, transferee],
      snapshotBlock: "57",
      snapshotBlockHash: final.snapshotBlockHash,
    }
  })

  it("matches pinned debt, fees, partial withdrawal carry and lender balances", () => {
    expect(partial.dailySeries.at(-1)).toMatchObject({
      market_kind: fixture.kind,
      borrower_eod: nextBorrower,
      market_token_value_raw: fixture.partialSupply,
      normalized_unclaimed_withdrawals_raw: fixture.paid,
      withdrawal_remainder_ray: fixture.carry,
      outstanding_protocol_fees_raw: fixture.partialFees,
      total_debt_obligation_raw: fixture.partialDebt,
      drawn_principal_raw: fixture.kind === "revolving" ? "90000001" : "",
    })
    expect(partial.positions[lender].scaledBalanceRaw).toBe(
      fixture.lenderShares,
    )
    expect(partial.positions[transferee].scaledBalanceRaw).toBe(99n)
    expect(final.dailySeries.at(-1)).toMatchObject({
      total_debt_obligation_raw: fixture.finalDebt,
      outstanding_protocol_fees_raw: fixture.finalFees,
      total_assets_held_raw: fixture.finalAssets,
      scale_factor_ray: fixture.finalScale,
    })
    expect(final.manifest.reconciliation.differenceRaw).toBe("0")
    expect(
      final.interestAccruals.some(
        (row) => row.protocolFeeBips === 750 && row.protocolFeesRaw > 0n,
      ),
    ).toBe(true)
    if (fixture.kind === "revolving") {
      expect(
        BigInt(fixture.partialDebt) -
          BigInt(fixture.partialFees) -
          BigInt(fixture.paid) -
          BigInt(fixture.partialSupply),
      ).toBe(1n)
      const row = partial.dailySeries.at(-1)!
      expect(row.commitment_fee_bips).toBe("500")
      expect(Number(row.base_apr_pct_eod)).toBeCloseTo(
        5 + (20 * 90000001) / Number(fixture.partialSupply),
        6,
      )
    }
  })

  it("distinguishes projected closure and the later committed closure", () => {
    expect(projected.dailySeries.at(-1)).toMatchObject({
      market_closed_eod: "true",
      closure_recorded_eod: "false",
      total_debt_obligation_raw: fixture.projectedDebt,
      drawn_principal_raw: fixture.kind === "revolving" ? "0" : "",
    })
    expect(projected.manifest.crossChecks).toMatchObject({
      projectedClosure: true,
      marketClosedEventCount: 0,
    })
    expect(final.manifest.crossChecks.marketClosedEventCount).toBe(1)
    const episode = projected.manifest.delinquencyEpisodes.at(-1)!
    expect(episode.onsetTimestamp).toBe(projected.market.repaymentDate)
    expect(episode.isOpen).toBe(false)
    expect(episode.cureTransactionHash).toBeUndefined()
    expect(episode.penaltyTriggered).toBe(true)
  })

  it("records projected closure when funding arrives at the last write's timestamp", () => {
    const timestamp = Number(lastOpenWrite.lastInterestAccruedTimestamp)
    const preview = pendingGrowth(
      projected.market,
      lastOpenWrite,
      { ...lastOpenWrite, isClosed: true },
      timestamp,
      0,
      0n,
      0n,
      0,
      0,
      55,
    )
    expect(preview).toEqual({
      base: 0n,
      penalty: 0n,
      protocol: 0n,
      changes: [
        {
          timestamp,
          blockNumber: 55,
          delinquent: false,
          reserve: 10_000,
          closed: true,
        },
      ],
    })
  })

  it("attributes draws, repayments, collections and handovers to the execution accounts", () => {
    expect(
      final.events
        .filter((e) => e.name === "Borrow")
        .map((e) => [e.participant, e.amountRaw]),
    ).toEqual([
      [firstBorrower, 90000001n],
      [nextBorrower, 56789n],
    ])
    expect(
      final.events.find((e) => e.name === "BorrowerTransferred"),
    ).toMatchObject({ participant: firstBorrower, counterparty: nextBorrower })
    expect(final.events.find((e) => e.name === "FeesCollected")).toMatchObject({
      participant: collector,
      counterparty: feeRecipient,
    })
    const payments = final.events
      .filter((e) => e.name === "DebtRepaid")
      .map((e) => e.participant)
    expect(payments).toContain(payer)
    const beforeTransfer = borrowerStatement(final, {
      ...request,
      dateFrom: "2026-12-30",
      dateTo: "2026-12-30",
    })
    expect(
      beforeTransfer.sections.find(
        (s) => s.title === "Borrowers and repayment sources",
      )?.blocks[0],
    ).toMatchObject({
      rows: [
        ["Opening", firstBorrower],
        ["Closing", firstBorrower],
      ],
    })
  })

  it("renders the reconciled dataset into CSV, PDF and XLSX", async () => {
    const pdf = await JSZip.loadAsync(
      await buildExportBundle(request, [final], []),
    )
    const events = await pdf.file("data/events.csv")!.async("string")
    expect(events).toContain("BorrowerTransferred")
    expect(await pdf.file("data/daily_series.csv")!.async("string")).toContain(
      "withdrawal_remainder_ray",
    )
    const documents = Object.keys(pdf.files).filter((name) =>
      name.endsWith(".pdf"),
    )
    expect(documents).toHaveLength(4)
    await Promise.all(
      documents.map(async (name) => {
        expect(
          (
            await PDFDocument.load(await pdf.file(name)!.async("nodebuffer"))
          ).getPageCount(),
        ).toBeGreaterThan(0)
      }),
    )
    const xlsx = await JSZip.loadAsync(
      await buildExportBundle({ ...request, format: "xlsx" }, [final], []),
    )
    const book = new ExcelJS.Workbook()
    await book.xlsx.load(
      await xlsx
        .file(`statements/borrower_statement_${fixture.address}.xlsx`)!
        .async("nodebuffer"),
    )
    const text: string[] = []
    book.worksheets[0].eachRow((row) =>
      row.eachCell((cell) => text.push(String(cell.value))),
    )
    expect(text).toEqual(
      expect.arrayContaining([
        firstBorrower,
        nextBorrower,
        payer,
        "Borrowers and repayment sources",
      ]),
    )
  })
})
