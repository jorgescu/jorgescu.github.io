"""Optional dependency jsonschema. Check every materialized event and artifact pointer."""

import json
from pathlib import Path
import sys
from datetime import datetime
from jsonschema import Draft202012Validator
from verify import check

out = Path(sys.argv[1])
m = check(out)
v = Draft202012Validator(json.loads((out / "event.schema.json").read_text()))
data = json.loads((out / "results.json").read_bytes())
thread = (out / "thread.jsonl").read_text().splitlines()
seen = set()
for line in (out / "events.jsonl").read_text().splitlines():
    e = json.loads(line)
    v.validate(e)
    assert e["event_id"] not in seen and (
        not e["parent_event_id"] or e["parent_event_id"] in seen
    )
    seen.add(e["event_id"])
    assert datetime.fromisoformat(e["knowledge_time"]) >= datetime.fromisoformat(
        e["event_time"]
    )
    for r in e["artifact_refs"]:
        file, ptr = r.split("#")
        if file == "thread.jsonl":
            assert json.loads(thread[int(ptr) - 1])["name"] == e["producer"]
        else:
            assert file == "results.json"
            node = data
            for k in ptr[1:].split("/"):
                node = node[int(k)] if isinstance(node, list) else node[k]
assert m["events"] == len(seen)
print("Schema and artifact pointers valid:", len(seen))
