# Architecture

The three static routes consume one immutable research snapshot. A separate local runtime produces and verifies that snapshot. There is no network listener in the runtime and the public site accepts no writes.

```mermaid
flowchart TD
 H["Federal Reserve H.10"] --> S["Hashed Friday snapshot"]
 S --> FX["ForexEngine bar loop"]
 S --> R["Risk X-Ray and regime functions"]
 FX --> L["Independent ledger"]
 L --> W["Annual selection and counterevidence"]
 W --> K["Kernel tool log"]
 R --> A["Manifest and artifacts"]
 L --> A
 K --> A
 A --> Q["Quant Lab"]
 A --> U["Risk Atlas"]
 A --> M["Market Intelligence Lab"]
```

| Boundary | Implementation and interface |
|---|---|
| Acquisition | An optional HTTPS reader checks only three fixed Board URLs. FRED is a secondary comparison path. The offline runtime validates the CSV hash, calendar, currencies, positivity and missing markers. |
| Execution | Seven causal rules produce target weights. A narrow subclass adds explicit cash fees. The pinned upstream bar loop owns sizing, fills, valuation and final liquidation. |
| Reconciliation | A separate ledger derives intended integer quantities, checks each fill against price and basis-point terms, and compares every recorded cash and NAV value. |
| Research | Vibe Kernel schedules eight allowlisted deterministic calls. The research DAG captures separate risk and skeptic branches. Timestamps and durations are actual execution metadata. |
| Local event stream | UTF-8 JSONL with unique immutable IDs, links to parent events, availability times, artifact pointers, producers and checks. No external collector. |
| Static store | Gzipped strict JSON and original thread are stored in Git. The build reconstitutes the registry and figures, checking SHA-256. The page embeds a local payload and exposes downloadable source data and events. |
| Browser | Vanilla JS and Canvas. The temporal debugger uses recorded states. Seeded processes, constrained portfolio geometry, counterfactual review and development-period momentum sensitivity run locally on the viewer's device. |

## Following a decision

Open Quant Lab at its default crossover exit. Inspect the prior input and the latest available rate. The signal requests a flat target. The execution model sizes the sell against virtual units at the next Friday proxy and the ledger subtracts the fee. The fill has an order ID and resulting cash. In `events.jsonl`, follow the parent's ID from `PortfolioState` to `Fill`, `Order` and `Signal`. All records point back to the exact result row. The terminal forced exit has its own reason. A cash-only validation of the five paired annual accounts supplies independent evidence for the research conclusion.

Original scope and interoperability decisions are in [the inventory](ECOSYSTEM.md).
