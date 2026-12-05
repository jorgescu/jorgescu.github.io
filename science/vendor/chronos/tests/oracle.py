#!/usr/bin/env python3
"""Compare the Chronos CLI to a small independent, one-tick uniprocessor model."""

import argparse
from collections import Counter
import hashlib
from fractions import Fraction
import math
from itertools import product
import json
from pathlib import Path
import random
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
SEED = 0xC10C
POLICIES = ("FP", "RM", "EDF")


def task(name, period, cost, deadline=None, offset=0, priority=1, jitter=None):
    value = dict(id=name, T=period, C=cost, D=period if deadline is None else deadline,
                 offset=offset, priority=priority)
    if jitter is not None:
        value["jitter"] = jitter
    return value


def scenario(tasks, policy, horizon):
    return dict(version=1, tasks=tasks, policy=policy, horizon=horizon, unit="ticks")


def job_stream(workload):
    jobs = {}
    for spec in workload["tasks"]:
        delays = spec.get("jitter") or [0]
        releases = range(spec["offset"], workload["horizon"], spec["T"])
        for seq, nominal in enumerate(releases, 1):
            release = nominal + delays[(seq - 1) % len(delays)]
            deadline = nominal + spec["D"]
            rank = {"FP": spec["priority"], "RM": spec["T"], "EDF": deadline}
            key = (spec["id"], seq)
            jobs[key] = dict(release=release, deadline=deadline, cost=spec["C"],
                             left=spec["C"], rank=rank[workload["policy"]])
    return jobs


def simulate_ticks(workload):
    jobs = job_stream(workload)
    finished = set()
    cpu = []
    while len(finished) < len(jobs):
        now = len(cpu)
        ready = [key for key, job in jobs.items()
                 if key not in finished and job["release"] <= now]
        if not ready:
            cpu.append(None)
            continue
        key = min(ready, key=lambda k: (jobs[k]["rank"], jobs[k]["release"], *k))
        cpu.append(key)
        jobs[key].setdefault("start", now)
        jobs[key]["left"] -= 1
        if jobs[key]["left"] == 0:
            jobs[key]["finish"] = now + 1
            finished.add(key)
    return jobs, cpu


def small_grid():
    # Exhaust both task specifications and two phases, FP orderings and deadline regimes.
    specifications = [(period, cost) for period in (2, 3, 4) for cost in (1, 2)]
    for a, b, delay, swap, tight in product(specifications, specifications,
                                            (0, 1), (False, True), (False, True)):
        tasks = [task("A", *a, priority=2 if swap else 1),
                 task("B", *b, deadline=b[0]-int(tight), offset=delay,
                      priority=1 if swap else 2)]
        for policy in POLICIES:
            yield scenario(tasks, policy, 9)


def random_cases():
    rng = random.Random(SEED)
    for _ in range(90):
        tasks = []
        for i in range(rng.randint(1, 4)):
            p = rng.randint(2, 10)
            d = rng.randint(2, p)
            delays = [rng.randint(0, min(p-1, d-1, 2)) for _ in range(3)]
            tasks.append(task(chr(65+i), p, rng.randint(1, min(p, 4)),
                              d, rng.randrange(p), rng.randint(1, 4), delays))
        rng.shuffle(tasks)
        horizon = rng.randint(8, 24)
        for policy in POLICIES:
            yield scenario(tasks, policy, horizon)


def expand_segments(segments, length):
    actual = [None] * length
    previous_end = 0
    busy = Counter()
    for part in segments:
        start, end = part["start"], part["end"]
        assert isinstance(start, int) and isinstance(end, int)
        assert 0 <= previous_end <= start < end, f"CPU segments overlap or are unordered: {part}"
        previous_end = end
        if part["id"] is None:
            continue
        assert end <= length, f"busy after final expected completion: {part}"
        key = (part["id"], part["seq"])
        actual[start:end] = [key] * (end-start)
        busy[key] += end-start
    return actual, busy


