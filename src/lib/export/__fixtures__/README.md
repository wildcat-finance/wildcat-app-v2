# Export acceptance fixtures

The legacy fixtures capture public Ethereum JSON-RPC and Etherscan responses.
The v2.5 fixtures capture a local chain running the released market bytecode.
Jest replays both through the production pipeline without network access. The
recorder stores only response data.

The neutral labels follow the export specification:

- `reference-market-a-25632396.json.gz` exercises the primary ledger, position,
  APR, reconciliation, statement, and determinism acceptance checks.
- `reference-market-c-25632396.json.gz` exercises a closed market, rate changes,
  protocol-fee totals, and the untracked close refund.

The files remain compressed because the complete recordings are substantially
larger as plain JSON and are never reviewed as line-oriented source code.

Refresh a fixture deliberately with:

```sh
npm run record:export-fixture -- <chainId> <market> <snapshotBlock> <output.json.gz>
```

Fixture snapshots are immutable test inputs. Review expected-value changes before
replacing them. Never extend the recorder to persist credentials, provider URLs,
or arbitrary HTTP metadata.

## V2.5 release fixtures

The standard and revolving recordings come from a local Anvil chain running the
market creation code in the Sepolia v2.5.10 deployment packet (source commit
`02955b151f19f2b6487b90e720f81cabd6e8adca`). A fixture factory supplies the
constructor parameters. The registry membership response and explorer log
service are local fixtures. Market events, token transfers, receipts and
historical accounting reads come from the local EVM.

Block 30 has a partially funded withdrawal and a borrower handover. Block 55
has a fully funded market in scheduled repayment with closure awaiting a write.
Block 57 records closure on both markets. The history crosses a UTC year end,
includes a third-party repayment, and uses a fee collector distinct from the
recipient. The regression compares statements with direct reads at those blocks.
