"""Vibe kernel host with a fixed itinerary. No model, code interpreter or network."""

from core import ROOT, POLICY, P, near, dataset, N0, digest
from studies import wf
from src.kernel.contracts import (
    LoopPorts,
    LoopContext,
    RunLimits,
    LLMRuntimeSnapshot,
    Stop,
    Continue,
    LLMResponse,
    ToolCallRequest,
)
from src.kernel.loop import run_loop
from src.session.thread import ThreadLog
from threading import Event
from datetime import datetime, timezone
import json
import time

STEPS = [
    ("Research", "question", []),
    ("Evidence", "validate_snapshot", ["question"]),
    ("Quant", "freeze_design", ["validate_snapshot"]),
    ("Execution", "walk_forward", ["freeze_design"]),
    ("Risk", "measure_downside", ["walk_forward"]),
    ("Skeptic", "find_losses", ["walk_forward"]),
    ("Verification", "review_cashflows", ["measure_downside", "find_losses"]),
    ("Synthesis", "conclude", ["review_cashflows"]),
]


def review(folds):
    """Separate scalar check using cash flows alone."""
    for f in folds:
        for case in ["selected", "benchmark"]:
            run = f[case]
            fs = [fill for r in run["rows"] for fill in r["fills"]]
            near(sum(z["qty"] for z in fs), 0)
            net = -sum(z["qty"] * z["price"] + z["fee"] for z in fs) / N0
            near(net, run["metrics"]["net"], 1e-10)
    return {"accounts": 2 * len(folds), "cashflow_return_tolerance": 1e-10}


def replay(path):
    if path.stat().st_size > 2_000_000:
        raise ValueError("Thread too large")
    records = ThreadLog(path).read(strict=True)
    original = [json.loads(line) for line in path.read_text().splitlines()]
    assert len(records) == len(original)
    assert [o["seq"] for o in original] == list(range(1, len(original) + 1))
    return original


def research(out):
    path = out / "thread.jsonl"
    assert not path.exists(), "Use a new output directory"
    thread = ThreadLog(path)
    nodes = []
    folds = []
    tid = "E12"
    question = (
        "Does the locked momentum selector beat hold after costs in every test year?"
    )
    thread.append("turn_start", tid, prompt=question)

    def execute():
        folds.extend(wf(dataset()[0].EUR))
        return {str(x["year"]): x["excess"] for x in folds}

    controls = {
        "question": lambda: dict(
            hypothesis=question, criterion="Every annual excess > 0"
        ),
        "validate_snapshot": lambda: dict(
            usable=len(dataset()[0]), checksum=digest(ROOT / "h10.csv")
        ),
        "freeze_design": lambda: dict(hash=POLICY, procedure=P["selection"]),
        "walk_forward": execute,
        "measure_downside": lambda: dict(
            worst_within_year_drawdown=max(
                x["selected"]["metrics"]["mdd"] for x in folds
            )
        ),
        "find_losses": lambda: dict(
            nonpositive_excess_years=[x["year"] for x in folds if x["excess"] <= 0],
            caveat="Reset capital, reference prices, unknown vintages, five dependent years.",
        ),
        "review_cashflows": lambda: review(folds),
        "conclude": lambda: dict(
            supported=all(x["excess"] > 0 for x in folds),
            holdout_excess=folds[-1]["excess"],
            evidence="E07 · five paired tests",
        ),
    }

    def request(ctx, emit):
        _, name, _ = STEPS[len(nodes)]
        emit("tool.started", dict(tool=name))
        return LLMResponse(tool_calls=[ToolCallRequest(name, name, {})])

    def invoke(response):
        (call,) = response.tool_calls
        role, name, deps = STEPS[len(nodes)]
        assert (
            call.name == name
            and not call.arguments
            and set(deps) <= set(n["id"] for n in nodes)
        )
        t = time.perf_counter()
        stamp = datetime.now(timezone.utc).isoformat()
        try:
            result = controls[name]()
        except Exception as e:
            thread.append(
                "tool_result",
                tid,
                tool_call_id=name,
                name=name,
                status="error",
                content=type(e).__name__,
            )
            thread.append("turn_end", tid, status="failed")
            raise
        ms = round((time.perf_counter() - t) * 1000, 3)
        record = thread.append(
            "tool_result",
            tid,
            tool_call_id=name,
            name=name,
            status="ok",
            content=json.dumps(result, allow_nan=False),
            elapsed_ms=ms,
        )
        nodes.append(
            dict(
                role=role,
                id=name,
                deps=deps,
                inputs=deps or [question],
                outputs=result,
                status="ok",
                seq=record.seq,
                timestamp=stamp,
                elapsed_ms=ms,
                refs=["protocol.json", "h10.csv"]
                if len(nodes) < 3
                else ["results.json#/E07"],
                validation="dependencies present",
                failure=None,
            )
        )
        return Stop("completed") if len(nodes) == len(STEPS) else Continue.NEXT

    def noop(*args):
        return None

    ports = LoopPorts(
        noop,
        noop,
        request,
        noop,
        lambda _: Stop("unexpected"),
        invoke,
        noop,
        noop,
        list,
        dict,
    )
    ctx = LoopContext([], LLMRuntimeSnapshot("none", "none", "", "deterministic"), None)
    state = run_loop(
        ctx,
        ports,
        RunLimits(8),
        Event(),
        lambda name, data: thread.append("event", tid, name=name, data=data),
    )
    assert state.reason == "completed" and state.iterations == 8
    thread.append("turn_end", tid, status="completed")
    raw = replay(path)
    for n in nodes:
        assert json.loads(raw[n["seq"] - 1]["content"]) == n["outputs"]
    return folds, nodes
