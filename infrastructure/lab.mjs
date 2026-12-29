import {
  data,
  $,
  put,
  h,
  num,
  stat,
  link,
  select,
  dl,
  tag,
  download,
  notice,
  modes,
  meter,
  graph,
} from "./ui.mjs";
import { fresh, status, govern } from "./engine.mjs";
import { digest } from "./catalog.mjs";
import { read, refresh, refreshLabs, budget, trace } from "./observe.mjs";
import { simulate, policies, faults } from "./resilience.mjs";
const repos = data.inventory,
  host = repos[0],
  labs = repos.filter((y) => data.artifacts[y.name].versions.length),
  base = (r) => "https://github.com/jorgescu/" + r.name;
const src = (r, f) => link(base(r) + "/blob/" + r.sha + "/" + f, f);
const runLink = (r, run, label) =>
  run ? link(base(r) + "/actions/runs/" + run.id, label) : "UNKNOWN";
const short = (s) => s?.slice(0, 8) || "UNKNOWN";
const pretty = {
  "field-lab": "Field",
  "paper-lab": "Paper",
  "geometry-lab": "Geometry",
  chronos: "Chronos",
  "agent-trace": "Agent Trace",
  "drum-interlock": "Drum Interlock",
  "machine-room": "Machine Room",
  "evaluation-lab": "Evaluation",
  faultline: "Faultline",
};
const cache = new Map(),
  checks = new Map(),
  probes = new Map();
let repo = labs[0] || repos[1];
let refreshing = false;
const observed = (r) => cache.get(r) || data.ci?.[r.name] || r;
const runFor = (obs, path, success = false) =>
  obs.runs.find(
    (v) =>
      v.path.endsWith("/" + path + ".yml") &&
      (!success || v.conclusion === "success"),
  );
