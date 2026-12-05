"""Versioned registry, event materialization and static distribution. Paths are fixed."""

import hashlib
import json
from pathlib import Path
from datetime import date, datetime, timedelta, time
from zoneinfo import ZoneInfo
import html

ROOT = Path(__file__).resolve().parent
FILES = (
    "core.py",
    "models.py",
    "studies.py",
    "research.py",
    "artifacts.py",
    "run.py",
    "protocol.json",
    "requirements.txt",
    "vendor.json",
    "event.schema.json",
)
REG = [
    (
        "Shared shocks",
        "How does compounding change a path?",
        "The first shared paths differ.",
        "8192 paths · 52 steps · μ .03 · σ .2 · x₀ 100",
        "Exact GBM vs additive Gaussian walk. GBM identity to 1e-12 relative.",
        "Unfitted processes.",
    ),
    (
        "Forbidden foresight",
        "Can a decision use tomorrow’s return?",
        "Mutating future rates exposes an oracle.",
        "Shift +1 for execution. Oracle alone reads two prices ahead.",
        "Flip future return, compare seven causal prefixes. Also run 12 scalar controls.",
        "One mutation cannot rule out all leakage.",
    ),
    (
        "Friction",
        "Does the crossover survive costs?",
        "Higher costs lower its net return.",
        "7 rules × 3 regimes. Independent 4 × 4 fee/slip grid for the crossover.",
        "Reprice every fill. Simultaneous 95% bootstrap band for paired log differences vs hold.",
        "No market impact. Bootstrap assumes local stationarity.",
    ),
    (
        "Correlation breakdown",
        "Can risk rise with unchanged individual volatility?",
        "Basket risk rises with correlation.",
        "3 equal weights. Sample marginal SDs. Replace each correlation with ρ.",
        "Check eigenvalues and increasing SD.",
        "Equicorrelation is a stress assumption.",
    ),
    (
        "Diversification",
        "Who contributes the risk?",
        "Component risks sum to basket volatility.",
        "Risk X-Ray. Constant weights, equal, concentrated and HRP. Rolling 26-return network.",
        "Independent Euler sum and covariance spectrum.",
        "Descriptive and frictionless. Common USD denominator.",
    ),
    (
        "Tail risk",
        "How much does a normal fit change VaR?",
        "A normal fit can miss a sample tail.",
        "99%, one step. EUR changes and 10k Gaussian and scaled t(4) draws.",
        "Verify sorted order statistic and inclusive ES.",
        "Few historical tail observations.",
    ),
    (
        "Walk-forward",
        "Does prior selection persist?",
        "Selected momentum beats hold each year.",
        "Protocol v1. Four windows, expanding train, validation, five paired tests.",
        "E12 reviews all terminal cash flows independently.",
        "Final 2025 result is now public. No retuning.",
    ),
    (
        "Monte Carlo error",
        "How uncertain is the estimated mean?",
        "Errors lie inside five estimated standard errors here.",
        "Nested GBM prefixes from E01. Mean vs 100 exp(.03).",
        "Error and sample SD divided by √n. Test |error| < 5 SE.",
        "One seed. Convergence need not be monotone.",
    ),
    (
        "Factor decay",
        "Does the factor correlate with later returns?",
        "IC fluctuates about zero under independent shocks.",
        "Alpha101 9 and 10. 24 synthetic assets × 300 steps. Lag one step before forward returns.",
        "Independent score and warmup check. Pearson and rank IC.",
        "Overlapping horizons. No historical equity inference.",
    ),
    (
        "Ledger replay",
        "Do paper balances reconcile at every mark?",
        "An independent ledger matches ForexEngine.",
        "Seven fixed long-only rules, USD 10k, 80% entry, 2 bp fee and 3 bp adverse slip.",
        "Check cash, NAV, units, orders, P&L and terminal flattening.",
        "Reference-rate fills are hypothetical.",
    ),
    (
        "European options",
        "Do independent pricing methods agree?",
        "Call values differ by less than 0.01 at spot 100.",
        "155 scenarios. K=100, T=1, r=.03, q=0. 600-step CRR at σ=.2.",
        "Price bounds, parity, implied volatility and five finite differences.",
        "No observed chain, early exercise or smile.",
    ),
    (
        "Evidence chain",
        "Is persistent outperformance supported?",
        "All five annual excess returns exceed zero.",
        "Eight deterministic tools, Vibe loop and ThreadLog.",
        "Check DAG dependencies, cash flows and strict thread replay.",
        "Rule-based independent calculation. No human or model reviewer.",
    ),
]