def check_trace(workload, result):
    expected, cpu = simulate_ticks(workload)
    jobs = {(j["id"], j["seq"]): j for j in result["jobs"]}
    assert len(result["jobs"]) == len(jobs) == len(expected), "duplicate or missing jobs"
    assert jobs.keys() == expected.keys(), "wrong release set"
    actual, busy = expand_segments(result["segments"], len(cpu))
    assert actual == cpu, f"CPU tick mismatch (expected={cpu}; actual={actual})"
    misses = []
    for key, ref in expected.items():
        j = jobs[key]
        for field in ("release", "deadline", "start", "finish"):
            assert j[field] == ref[field], f"{key} {field}: expected {ref[field]}, got {j[field]}"
        assert busy[key] == ref["cost"], f"{key} CPU budget mismatch"
        if ref["finish"] > ref["deadline"]:
            misses.append(key)
    times = [event["time"] for event in result["events"]]
    assert times == sorted(times), "event clock went backwards"
    observed = [(e["taskId"], e["seq"], e["time"]) for e in result["events"]
                if e["event"] == "deadline_missed"]
    wanted = [(ident, seq, expected[(ident, seq)]["deadline"]) for ident, seq in misses]
    assert sorted(observed) == sorted(wanted) and result["misses"] == len(misses)
    switch = sum(prev is not None and prev != nxt and expected[prev]["finish"] > tick
                 for tick, (prev, nxt) in enumerate(zip(cpu, cpu[1:]), 1))
    assert switch == result["preemptions"], "preemption count"
    assert result["busy"] == sum(busy.values()) and result["end"] == len(cpu)
    rta_checked = check_analysis(workload, result["analysis"])
    return len(expected), len(cpu), len(misses), rta_checked


def cli_batch(cases):
    cli = ["node", str(ROOT / "cli" / "run.mjs"), "--batch"]
    child = subprocess.run(cli, input=json.dumps(cases), text=True, capture_output=True,
                           cwd=ROOT, timeout=30)
    if child.returncode:
        raise RuntimeError(f"CLI exit {child.returncode}: {child.stderr[:460]}")
    values = json.loads(child.stdout)
    assert isinstance(values, list) and len(values) == len(cases), "batch result count"
    return values