function inspect(r) {
  const obs = observed(r),
    wf =
      r === host
        ? "pages"
        : r.key === "geometry-lab"
          ? "geometry"
          : r.manifests[".github/workflows/checks.yml"]
            ? "checks"
            : "ci",
    run = runFor(obs, wf);
  const fallback = obs === r && data.ci?.[r.name] === null;
  const state = fallback ? "STALE" : status(run, obs.sha, obs.observed);
  return { obs, wf, run, fallback, state };
}
function checksLabel() {
  return (
    (budget.left <= 4 ? "Low budget · " : "") +
    budget.left +
    " manual reads left · " +
    trace.spans.length +
    " spans"
  );
}
async function execute(id, action, again) {
  const trigger = $(id);
  const github = id === "refresh" || id === "refresh-labs";
  if (github) {
    if (refreshing) return;
    refreshing = true;
    if ($("refresh-labs")) $("refresh-labs").disabled = true;
    $("refresh").disabled = true;
    trigger.textContent = "Reading public GitHub evidence…";
    notice(trigger.textContent);
  }
  trigger.disabled = true;
  try {
    await action();
  } catch (err) {
    notice(
      (err.status
        ? "HTTP " + err.status
        : "Read blocked, incomplete or offline") +
        " · no new verification. " +
        checksLabel(),
    );
  } finally {
    trigger.disabled = false;
    if (github) refreshing = false;
    if (trigger.isConnected) {
      again();
      $(id)?.focus({ preventScroll: true });
    } else if (github && $("refresh")) {
      // The visitor selected a different repository while this request ran.
      release();
    }
  }
}
function release() {
  const r = repo,
    { obs, run, state, wf, fallback } = inspect(r),
    last = runFor(obs, wf, true),
    sec = runFor(obs, "security");
  const { versions, benchmarks } = data.artifacts[r.name];
  const path =
    r === host
      ? "/"
      : versions[0]?.files.find((f) => f.url.endsWith("/index.html"))?.url;
  const hist = probes.get(path) || [],
    probe = hist.at(-1);
  const headMatches = obs.sha === r.sha,
    jobMatches = run?.id === runFor(r, wf)?.id;
  const count = (key) => labs.filter((y) => inspect(y).state === key).length;
  const jobs = r.jobs.flatMap((j) =>
    j.steps
      .filter(
        ([name]) => r === host || /verify.sh|node --test|unittest/.test(name),
      )
      .map(
        ([name, s]) =>
          h`<div class="spread entry"><span class="mono">${name}</span>${tag(s)}</div>`,
      ),
  );
  put(
    "view",
    h`<div class="spread"><p class="tag">Measured · public evidence</p><a class="mono" href="../atlas/#gh">Inspect hosting limits →</a></div>
 <div class="cols pad"><div class="box stack"><div class="spread"><h2>${labs.length ? "One host, " + labs.length + " labs" : "No staged portfolio releases"}</h2><span class="mono">Delivery map</span></div>
 <div class="band">${stat(count("OPERATIONAL"), "CI passed at head")}${stat(count("DEGRADED"), "CI failed at head")}${stat(labs.length - count("OPERATIONAL") - count("DEGRADED"), "Stale or unknown")}</div>
 <div class="graph compact" id="graph"></div>
 ${labs.length ? h`<button id="refresh-labs">Refresh lab checks</button>
 <p class="note">Up to ${2 * labs.length} anonymous GitHub reads. Checks each observed main revision, without comparing files. Results stay in this tab.</p>` : ""}
 <p class="note">Select an instrument or its shared host. Lines show where files are published. The build step is required for updates only. Local copies survive a Pages outage. CI labels describe workflow results, never uptime.</p></div>
 <section class="box stack"><h2 tabindex="-1" id="inspector">Evidence inspector</h2>
 ${select(
   "repo",
   "Public repository",
   repos.map((z) => [z.name, z.name]),
   r.name,
 )}
 <div class="spread"><b>${r === host ? "Pages workflow" : "CI workflow"}</b>${tag(state)}</div>
 ${dl([
   ["Observed main", link(base(r) + "/commit/" + obs.sha, short(obs.sha))],
   [
     "Latest run",
     runLink(
       r,
       run,
       (run?.conclusion || "pending") + " · " + short(run?.head_sha),
     ),
   ],
   ["Latest success in window", runLink(r, last, last?.updated_at)],
   ["Observed UTC", obs.observed],
   [
     "Method",
     cache.has(r)
       ? "Public REST · up to 20 runs at observed main SHA"
       : fallback
         ? "Build read unavailable · historical snapshot"
         : obs === r
           ? "Discovery snapshot · last 15 runs on main"
           : "Pages build · up to 20 runs at observed main SHA",
   ],
   [
     "Security workflow",
     runLink(
       r,
       sec,
       (fallback ? "STALE" : status(sec, obs.sha, obs.observed)) + " · " + sec?.conclusion,
     ),
   ],
   [
     "Watched manifests",
     obs.drift
       ? obs.drift.length
         ? obs.drift.join(", ") + " changed"
         : "Match discovery baseline"
       : "Drift UNKNOWN",
   ],
 ])}
 <button id="refresh">Refresh from GitHub</button>
 <p class="note">States are evaluated when this view renders. Up to three anonymous reads. Evidence expires in seven days. A pending, missing or different-head result cannot establish success. ${checksLabel()}.</p>
 </section></div>
 <div class="cols equal pad">
 <section class="box stack"><h2>Delivery check</h2>
 ${
   path
     ? h`<div class="spread">${link(path, r === host ? "Portfolio" : "Published instrument")}${tag(probe ? (fresh(probe.at, 5 / 1440) ? probe.state : "STALE") : "NOT INSTRUMENTED")}</div>
 <button id="probe">Measure one HEAD request</button>
 <p class="note">Manual, same origin. Round trip to headers from this browser, including network and CDN. One response cannot establish service uptime. No user telemetry is transmitted. Samples expire in five minutes.</p>
 ${
   hist.length
     ? h`<div class="band">${stat(probe.ms === null ? "—" : num(probe.ms) + " ms", "Last response")}${stat(hist.filter((v) => v.state === "UNAVAILABLE").length + " / " + hist.length, "HTTP failures / probes")}</div>
 <details open><summary>Measurements · current page only</summary>${hist.map((z) => h`<p class="mono">${z.at} · ${z.http || "UNKNOWN"} · ${z.ms === null ? "—" : num(z.ms) + " ms"}</p>`)}</details>`
     : ""
 }`
     : tag("NOT APPLICABLE")
 }
 ${dl([
   ["Uptime / incidents", "UNKNOWN · no continuous monitor"],
   ["Global traffic / billing", "NOT INSTRUMENTED"],
   ["Security findings", "UNKNOWN · no alerts requested"],
   [
     "GitHub releases",
     r.releases?.length
       ? r.releases.map((v) => link(v.html_url, v.tag_name))
       : r.releases
         ? "None returned at discovery · latest five"
         : "UNKNOWN",
   ],
 ])}
 </section>
 <section class="box stack"><h2>Build and test trail</h2>
 <p class="note">Steps from the discovery run only. A workflow result does not attest to every test or to the published bytes. ${jobMatches ? "" : "Steps for the current run are unavailable."}</p>
 ${runLink(r, runFor(r, wf), "Discovery workflow")} ${jobs.length ? jobs : tag("UNKNOWN")}
 <details><summary>Workflow history · sampled window</summary>${obs.runs.map((s) => h`<p class="mono">${s.updated_at} · ${runLink(r, s, s.path.split("/").at(-1) + " · " + s.conclusion + " · " + short(s.head_sha))}</p>`)}</details>
 <p class="note">This Infra Lab bundle comes from ${data.build.sha ? link(base(host) + "/actions/runs/" + data.build.run, short(data.build.sha) + " · building job") : "a local build"}. The build ID alone cannot establish deployment success.</p></section></div>
 <div class="cols equal pad">
 <section class="box stack"><h2>Artifact provenance</h2>
 ${versions.map(
   (
     v,
   ) => h`<div class="inset"><p class="mono">${link(v.files.find((z) => z.url.endsWith("/index.html"))?.url, "Portfolio release · " + v.key)}</p><p>Embedded revision · ${short(v.sha)} · ${!v.sha ? "UNKNOWN" : v.sha === obs.sha ? "same as observed main" : "differs from observed main"}</p></div>
 <p class="note">Each digest covers the post-transform file. A separate comparison to the original or installer manifest is shown when provided. HTML can contain portfolio metadata or other edits. A mismatch stays unresolved.</p>
 ${v.files.map((f) => fileRow(f))}`,
 )}
 ${versions.length ? "" : tag("No versioned instrument")}
 <details><summary>${benchmarks.length} archived benchmark runs</summary>
 <p class="note">One complete elapsed wall time per public run. Workload, environment and repetitions are in the source JSON. No network, model or physical hardware latency is inferred.</p>
 ${benchmarks.map(
   (
     z,
   ) => h`<div class="entry stack">${link(z.url, short(z.sha) + " · " + num(z.seconds) + " seconds")}
 ${dl([
   ["Started UTC", z.observed],
   ["Seed", z.seed],
   ["Dataset hash", z.dataset],
   ["Fixture hash", z.fixture],
   ["Evidence SHA-256", z.sha256],
 ])}</div>`,
 )}</details></section>
 <section class="box stack"><h2>Repository baseline</h2><p>${r.stack}</p>
 <p class="note">${short(r.sha)} · ${r.observed} · ${r.manifests["README.md"] ? src(r, "README.md") : link(base(r) + "/tree/" + r.sha, "Source tree")} ${headMatches ? "" : "· Different from refreshed head"}</p>
 ${dl([
   ["Interfaces", r.api],
   ["Persistence", r.persistence],
   ["Build", r.build],
   ["Testing", r.testing],
   ["Distribution", r.deploy],
   ["Existing signals", r.observability],
   ["Root license", r.license],
   ["Risk & next check", r.risk],
 ])}
 <details><summary>Direct dependencies &amp; evidence</summary>${r.dependencies.map((d) => h`<div class="entry"><b>${d.dep}</b> · ${d.group} · ${src(r, d.source)}</div>`)}
 <p class="note">Scope follows the named manifest. Optionality and vulnerability status are unknown unless documented.</p></details>
 <details><summary>Watched file IDs · Git blobs</summary>${Object.entries(r.manifests).map(([p, v]) => h`<p class="mono">${src(r, p)} · ${short(v)}</p>`)}</details>
 <button id="inventory">Export inventory</button></section></div>
 <details class="pad"><summary>Additional projects &amp; discovery boundaries</summary>${data.discovery.branches.map((z) => h`<p>${link(base(host) + "/tree/" + z.sha + "/" + z.path, z.project)} · ${z.status}. ${z.integration}</p>`)}
 ${(data.additional || []).map((z) => h`<details><summary>${z.dir} · ${z.files.length} evidence files in this build</summary>${z.files.map((f) => h`<p class="mono">${link(base(host) + "/blob/" + (data.build.sha || "main") + "/" + f.path, f.path)} · ${f.sha256}</p>`)}</details>`)}
 <p class="note">No dedicated repository located at discovery for ${data.discovery.notLocatedAtDiscovery.join(", ")}. Private inventories excluded.</p></details>`,
  );
  graph(
    [
      labs.map((y) => [
        y.name,
        pretty[y.key],
        "CI · " +
          (inspect(y).state === "OPERATIONAL"
            ? "pass"
            : inspect(y).state === "DEGRADED"
              ? "fail"
              : inspect(y).state.toLowerCase()),
      ]),
      [["bundle", "Portfolio", "build →"]],
      [["host", "Pages", "shared host"]],
    ],
    labs.map((y) => [y.name, "bundle"]).concat([["bundle", "host"]]),
    r === host ? "host" : r.name,
    (id) => {
      repo = repos.find((z) => z.name === id) || host;
      release();
      if (innerWidth < 881) $("inspector").focus();
    },
  );
  $("repo").onchange = (e) => {
    repo = repos.find((y) => y.name === e.target.value);
    release();
  };
  $("refresh").disabled = refreshing;
  $("refresh").onclick = () => execute("refresh", async () => {
    cache.set(r, await refresh(r));
    notice("Public evidence refreshed · " + r.name);
  }, release);
  if (labs.length) {
    $("refresh-labs").disabled = refreshing;
    $("refresh-labs").onclick = () => execute("refresh-labs", async () => {
      const total = await refreshLabs(labs, cache);
      notice(`${total} / ${labs.length} labs refreshed. ` +
        (total < labs.length ? "Offline, blocked or low budget. Other evidence retained. " : "") +
        checksLabel());
    }, release);
  }
  $("inventory").onclick = () =>
    download(
      {
        repositories: repos,
        ci: Object.fromEntries(labs.map((lab) => [lab.name, observed(lab) === lab ? null : observed(lab)])),
        artifacts: data.artifacts,
        discovery: data.discovery,
        additional: data.additional,
        build: data.build,
      },
      "inventory",
    );
  if (path)
    $("probe").onclick = () =>
      execute(
        "probe",
        async () => {
          let http,
            ms = null,
            state = "UNKNOWN";
          const t = performance.now();
          try {
            const res = await trace.run("probe", (parent) =>
              read(path, parent, "HEAD"),
            );
            http = res.status;
            state = "OPERATIONAL";
            ms = performance.now() - t;
          } catch (e) {
            if (e.status) {
              http = e.status;
              ms = performance.now() - t;
              state = "UNAVAILABLE";
            } else notice("No response measured. Reachability unknown.");
          }
          const sample = { http, ms, state, at: new Date().toISOString() };
          probes.set(path, [...hist, sample]);
        },
        release,
      );
  versions.flatMap((v) => v.files).forEach((f) => attach(f, release));
}
function fileRow(f) {
  const id = "hash-" + f.url,
    match = f.expected
      ? f.expected === f.sha256
        ? "MATCH"
        : "MISMATCH"
      : "UNKNOWN";
  return h`<details id="row-${id}" ${checks.has(f.url) ? "open" : ""}><summary>${f.url.split("/").at(-1)} · ${num(f.size)} B ${f.expected ? tag(match) : ""}</summary>
 ${dl([
   ["Delivered path", link(f.url, f.url)],
   ["Build SHA-256", f.sha256],
   ["Original manifest", f.expected || "No external reference"],
   ["One GET · UTC", checks.get(f.url) || "NOT INSTRUMENTED"],
 ])}
 <button class="pad" id="${id}">Verify delivered bytes</button></details>`;
}
function attach(f, again) {
  const id = "hash-" + f.url;
  $(id).onclick = () =>
    execute(
      id,
      async () => {
        checks.set(f.url, "UNKNOWN · request pending or failed");
        const result = await trace.run("integrity", async (parent) =>
          digest(await (await read(f.url, parent)).arrayBuffer()),
        );
        checks.set(
          f.url,
          (result === f.sha256 ? "MATCH" : "MISMATCH") +
            " · " +
            new Date().toISOString() +
            " · " +
            result,
        );
      },
      again,
    );
}
let manifest = [];
function governance() {
  const registry = data.plans;
  put(
    "view",
    h`<div class="cols equal"><section class="box stack">
 <p class="tag">Free-tier governance engine</p><h2>What can this page spend?</h2>
 <div class="band">${stat("€0", "Monthly target")}${stat("UNKNOWN", "Account invoice")}${stat(budget.left + " / 24", "Manual reads left")}</div>
 <p class="note">No billing or provisioning credentials. Local execution is the default. No account plan, hard spend limit or account usage is verified here. Alerts cannot cap a bill.</p>
 ${dl([
   ["Local computation", govern("local")],
   ["Public reads", govern("read-public", budget.left)],
   [
     "GitHub primary remaining",
     budget.remote == null
       ? "UNKNOWN · no header observed"
       : budget.remote + " at last response · shared IP",
   ],
   ["Paid resources", govern("paid")],
   ["Billing activation", govern("billing")],
   ["Unverified free claims", govern("free")],
 ])}
 <p class="note">Reads stop at the page budget or a throttle. Snapshots remain available. GitHub refusals close its API for this page. Static assets, ordinary navigation and other tabs are outside this guard.</p>
 <button id="close">Stop manual reads</button>
 <h3>Service register</h3>
 ${registry.map(
   (
     z,
   ) => h`<details><summary>${z.name} · ${["gh", "actions"].includes(z.id) ? "existing" : z.id === "api" ? "on demand" : z.id === "dependabot" ? "existing manifests" : "no activation"}</summary>
 <p class="note">${z.decision} ${z.description}</p><p>${z.verified} · ${tag(fresh(z.verified) ? z.freeTierType : "STALE")} · <a href="../atlas/#${z.id}">Terms and alternatives →</a></p></details>`,
 )}
 </section>
 <section class="box stack"><h2>Local trace buffer</h2>
 <p>${checksLabel()}</p>
 ${select(
   "sampling",
   "Root sampling · manual reads only",
   [
     ["0", "Off"],
     ["0.1", "10%"],
     ["1", "100%"],
   ],
   String(trace.sample),
 )}
 <div class="row"><button id="traces">Export OTLP JSON</button><button id="clear">Clear spans</button></div>
 <p class="note">OpenTelemetry wire format. Local child spans share the parent’s sample and trace ID. The last 128 spans stay in memory. No collector, cross-origin trace headers, request bodies or navigation tracking.</p>
 <details><summary>Inspect retained spans</summary>${trace.spans.map((s) => h`<p class="mono">${short(s.traceId)} / ${short(s.spanId)} · ${s.name} · ${num(Number(BigInt(s.endTimeUnixNano) - BigInt(s.startTimeUnixNano)) / 1e6)} ms · ${s.status.code === 1 ? "ok" : "error"}</p>`)}</details>
 <h3>Inspect this build</h3><p class="note">Compare individual delivered files to the same-origin build manifest. This detects drift, but provides no independent signature or trust root.</p>
 ${manifest.length ? manifest.map(fileRow) : h`<button id="manifest">Read distribution manifest</button>`}</section></div>`,
  );
  $("close").onclick = () => {
    budget.left = 0;
    governance();
  };
  $("sampling").onchange = (e) => {
    trace.sample = Number(e.target.value);
  };
  $("traces").onclick = () => download(trace.batch(), "manual-otlp");
  $("clear").onclick = () => {
    trace.spans = [];
    governance();
  };
  if (!manifest.length)
    $("manifest").onclick = () =>
      execute(
        "manifest",
        async () => {
          const rows = await trace.run("integrity", async (parent) =>
            (
              await read(new URL("manifest.json", import.meta.url), parent)
            ).json(),
          );
          if (
            !Array.isArray(rows.files) ||
            !rows.files.every(
              (f) =>
                /^\/infrastructure\/(?:[a-f0-9]{16}|atlas|lab)\/[a-z.]+$/.test(
                  f.url,
                ) && /^[a-f0-9]{64}$/.test(f.sha256),
            )
          )
            throw Error();
          manifest = rows.files;
        },
        governance,
      );
  for (const f of manifest) attach(f, governance);
}
let fault = "timeout",
  opts = { idempotent: true, backoff: true, jitter: true },
  seed = 42,
  focus = 9;
