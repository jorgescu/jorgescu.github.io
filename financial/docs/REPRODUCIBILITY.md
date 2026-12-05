# Reproduction and publication

The [quickstart](../README.md) runs every study into a fresh output directory to avoid contaminating an earlier thread. Six locked Python packages form the scientific runtime. Wheels are not hashed. For a disconnected machine download binary wheels on another compatible machine once, then use pip with --no-index and --find-links. The frozen public projection needs no third-party packages.

The [manifest](../reference/manifest.json) records the source fingerprint, Python and numerical package versions, elapsed study time, twelve entries, hashes of results, inputs, figures and event streams. A fingerprint covers the scientific code, protocol and upstream file manifest. The installer separately checks the release inventory. Source history in Git supplies the encompassing revision. A fresh run has different recorded times and durations. Reproduction compares strict structures and numerical values with absolute tolerance 1e−8 and relative tolerance 1e−9. Timestamps and tool execution times are checked as evidence but excluded from numerical equality.

From financial, after the quickstart:

```sh
python -m pip install --only-binary=:all: jsonschema==4.26.0 playwright==1.62.0
python validate_schema.py fresh
CHROME=/path/to/chrome python browser.py public
python acquire.py
python check_advisories.py
```

The last two commands require internet access. Set CHROME to the installed Chromium or Google Chrome executable. AXE can point to an existing axe.min.js for additional local checks. The core suite does not download providers. For a host with Lean 4.18.0, run `lean Ledger.lean`. CI checks the toolchain archive hash before invoking Lean.

Publishing uses the existing portfolio Actions workflow. At the repository root, `python3 financial/install.py` expects the current portfolio staged in site after archive extraction and editorial transforms. It compares release hashes, builds static pages, runs Node checks, checks local links, then adds a reversible card at the end of home, work and labs. It leaves Writing untouched. For standalone preview use build.py instead. Never publish the checkout or edit the original site zip. Push a fast-forward or merge a reviewed PR through the existing pipeline. The MP-35 release job compares deployed bytes and runs anonymous mobile smoke tests.
