# Changelog

## v1.5.0

- Added business_research and a synthetic prospect check across REST, MCP and A2A.

## v1.4.2 — 2026-12-26

- Read MCP JSON or server-sent events, match request IDs and stop after the matching result.
- Check concurrent A2A task retrieval and invalid history lengths. Task IDs may expire after five minutes or sooner on eviction or restart.

## v1.4.1 — 2026-12-26

- Added four [wallet-free quote journeys](journeys.mjs) that verify the expected HTTP 402, the separate free HTTP 200 response and the sample result.
- Added a direct A2A message check, a completed task lookup and recovery from an unknown ID.
- Documented trial attribution, private task IDs and expiry in the [starter guide](README.md).
- Reverified [all eight checks](check.mjs) over REST, MCP and A2A, including equal-total invoice discrepancies, supplier unit changes and missing zero-value orders.

The existing commands still work. No wallet, account, API key or dependency installation is required.
