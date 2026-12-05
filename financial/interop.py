"""One-way exports. Both preserve the distinction between observations and reviews."""

from datetime import datetime
import json
from artifacts import dumps, sha


def export(out, d):
    events = []
    for row in (out / "events.jsonl").read_text().splitlines():
        e = json.loads(row)
        if e["run_id"] != "E10/sma":
            continue
        stamp = datetime.fromisoformat(e["event_time"])
        if not events:
            origin = stamp
        tick = int((stamp - origin).total_seconds())
        events.append(
            dict(
                time=tick,
                event=e["event_type"],
                taskId=None,
                seq=len(events) + 1,
                reason=e["event_id"],
            )
        )
    assert [r["time"] for r in events] == sorted(r["time"] for r in events)
    (out / "chronos-events.json").write_text(dumps(events))
    last = d["E07"][-1]
    (out / "paper-claim.md").write_text(
        "# Locked momentum study\n"
        "Source Federal Reserve H.10, three Friday exchange rates, snapshot "
        + d["protocol"]["sha256"]
        + "\n"
        "Claim Selected momentum exceeds hold in all five annual tests.\n"
        "Method Fixed candidate windows, two-stage temporal selection, 1x leverage and lagged execution.\n"
        "Equation excess = selected.net - benchmark.net\n"
        f"Result Held-out {last['year']} excess {last['excess']:.8f}. Universal claim fails.\n"
        "Limitation Reference-rate fills and delayed publication are assumptions. No vintage or external replication.\n"
        "Evidence results.json#/E07/4 and thread.jsonl records 13–17.\n"
    )
    (out / "exchange.json").write_text(
        dumps({p: sha(out / p) for p in ["chronos-events.json", "paper-claim.md"]})
    )