def dumps(x):
    return json.dumps(x, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def revision():
    return hashlib.sha256(dumps({p: sha(ROOT / p) for p in FILES}).encode()).hexdigest()


def stamp(day, avail=False):
    return datetime.combine(
        date.fromisoformat(day) + timedelta(days=5 if avail else 0),
        time(18 if avail else 12),
        ZoneInfo("America/New_York"),
    ).isoformat()


def events(data):
    def event(run, key, parent, kind, t, k, producer, inputs, outputs, ref):
        return dict(
            schema_version="1.0",
            event_id=run + "/" + key,
            experiment_id=run[:3],
            run_id=run,
            parent_event_id=parent,
            event_type=kind,
            event_time=t,
            knowledge_time=k,
            producer=producer,
            inputs=inputs,
            outputs=outputs,
            dataset_refs=["h10-fri-v1"],
            artifact_refs=[ref],
            verification_status="checked",
        )

    runs = [("E10/" + k, v, "E10/" + k) for k, v in data["E10"].items()]
    for i, fold in enumerate(data["E07"]):
        for case in ("selected", "benchmark"):
            runs.append((f"E07/{fold['year']}/{case}", fold[case], f"E07/{i}/{case}"))
    for run, case, ptr in runs:
        parent = None
        for i, row in enumerate(case["rows"]):
            day, source = row["date"], row["source"]
            t, k = stamp(day), stamp(day, True)
            ref = "results.json#/" + ptr + "/rows/" + str(i)
            if source:
                d = stamp(source, True)
                assert d < t
                a = event(
                    run,
                    f"{i}/signal",
                    parent,
                    "Signal",
                    d,
                    d,
                    "score",
                    {"latest": source},
                    {"score": row["score"], "target": row["target"]},
                    ref,
                )
                yield a
                parent = a["event_id"]
            for j, fill in enumerate(row["fills"]):
                assert source
                a = event(
                    run,
                    f"{i}/{j}/order",
                    parent,
                    "Order",
                    t,
                    t,
                    "PaperFX",
                    {
                        "decision_time": stamp(source, True),
                        "terminal": fill["reason"] == "end_of_backtest",
                    },
                    {"order_id": fill["id"], "sized_at_proxy": fill["requested"]},
                    ref,
                )
                yield a
                b = event(
                    run,
                    f"{i}/{j}/fill",
                    a["event_id"],
                    "Fill",
                    t,
                    t,
                    "ForexEngine",
                    {"proxy": row["mid"]},
                    fill,
                    ref,
                )
                yield b
                parent = b["event_id"]
            a = event(
                run,
                f"{i}/nav",
                parent,
                "PortfolioState",
                t,
                k,
                "Ledger",
                {"mid": row["mid"]},
                {
                    key: row[key]
                    for key in ["nav", "cash", "qty", "realized", "unrealized"]
                },
                ref,
            )
            yield a
            parent = a["event_id"]
        yield event(
            run,
            "risk",
            parent,
            "RiskEstimate",
            k,
            k,
            "metrics",
            {},
            case["metrics"],
            "results.json#/" + ptr,
        )
    for n in data["E12"]:
        deps = ["E12/" + x for x in n["deps"]]
        yield event(
            "E12",
            n["id"],
            deps[0] if deps else None,
            "AgentEvent",
            n["timestamp"],
            n["timestamp"],
            n["id"],
            {"dependencies": deps, "evidence": n["refs"]},
            n["outputs"],
            "thread.jsonl#" + str(n["seq"]),
        )


def series(d):
    return [
        ("GBM · first path", d["E01"]["gbm0"]),
        (
            "Net fraction · lagged / forbidden",
            [d["E02"][x] for x in ("lagged", "forbidden")],
        ),
        ("Crossover net · zero / base / high", d["E03"]["costs"]["sma"]),
        ("Basket σ · ascending ρ", [x[1] for x in d["E04"]]),
        (
            "Annual σ · equal / concentrated / HRP",
            [
                x["report"]["volatility"]["annualized_vol"]
                for x in d["E05"]["rays"].values()
            ],
        ),
        (
            "Empirical VaR · FX / normal / t(4)",
            [x["empirical"] for x in d["E06"].values()],
        ),
        ("Excess · 2021–25", [x["excess"] for x in d["E07"]]),
        ("Signed error · increasing n", [x["error"] for x in d["E08"]]),
        (
            "Alpha 9 IC · lag 1 / 5 / 10 / 20",
            [x["ic"] for x in d["E09"]["scores"]["alpha101_009"]["decay"]],
        ),
        ("Crossover NAV · USD", [x["nav"] for x in d["E10"]["sma"]["rows"]]),
        (
            "Call · σ .2 · ascending spot",
            [x["call"] for x in d["E11"]["grid"] if x["sigma"] == 0.2],
        ),
        ("Tool execution · ms", [x["elapsed_ms"] for x in d["E12"]]),
    ]


def figures(d, out):
    manifest = {}
    for i, ((label, vs), meta) in enumerate(zip(series(d), REG, strict=True), 1):
        eid = f"E{i:02}"
        synthetic = i in (1, 8, 9, 11)
        src = (
            "synthetic"
            if synthetic
            else "H.10 + synthetic controls"
            if i in (2, 4, 6)
            else "H.10"
        )
        seed = 35 if i in (1, 3, 6, 8, 9) else None
        title, q, h, m, v, l = meta
        figure = eid + ".svg"
        manifest[eid] = dict(
            title=title,
            question=q,
            hypothesis=h,
            method_parameters=m,
            verification=v,
            limitations=l,
            dataset=src,
            seed=seed,
            result="results.json#/" + eid,
            figure=figure,
            status="executed",
        )
        lo, hi = min(vs), max(vs)
        pts = [
            (26 + 478 * j / (len(vs) - 1), 126 - 72 * (a - lo) / max(1e-14, hi - lo))
            for j, a in enumerate(vs)
        ]
        ink = (
            "".join(
                f'<circle cx="{x:.2f}" cy="{y:.2f}" r="4" fill="#ff679e"><title>{v:.7g}</title></circle>'
                for (x, y), v in zip(pts, vs)
            )
            if len(vs) < 20
            else (
                '<polyline fill="none" stroke="#ff679e" stroke-width="2" points="'
                + " ".join(f"{x:.2f},{y:.2f}" for x, y in pts)
                + '"/>'
            )
        )
        (out / figure).write_text(
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 530 175"><rect width="530" height="175" fill="#101013"/><g font-family="monospace" fill="#d2cfcc"><text x="20" y="26">{eid} · {html.escape(label)}</text><text x="20" y="159">{src} · index order · range {lo:.4g} to {hi:.4g}</text></g>{ink}</svg>'
        )
    return manifest


def package(out, data, environment):
    (out / "results.json").write_text(dumps(data))
    for p in ("h10.csv", "protocol.json", "event.schema.json", "vendor.json"):
        (out / p).write_bytes((ROOT / p).read_bytes())
    seen = set()
    with (out / "events.jsonl").open("w", encoding="utf-8") as f:
        for e in events(data):
            assert e["event_id"] not in seen
            assert e["parent_event_id"] is None or e["parent_event_id"] in seen
            seen.add(e["event_id"])
            f.write(dumps(e) + "\n")
    meta = dict(
        schema_version="1.0",
        code_sha256=revision(),
        environment=environment,
        command="python run.py --out fresh",
        events=len(seen),
        experiments=figures(data, out),
    )
    meta["files"] = {p.name: sha(p) for p in sorted(out.iterdir()) if p.is_file()}
    (out / "manifest.json").write_text(dumps(meta))
