"""Optional metadata-only OSV check of the locked scientific dependencies."""

from pathlib import Path
import urllib.request
import json

deps = [
    line.split("==")
    for line in (Path(__file__).parent / "requirements.txt").read_text().splitlines()
]
query = {
    "queries": [
        {"package": {"ecosystem": "PyPI", "name": n}, "version": v} for n, v in deps
    ]
}
request = urllib.request.Request(
    "https://api.osv.dev/v1/querybatch",
    data=json.dumps(query).encode(),
    headers={"Content-Type": "application/json"},
)
with urllib.request.urlopen(request, timeout=30) as f:
    result = json.load(f)["results"]
assert len(result) == len(deps)
print(json.dumps(dict(zip((n + "==" + v for n, v in deps), result)), indent=2))
if any(entry.get("vulns") for entry in result):
    raise SystemExit("Advisories require review")