def busy_window(taskset):
    # Independent exhaustive integer time-demand test, suitable for tiny audit fixtures.
    responses = []
    hp = []
    for period, cost, deadline in taskset:
        def demand(t):
            return cost + sum(((t+p-1)//p)*c for p, c in hp)
        first = next((t for t in range(cost, deadline+1) if demand(t) <= t), None)
        responses.append(first)
        hp.append((period, cost))
    return responses


def check_analysis(s, analysis):
    tasks = s["tasks"]
    independent = not any(t.get("lock") or any(t.get("jitter", [])) for t in tasks)
    implicit = all(t["T"] == t["D"] for t in tasks)
    constrained = all(t["D"] <= t["T"] for t in tasks)
    u = sum(Fraction(t["C"], t["T"]) for t in tasks)
    assert math.isclose(analysis["utilization"], float(u), abs_tol=1e-14)
    expected_edf = "outside assumptions"
    if implicit and independent:
        expected_edf = "feasible" if u <= 1 else "over capacity"
    assert analysis["edfTest"] == expected_edf, "EDF utilization gate"
    expected_rm = "outside assumptions"
    if s["policy"] == "RM" and implicit and independent:
        n = len(tasks)
        limit = n * (2**(1/n) - 1)
        expected_rm = "sufficient" if float(u) <= limit else "inconclusive"
    assert analysis["rmTest"] == expected_rm, "RM sufficient bound"
    order = "T" if s["policy"] == "RM" else "priority"
    strict = len(set(t[order] for t in tasks)) == len(tasks)
    if not (independent and constrained and strict and s["policy"] != "EDF"):
        assert not analysis["rta"], "RTA needs a supported workload"
        return 0
    by_priority = sorted(tasks, key=lambda t: t[order])
    windows = busy_window([(t["T"], t["C"], t["D"]) for t in by_priority])
    assert len(analysis["rta"]) == len(tasks)
    for t, interval, row in zip(by_priority, windows, analysis["rta"], strict=True):
        assert (row["id"], row["D"]) == (t["id"], t["D"])
        if interval is None:
            assert row["status"] == "exceeds" and row["value"] > t["D"]
        else:
            assert row["status"] == "within" and row["value"] == interval, "RTA fixed point"
    return len(tasks)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, help="optionally write a JSON evidence receipt")
    args = parser.parse_args()
    started = time.monotonic()
    grid = list(small_grid())
    generated = list(random_cases())
    controls = []
    for tasks, span in [
        ([task("T1", 22, 6, priority=4), task("T2", 15, 3, priority=2),
          task("T3", 8, 1, priority=1), task("T4", 20, 4, priority=3)], 88),
        ([task("A", 4, 1, deadline=7, offset=3), task("B", 7, 2, priority=2)], 23),
        ([task("A", 8, 1, offset=10)], 9),
        ([task("H", 5, 2, priority=1), task("L", 7, 4, priority=2)], 36),
        ([task("A", 4, 2), task("B", 8, 4)], 16),
        ([task("Z", 5, 2, priority=2), task("A", 5, 1, priority=2)], 11),
        ([task("B", 7, 2, offset=4, jitter=[1, 0]), task("A", 5, 3)], 12),
    ]:
        for policy in POLICIES:
            controls.append(scenario(tasks, policy, span))
    cases = grid + generated + controls
    checked_jobs = checked_ticks = observed_misses = rta_rows = 0
    for start in range(0, len(cases), 24):
        chunk = cases[start:start+24]
        for workload, result in zip(chunk, cli_batch(chunk), strict=True):
            try:
                j, ticks, misses, rows = check_trace(workload, result)
            except (AssertionError, KeyError) as exc:
                raise AssertionError(f"{exc}; scenario={json.dumps(workload, sort_keys=True)}") from exc
            checked_jobs += j
            checked_ticks += ticks
            observed_misses += misses
            rta_rows += rows

    # Repeat after an independent process start; reorder the input for a separate semantic check.
    first = cli_batch(controls)
    assert cli_batch(controls) == first, "nondeterministic result"
    reordered = [dict(s, tasks=list(reversed(s["tasks"]))) for s in controls]
    for s, r in zip(reordered, cli_batch(reordered), strict=True):
        check_trace(s, r)

    rta = {
        "course_pair_convention_T_then_C": busy_window([(8,1,8),(15,3,15),(20,4,20),(22,6,22)]),
        "tight_RM_fails": busy_window([(5,2,5),(7,4,7)]),
        "harmonic_full_utilization": busy_window([(4,2,4),(8,4,8)]),
    }
    assert list(rta.values()) == [[1,4,8,15],[2,None],[2,8]]
    oracle_hash = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
    receipt = dict(model="independent integer-tick exhaustive-ready-set selection",
                   scope="FP/RM/EDF with independent jobs, no locks; finite release windows followed by drain",
                   workload_sha256=hashlib.sha256(json.dumps(cases, sort_keys=True, separators=(",", ":")).encode()).hexdigest(),
                   seed=SEED, grid=len(grid), seeded=len(generated), explicit=len(controls),
                   cases=len(cases), policies=list(POLICIES), jobs=checked_jobs,
                   cpu_ticks=checked_ticks, late_jobs=observed_misses,
                   repeat_cases=len(controls), reordered_cases=len(controls),
                   independent_response_windows=rta, rta_rows_compared=rta_rows, source_sha256=oracle_hash,
                   elapsed_seconds=round(time.monotonic()-started, 3))
    if args.out:
        args.out.write_text(json.dumps(receipt, indent=2)+"\n")
    print(json.dumps(receipt, indent=2))


if __name__ == "__main__":
    main()
