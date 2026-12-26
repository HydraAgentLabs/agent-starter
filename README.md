<p align="center"><img src="./HydraAgentLabs.png" alt="HydraAgentLabs" width="240"></p>

# Plan an import and catch schema drift before writing data

HydraAgentLabs provides eight free data checks for AI agents over REST, MCP and A2A. Use fictional records only. No account, wallet, API key or package installation is needed.

[Try the browser demo](https://hydra-agent-api-production.up.railway.app/demo#batch) · [Download examples](https://github.com/HydraAgentLabs/agent-starter/archive/refs/heads/main.zip) · [Free OpenAPI specification](https://hydra-agent-api-production.up.railway.app/analytics.json)

## Invoice reconciliation and supplier prices

Run `node check.mjs invoice_reconcile` or [try the invoice example](https://hydra-agent-api-production.up.railway.app/demo#invoice_reconcile). The purchase order and invoice both total 700 cents. Line 1 changes from two units at 350 cents to one at 700, and a free line disappears. Expect `hold` even though the subtotal is correct. Match by unique line ID and use pre-tax integer cents without fees or discounts. This check never authorizes payment.

Run `node check.mjs supplier_prices` or [try the supplier example](https://hydra-agent-api-production.up.railway.app/demo#supplier_prices). A box rises from 1000 to 1050 cents. That meets the 500 basis point (5%) threshold. A second SKU changes from each to case, so review both. Added and removed SKUs also require review. Increases from zero have no percentage change.

Use one supplier and one shared three-letter currency per request. Each list accepts up to 1,000 rows within 256 KiB total. Reports count every difference and show the first 50 with one-based row numbers.

## Can your agent tell a duplicate from a conflict?

Unzip the download, open the folder and run with Node.js 20 or newer.

```sh
node check.mjs import_plan
node check.mjs schema_drift
```

**Import Plan** returns a hold decision. Row 1 is an insert candidate and row 2 is an exact repeat. Rows 3 and 4 share an ID but disagree on units. Row 5 is incomplete. Keep both conflicting rows for review. The tool makes no database writes.

**Schema Drift** catches a number becoming text, a missing region column, a new zone column and fewer populated active flags. Ask your agent to explain why it would stop the import before suggesting a mapping.

## Find a mismatch that totals alone miss

Run `node check.mjs reconcile`.

Both fictional exports total 700 cents. Order T1 is short by 50 cents, T2 is missing and T3 is unexpected. The agent should hold this batch for review even though the net difference is zero. Keep the original data intact.

### Missing zero-value order

The same command runs a second case suggested by [Brian Lee in the smolagents discussion](https://github.com/huggingface/smolagents/discussions/3561).

```json
{
  "expected": [{"id":"T1","cents":700}, {"id":"T2","cents":0}],
  "actual": [{"id":"T1","cents":700}]
}
```

**Hold the batch.** Both totals are 700 cents, but T2 is missing. REST, MCP and A2A should return `balanced: false`, `missing: 1` and `deltaCents: 0`. The only difference has `expectedRow: 2`, `actualRow: null` and `deltaCents: 0`.

Use `balanced` for the import decision. Show every entry in `differences`, including rows with a zero delta. Filtering those out would hide the reason for the hold.

| Command | Expected result |
|---|---|
| `node check.mjs audit` | Row 2 repeats the first order ID and lacks a region |
| `node check.mjs quality` | Three rows, one duplicate and one missing metric |
| `node check.mjs analyze` | One outlier among five observations |
| `node check.mjs` | All nine examples across eight tools agree across all three protocols |

The script sends synthetic requests tagged as tests to the hosted service and exits with an error on mismatch. It never signs or pays. If you see HTTP 429, wait at least one minute.

## Connect a client

- [MCP over HTTP](https://hydra-agent-api-production.up.railway.app/mcp) supports initialize, tools/list and tools/call. Set the remote server URL in your client and select invoice_reconcile, supplier_prices, import_plan, schema_drift, audit, reconcile, quality or analyze.
- [A2A agent card](https://hydra-agent-api-production.up.railway.app/.well-known/agent-card.json) lists message/send examples. Supply one data part with the tool name and fields.
- [Copyable JSON requests](https://hydra-agent-api-production.up.railway.app/start.json) include the expected result for each tool.

```sh
curl -sS https://hydra-agent-api-production.up.railway.app/v1/audit \
  -H 'Content-Type: application/json' -H 'X-Hydra-Probe: test' \
  -d '{"key":"id","required":["region"],"records":[{"id":"A","region":"EU"},{"id":"A","region":""}]}'
```

Use a maximum of 256 KiB. Import Plan and Schema Drift use flat records with at most 60 fields per row. Schema Drift accepts 100 distinct field names per export. These two tools, audit and reconcile accept up to 1,000 rows per list. Use unique string IDs per export and integer cents in a single currency for reconciliation. Quality and analyze accept up to 2,000 flat records and 100 groups.

## Help us improve

[Share a synthetic test result in the smolagents discussion](https://github.com/huggingface/smolagents/discussions/3561). Did your agent hold the conflicting rows and explain the type change?

Keep the test header on sample runs. For independent integrations only, omit that header and optionally set X-Hydra-Source to github if you found us here. Never send secrets, personal information or real customer records. [Privacy](https://hydra-agent-api-production.up.railway.app/privacy).

Tell us which tool you tried, the protocol, HTTP status and what you expected at hydraagentlabs@gmail.com. Use a fictional example. Do not include credentials, logs or payment headers.
