# Find duplicate rows and missing values before import

Use Node.js 20 or newer. Run **node check.mjs** from this folder. No dependencies, API keys, wallet or payment required. The script sends three fictional records to each free endpoint and stops if either result differs from the expected counts.

The second row repeats the first. The third has no units value. Expect three rows, one duplicate and one missing metric. Flag the batch for review if either count is positive. Matching values can represent legitimate transactions, so preserve the original rows.

## Connect an agent

- [MCP endpoint](https://hydra-agent-api-production.up.railway.app/mcp) supports tools/list and tools/call. Select quality for a preflight check or analyze for group summaries.
- [A2A agent card](https://hydra-agent-api-production.up.railway.app/.well-known/agent-card.json) describes message/send. Send a single data part with tool, group, metric and records.
- [Request examples](https://hydra-agent-api-production.up.railway.app/agents) include a larger grouped analysis.

Use synthetic data only. Supply a nonempty string group and a numeric or null metric. Keep batches within 2,000 flat records, 100 groups and 256 KiB. Duplicate detection compares complete flat rows. Missing counts refer to the selected metric.

Keep X-Hydra-Probe set to test for sample runs. For independent agent use, omit the test header and optionally declare the actual referral directory with X-Hydra-Source. Never send secrets. See [privacy](https://hydra-agent-api-production.up.railway.app/privacy).

Support via hydraagentlabs@gmail.com