function experiment() {
  put(
    "view",
    h`<div class="bar">${select("fault", "Failure injection", Object.entries(faults), fault)}
 <label>Deterministic seed<input id="seed" type="number" value="${seed}" step="1"></label><button id="none">No protections</button><button id="all">Enable all</button></div>
 <div class="row" id="switches">${Object.entries(policies).map(([k, v]) => h`<label class="check"><input type="checkbox" id="${k}" ${opts[k] ? "checked" : ""}>${v}</label>`)}</div>
 <div id="experiment" class="pad stack"></div>`,
  );
  $("switches").onchange = (e) => {
    opts[e.target.id] = e.target.checked;
    draw();
  };
  $("seed").oninput = (e) => {
    seed = e.target.valueAsNumber;
    draw();
  };
  $("fault").onchange = (e) => {
    fault = e.target.value;
    draw();
  };
  for (const btn of ["all", "none"])
    $(btn).onclick = () => {
      opts = Object.fromEntries(
        Object.keys(policies).map((k) => [k, btn === "all"]),
      );
      experiment();
    };
  draw();
}
function draw() {
  if (!Number.isSafeInteger(seed)) {
    put("experiment", "Enter an integer seed.");
    return;
  }
  const s = simulate(fault, opts, seed),
    ref = simulate(fault, {}, seed);
  const layers = ["Client", "Gateway", "Store", "Cache", "Replica"];
  const events = s.events.filter((e) => e.id === focus);
  const y = (e) => 16 + layers.indexOf(e.layer) * 23,
    X = (e) => 2 + (395 * e.t) / s.duration;
  const path = events
    .map((e, i) => (i ? "L" : "M") + X(e) + " " + y(e))
    .join(" ");
  put(
    "experiment",
    h`<div class="spread">${tag("Simulated · no network")}<button id="export-run">Export event log</button></div>
 <div class="cols equal">
 <section class="box stack"><h2>What changed?</h2>
 <table><thead><tr><th>Outcome</th><th>Unprotected</th><th>Selected</th></tr></thead><tbody>
 ${Object.entries({ success: "Success", degraded: "Stale reply", failed: "Failed", attempts: "Attempts", duplicates: "Duplicate commits", peak: "Peak slots", duration: "Elapsed ms" }).map(([k, v]) => h`<tr><th>${v}</th><td>${ref[k]}</td><td>${s[k]}</td></tr>`)}</tbody></table>
 <h3>Experiment rules</h3><p class="note">48 calls spaced 14 ms apart, every third a write. Fault window [100, 510) ms at dispatch, except quota exhaustion after six store operations. Storm mode releases 24 calls together. Up to three retries. Timeouts may hide durable effects.</p>
 <p class="note">Five gateway slots. Bulkheads cap store slots at three. Backpressure waits up to 90 ms before overload handling. The breaker opens for 110 ms after three store errors. Replicas serve reads only. Idempotency keys last for the experiment.</p>
 </section><section class="box stack"><h2>Follow one request</h2>
 ${select(
   "call",
   "Trace",
   Array.from({ length: 48 }, (_, i) => [
     String(i),
     "#" +
       i +
       " · " +
       (i % 3 === 0 ? "write" : "read") +
       " · " +
       s.events.filter((z) => z.id === i).at(-1).msg,
   ]),
   String(focus),
 )}
 <p class="note">Time runs left to right. Lanes from top to bottom follow client, gateway, store, cache and replica. Faint marks are other requests. The line follows this call in event order.</p>
 <svg class="plot" aria-hidden="true" viewBox="0 0 400 124" preserveAspectRatio="none">
 ${layers.map((k, i) => h`<path class="grid" d="M0 ${16 + i * 23} H400"/>`)}
 ${s.events.map((e) => h`<circle cx="${X(e)}" cy="${y(e)}" r="1.8" fill="#82787c"/>`)}
 <path d="${path}"/>${events.map((e) => h`<circle cx="${X(e)}" cy="${y(e)}" r="3.5" fill="#ef93ba"/>`)}</svg>
 <div class="spread tick"><span>0 ms</span><span>${s.duration} ms</span></div>
 <div class="scroll" role="region" aria-label="Ordered events" tabindex="0"><table><thead><tr><th>ms</th><th>Attempt</th><th>Layer</th><th>Event</th></tr></thead><tbody>${events.map((e) => h`<tr><td>${e.t}</td><td>${e.a + 1}</td><td>${e.layer}</td><td>${e.msg}</td></tr>`)}</tbody></table></div>
 </section></div>`,
  );
  $("call").onchange = (e) => {
    focus = Number(e.target.value);
    draw();
  };
  $("export-run").onclick = () => download(s, "simulated-failure");
}
modes(
  [
    ["release", "Release path", release],
    ["resilience", "Failure lab", experiment],
    ["governance", "Policy & traces", governance],
  ],
  location.hash === "#governance" ? "governance" : "release",
);
