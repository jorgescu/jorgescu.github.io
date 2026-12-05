import {
  data,
  plans,
  $,
  put,
  h,
  num,
  field,
  fmt,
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
import {
  scenarios,
  labels,
  defaults,
  search,
  topology,
  closure,
  evaluate,
  capacity,
  paidExposure,
  fresh,
  relations,
} from "./engine.mjs";
import {
  terms,
  canonical,
  source,
  upstream,
  verifySource,
  normalized,
} from "./catalog.mjs";
import { read, trace } from "./observe.mjs";

const x = { ...defaults };
let clock = "edition",
  chosen = "gh-worker-kv",
  node = "kv",
  priority = "pressure",
  index = data.catalog.length - 1;
const title = (id) => plans[id]?.name || "Application";
const edition = data.plans[0].verified;
function inputs(keys) {
  return keys.map(
    (k) =>
      h`<label>${labels[k]}<input type="number" id="${k}" min="0" step="any" value="${x[k]}"></label>`,
  );
}
function design() {
  put(
    "view",
    h`<section id="controls" class="stack">
 <div class="bar">${select(
   "scenario",
   "Workload",
   Object.entries(scenarios).map(([k, v]) => [k, v[0]]),
   x.scenario,
 )}
 ${inputs(["users", "requests", "quota"])}<button id="scale">10× users</button><button id="reset">Reset</button></div>
 <details><summary>Demand, policy &amp; hypothetical prices</summary>
 <div class="fields">${inputs(Object.keys(labels).filter((k) => !["users", "requests", "quota"].includes(k)))}</div>
 <div class="bar pad">${select("strict", "Required property", [["none", "No extra requirement"], ["sql", "SQL"], ["commercial", "Commercial SaaS"], ...["EU-only residency", "Guaranteed 99.9% SLA", "SSO", "OSS-only stack"].map((k) => [k, k])], x.strict)}
 ${select("outage", "Unavailable component", [["none", "None"], ["Cloudflare", "All Cloudflare"], ["GitHub", "All GitHub"], ...["gh", "pages", "worker", "d1", "kv", "ai"].map((k) => [k, title(k)])], x.outage)}
 ${select("clock", "Evidence clock", [["edition", "Replay " + edition], ["now", "Today · expires after 30 days"], ...data.catalog.map((c) => [c.date, c.date.slice(0, 10) + " · catalog only"])], clock)}</div>
 <p class="note">Transfer prices are your own two-band stress test in EUR. Change both rates to model a flat surcharge. Paid tariffs appear separately in USD. No upgrade is authorized. Peak guarantees and missing contractual evidence block a fit.</p>
 </details></section><div id="result" class="stack"></div>`,
  );
  $("controls").oninput = (event) => {
    const el = event.target;
    if (el.id === "clock") clock = el.value;
    else if (el.id in x)
      x[el.id] = el.type === "number" ? el.valueAsNumber : el.value;
    renderDesign();
  };
  $("scale").onclick = () => {
    $("users").value = x.users *= 10;
    renderDesign();
  };
  $("reset").onclick = () => {
    Object.assign(x, defaults);
    clock = "edition";
    chosen = "gh-worker-kv";
    node = "kv";
    design();
  };
  renderDesign();
}
function renderDesign() {
  const showPaid = $("paid")?.open;
  const now =
    clock === "now"
      ? Date.now()
      : Date.parse(clock === "edition" ? edition : clock);
  if (now < Date.parse(edition)) {
    put(
      "result",
      h`<section class="box"><h2>UNKNOWN · no offer evidence</h2><p>Listings exist for this date. No provider review was recorded then. Replay the first review to model an architecture.</p></section>`,
    );
    return;
  }
  let all;
  try {
    all = search(x, plans, now);
  } catch (e) {
    put("result", h`<p role="alert">${e.message}</p>`);
    return;
  }
  const key = (r) => r.ids.join("-");
  const r =
    all.find((a) => key(a) === chosen) || all.find((a) => a.within) || all[0];
  chosen = key(r);
  const edges = topology(r.ids);
  if (node !== "application" && !r.ids.includes(node)) node = r.ids.at(-1);
  const cap = capacity(x, r.ids, plans, now);
  const curve = Array.from({ length: 41 }, (_, i) =>
    evaluate(
      { ...x, users: Math.round((Math.max(1, x.users) * i) / 10) },
      r.ids,
      plans,
      now,
    ),
  );
  const delta =
    evaluate({ ...x, users: x.users + 1 }, r.ids, plans, now).cost - r.cost;
  const ranked = [...all].sort(
    (a, b) => Number(b.within) - Number(a.within) || a[priority] - b[priority],
  );
  const limiting = [...r.limits].sort((a, b) => b.ratio - a.ratio);
  const n = plans[node],
    down = closure(node, edges),
    blast = closure(
      node,
      edges.map(([a, b]) => [b, a]),
    );
  put(
    "result",
    h`<div class="spread"><span class="tag">Modeled · ${clock === "now" ? "current evidence check" : "replay " + new Date(now).toISOString().slice(0, 10)}</span><span class="mono">${all.filter((a) => a.within).length} / ${all.length} within modeled limits</span></div>
 <div class="cols"><section class="box stack"><div class="spread"><h2>What breaks first?</h2>${tag(r.state)}</div>
 <div class="band">${stat(num(r.daily), "Requests / day")}${stat(cap === null ? "—" : (cap === 1e8 ? "≥ " : "") + num(cap), "Max users / day")}${stat(r.total === null ? "UNKNOWN" : "€" + num(r.total), "Scenario / 30 days")}</div>
 <div><div class="spread mono"><span>Highest use · ${limiting[0]?.name || "UNKNOWN"}</span><span>${num(100 * r.pressure)}%</span></div>${meter(r.pressure)}</div>
 <div id="graph" class="graph" aria-label="Candidate dependencies"></div>
 <p class="note">Each line points right to a required component. Select a node to trace an outage. All dependencies here are model assumptions.</p>
 <div class="inset stack"><div class="spread"><h3>${title(node)}</h3>${n ? h`<button id="inspect-node">Inspect terms →</button>` : ""}</div>
 <p class="note">${down.length ? "Requires " + down.map(title).join(" + ") + ". " : ""}${blast.length ? "Loss affects " + blast.map(title).join(" → ") + ". " : ""}${n?.description || "No redundant path. Static files can still load if the API fails."}</p></div>
 </section>
 <section class="box stack"><div class="spread"><h3>Candidate paths</h3><span class="mono">◆ Pareto</span></div>
 ${select(
   "priority",
   "Prefer lower",
   [
     ["pressure", "Peak quota use"],
     ["concentration", "Provider concentration"],
     ["domains", "Provider count"],
     ["cost", "Scenario transfer cost"],
   ],
   priority,
 )}
 <div class="list">${ranked.map(
   (a) =>
     h`<button class="item" id="candidate-${key(a)}" aria-pressed="${key(a) === chosen}"><span>${a.pareto ? "◆ " : ""}${title(a.ids[0])}${
       a.ids.length > 1
         ? " + " +
           a.ids
             .slice(1)
             .map((j) => (j === "worker" ? "API" : j.toUpperCase()))
             .join(" + ")
         : ""
     }<small>${a.state} · ${num(100 * a.pressure)}% peak · ${num(Math.round(1000 * a.concentration) / 10)}% shared</small></span>→</button>`,
 )}</div>
 <p class="note">${r.within ? "Fits the listed constraints under the assumptions below." : r.reasons.concat(r.unknown).join(" · ")} Provisioning is denied. <a href="../lab/#governance">Inspect policy</a>.</p>
 </section></div>
 <div class="cols equal"><section class="box stack"><h2>Limiting resources</h2>${limiting.map((z) => h`<div><div class="spread"><b>${z.name}</b><small>${num(z.n)} / ${num(z.limit)} ${z.unit} · ${z.window}</small></div>${meter(z.ratio)}<div class="spread note"><span>${title(z.id)} · ${num(z.ratio * 100)}%</span><span>${z.hours === null ? "" : "Limit in " + num(z.hours) + " h"}</span></div></div>`)}</section>
 <section class="box stack"><h2>Scaling horizon</h2>
 <p class="note">Shading marks the feasible user range. The vertical line marks current demand. Costs beyond that range cover the hypothetical transfer fee alone.</p>
 ${plot(curve, "pressure", "Peak quota use", cap)}${plot(curve, "cost", "Transfer surcharge", cap)}
 ${dl([
   ["Static transfer", num(r.gb) + " GB / 30 days"],
   ["First band", "€" + num(Math.min(r.gb, x.allowance) * x.rate)],
   ["Second band", "€" + num(Math.max(0, r.gb - x.allowance) * x.second)],
   ["Next user · fee", "€" + num(delta)],
   ["Limiting ratio", limiting[0]?.name],
   ["Provider count", r.domains],
 ])}
 ${priced(r, now)}
 <button id="export-path">Export scenario &amp; frontier</button>
 </section></div>
 <details open><summary>Scope, mitigation and confidence</summary><p class="note">A uniform 30-day window starts with unused quotas. Each request delivers static bytes and, where required, one Worker call. Site files are 100 equal assets, one build/day. Assume a 32 MB isolate and one empty account with a single store. Reads and writes are scanned or billed rows for D1 and separate keys for KV. Cache saves reads only. Rotate logs with one insert and one delete for D1 or key expiry for KV. Base storage is steady. Assume distributed keys, no extra index overhead and one model call per invocation when inference is selected. No conversion from tokens to neurons.</p>
 <p class="note">Quota cuts apply to all finite caps. GitHub’s soft guideline is treated conservatively. Pressure is the largest usage ratio. Shared exposure is the largest fraction of required services at one provider. Non-dominated candidates minimize these measures, provider count and modeled cost. Try reducing writes, caching reads or changing the store. Check consistency before migrating. No estimate covers taxes, existing usage, API payloads or paid overages. Confidence is conditional. No historical terms are inferred before the official review.</p></details>`,
  );
  const button = (id) => [id, title(id), plans[id].capability];
  graph(
    [
      [["application", "Workload", "requires →"]],
      r.ids.slice(0, 2).map(button),
      r.ids.slice(2).map(button),
    ],
    edges,
    node,
    (k) => {
      node = k;
      renderDesign();
    },
  );
  if (n) $("inspect-node").onclick = () => openPlan(node);
  $("priority").onchange = (e) => {
    priority = e.target.value;
    renderDesign();
  };
  for (const a of all)
    $("candidate-" + key(a)).onclick = () => {
      chosen = key(a);
      node = a.ids.at(-1);
      renderDesign();
    };
  if (showPaid && $("paid")) $("paid").open = true;
  $("export-path").onclick = () =>
    download(
      {
        type: "modeled",
        model: 1,
        now,
        edition,
        x,
        selected: r.ids,
        edges,
        candidates: all,
        deniedPaidScenario: paidExposure(r, plans, now),
      },
      "scenario",
    );
}
function priced(r, now) {
  if (!r.ids.includes("worker")) return "";
  const p = paidExposure(r, plans, now);
  if (!p) return h`<p>Paid tariff · UNKNOWN</p>`;
  const next = paidExposure(
    evaluate({ ...x, users: x.users + 1 }, r.ids, plans, now),
    plans,
    now,
  );
  return h`<details id="paid"><summary>Denied paid scenario · USD ${num(p.subtotal)} / 30 days</summary>
 <p class="note">Counterfactual Workers Paid subtotal if all demand ran, even during outages. This does not check paid feasibility. It uses the published allowances regardless of the free-limit slider. Separate from the EUR stress test, with one empty account and no taxes, other products, extra operations or billing rounding.</p>
 ${dl([["Minimum", link(plans.worker.paidUSD.evidence, "USD " + num(p.base))], ...p.rows.map((z) => [z.name, h`<span>USD ${num(z.charge)} · ${link(z.source, "tariff")}</span><div class="mono">${num(z.demand)} / ${num(z.included)} ${z.unit} per ${z.period}. $ ${num(z.rate)} per ${num(z.per)} above.${z.period === "day" ? " × 30 days" : ""}</div>`]), ["Extra user", next ? "USD " + num(next.subtotal - p.subtotal) : "UNKNOWN"]])}
 <p class="note">No provider activation, billing permission or observed invoice.</p></details>`;
}
function plot(curve, key, label, cap) {
  const top = Math.max(key === "cost" ? 0 : 1, ...curve.map((z) => z[key]));
  if (!Number.isFinite(top)) return h`<p>${label} · no finite ceiling</p>`;
  const y = (z) => 104 - (z / (top || 1)) * 96,
    maxUsers = Math.max(x.users, 1) * 4;
  const path = curve
    .map((z, i) => (i ? "L" : "M") + i * 10 + " " + y(z[key]))
    .join(" ");
  const limit = key === "pressure" ? 1 : x.budget;
  return h`<div><div class="spread note"><b>${label}</b><span>0–${key === "pressure" ? num(top * 100) + "%" : "€" + num(top)}</span></div>
 <svg class="plot" viewBox="0 0 400 112" aria-hidden="true" preserveAspectRatio="none"><rect class="region" height="112" width="${Math.min(400, ((cap || 0) * 400) / maxUsers)}"/><path class="grid" d="M ${x.users ? 100 : 0} 0 v112 ${limit <= top ? "M0 " + y(limit) + " H400" : ""}"/><path d="${path}"/></svg><div class="spread tick"><span>0 users</span><span>Dashed · ${key === "pressure" ? "100%" : "€" + num(limit) + " budget"}</span><span>${num(maxUsers)} users</span></div></div>`;
}
let a = "kv",
  b = "d1",
  capability = "All",
  lens = "Capacity";
const dimensions = {
  Capacity: [
    "capability",
    "quotas",
    "period",
    "freeTierType",
    "billingUnits",
    "pricing",
    "overage",
  ],
  Operations: [
    "deployment",
    "persistence",
    "retention",
    "resilience",
    "availability",
    "latency",
    "operationalComplexity",
    "inactivity",
  ],
  Portability: ["protocols", "portability", "export", "lockIn", "alternatives"],
  Guarantees: [
    "hardSpendLimit",
    "card",
    "commercial",
    "openSource",
    "regions",
    "residency",
    "sla",
    "security",
    "auth",
  ],
};
const latest = data.catalog.at(-1);
function openPlan(k) {
  a = k;
  b =
    plans[k].alternatives?.[0] ||
    data.plans.find((p) => p.id !== k && p.capability === plans[k].capability)
      ?.id ||
    "gh";
  capability = "All";
  $("compare").click();
  $("left").focus();
}
function compare() {
  const p = plans[a],
    peers = data.plans.filter(
      (z) => capability === "All" || z.capability === capability,
    );
  const listing = (s) => latest.rows.find((y) => y.id === s.listing);
  const item = (s) => canonical(listing(s), latest.sha, s);
  const facts = (
    s,
  ) => h`<section class="inset stack"><div class="spread"><h3>${s.name} · ${s.provider}</h3>${tag(fresh(s.verified) ? "Reviewed" : "STALE")}</div>
 <p>${s.description}</p><p class="note">${s.decision}</p>
 <div class="row mono">${s.refs.map((u, j) => link(u, "Official " + (j + 1)))}${listing(s) ? link(item(s).source, s.listing === "github.com" ? "Provider listing" : "Catalog listing") : "Official supplement"}</div></section>`;
  const edges = relations(p, data.plans);
  put(
    "view",
    h`<div class="bar">${select(
      "capability",
      "Capability",
      ["All", ...new Set(data.plans.map((x) => x.capability))].map((k) => [
        k,
        k,
      ]),
      capability,
    )}
 ${select(
   "left",
   "Inspect",
   peers.map((z) => [z.id, z.name]),
   a,
 )}${select(
   "right",
   "Compare with",
   data.plans.map((s) => [s.id, s.name]),
   b,
 )}${select(
   "lens",
   "Priority",
   Object.keys(dimensions).map((k) => [k, k]),
   lens,
 )}</div>
 <div class="cols"><div class="box stack"><h2>Where do the terms differ?</h2>${facts(p)}${a !== b ? facts(plans[b]) : ""}
 <p class="note">Official review · ${edition}. Missing terms stay unknown. Limits describe offerings. A review does not verify an account or authorize spending.</p>
 <table><thead><tr><th>${lens}</th><th>${p.name}</th><th>${plans[b].name}</th></tr></thead><tbody>
 ${dimensions[lens].map((k) => h`<tr><th>${field(k)}</th>${[p, plans[b]].map((s) => h`<td>${k === "quotas" && s.quotas ? Object.entries(s.quotas).map(([q, n]) => h`<div>${field(q)} · ${num(n)}</div>`) : fmt(s[k])}</td>`)}</tr>`)}
 </tbody></table><button id="export-pair">Export evidence &amp; relations</button></div>
 <div class="box stack"><h2>Service neighborhood</h2>
 <p class="note">Expand a relationship to inspect its source or rule. Recenter on an alternative to explore the next hop.</p>
 ${edges.map(([x, rel, y, type, why, id], j) => h`<details><summary>${x !== p.name ? x + " → " : ""}${rel.replace("_", " ")} · ${y}</summary>${tag(type)}<p class="note">${type === "inferred" ? why : link(why, "Provider source")}</p>${id ? h`<button class="pad" id="hop-${j}">Inspect ${y} →</button>` : ""}</details>`)}
 <details><summary>Canonical record</summary>${dl(Object.entries(item(p)).map(([k, v]) => [field(k), fmt(v)]))}</details></div></div>`,
  );
  $("capability").onchange = (e) => {
    capability = e.target.value;
    const next = data.plans.filter(
      (s) => capability === "All" || s.capability === capability,
    );
    a = next[0].id;
    b = next[1]?.id || b;
    compare();
  };
  $("left").onchange = (e) => {
    a = e.target.value;
    compare();
  };
  $("right").onchange = (e) => {
    b = e.target.value;
    compare();
  };
  $("lens").onchange = (e) => {
    lens = e.target.value;
    compare();
  };
  edges.forEach((entry, j) => {
    if (entry[5]) $("hop-" + j).onclick = () => openPlan(entry[5]);
  });
  $("export-pair").onclick = () =>
    download({ services: [item(p), item(plans[b])], edges }, "comparison");
}
const full = new Map();
let group = "",
  category = "",
  query = "",
  offset = 0,
  record = null,
  only = false;
function catalog() {
  const s = data.catalog[index],
    all = full.get(s.sha),
    changes = s.changes;
  put(
    "view",
    h`<div class="bar">${select(
      "snapshot",
      "Upstream revision",
      data.catalog.map((s, i) => [
        String(i),
        s.date.slice(0, 10) + " · " + s.sha.slice(0, 8),
      ]),
      String(index),
    )}
 ${all ? tag("Full index · SHA-256 matched") : h`<button class="primary" id="load">Load ${num(s.total)} rows from GitHub</button><label>Or verify a local README<input id="file" type="file" accept=".md,.txt"></label>`}</div>
 <div class="stack">
 <div class="band">${stat(num(s.total), "Linked rows")}${stat(Object.keys(s.counts).length, "Categories")}${stat(s.duplicateGroups, "Possible duplicate groups")}${stat(all ? s.total : s.rows.length, "Available in this tab")}</div>
 <p class="note">${link("https://free-for.dev/", "free-for.dev")} · R.I. Pienaar and contributors. Counts cover both providers and services. ${all ? "Destinations are normalized locally." : "Only selected factual references ship offline. Load the pinned README to expand every category. No provider sites are fetched."}</p>
 <details><summary>Revision evidence &amp; changes ${changes ? "· +" + changes.added.length + " / −" + changes.removed.length + " / Δ" + changes.changed.length : "· baseline"}</summary>
 ${dl([
   [
     "Commit",
     link("https://github.com/" + upstream + "/commit/" + s.sha, s.sha),
   ],
   ["README SHA-256", s.sha256],
   ["Non-service or unsupported bullets", s.skipped.join(", ")],
   ["Listing changes", changes ? fmt(changes) : "Earlier history unknown"],
 ])}
 <p class="note">Diff by normalized destination and row content. A listing edit cannot date a contractual change. Only one independently reviewed edition of provider terms exists.</p></details>
 <details><summary>Zoom into the catalog · category sizes</summary>
 <p class="note">Counts include every linked row, independent of your local filters. Share is relative to the largest category. A large group implies neither popularity nor provider independence.</p>
 <div class="scroll list pad">${Object.entries(s.counts)
   .sort((a, b) => b[1] - a[1])
   .map(
     ([n, v]) =>
       h`<button class="item" data-zoom="${n}"><span>${n}</span><span>${v} rows ${meter(v, Math.max(...Object.values(s.counts)))}</span></button>`,
   )}</div></details>
 <div class="bar">${select("category", "Category · full count", [["", "All categories"], ...Object.entries(s.counts).map(([n, v]) => [n, n + " · " + v])], category)}
 <div id="grouping"></div><label>Service or provider<input id="query" type="search" value="${query}" placeholder="Search loaded records"></label>
 ${all ? h`<label class="check"><input id="dups" type="checkbox" ${only ? "checked" : ""}>Repeated destinations only</label>` : ""}</div>
 <div id="records"></div></div>`,
  );
  $("snapshot").onchange = (e) => {
    index = Number(e.target.value);
    offset = 0;
    category = query = group = "";
    record = null;
    only = false;
    catalog();
  };
  const reset = () => {
    offset = 0;
    record = null;
    records(s, all);
  };
  const providers = () => {
    const counts = new Map();
    for (const y of all?.rows || s.rows)
      if (!category || category === y.category)
        counts.set(y.provider, (counts.get(y.provider) || 0) + 1);
    put(
      "grouping",
      select(
        "provider",
        "Provider group · loaded",
        [
          ["", "All groups"],
          ...[...counts]
            .sort((a, b) => b[1] - a[1])
            .map(([n, c]) => [n, n + " · " + c]),
        ],
        group,
      ),
    );
    $("provider").onchange = (e) => {
      group = e.target.value;
      reset();
    };
  };
  providers();
  $("category").onchange = (e) => {
    category = e.target.value;
    group = "";
    providers();
    reset();
  };
  for (const el of document.querySelectorAll("[data-zoom]"))
    el.onclick = () => {
      category = el.dataset.zoom;
      only = false;
      offset = 0;
      record = null;
      group = query = "";
      catalog();
      $("provider").focus();
    };
  $("query").oninput = (e) => {
    query = e.target.value;
    reset();
  };
  if (all)
    $("dups").onchange = (e) => {
      only = e.target.checked;
      reset();
    };
  else {
    const more = async (file) => {
      const btn = $("load");
      btn.disabled = true;
      try {
        if (file?.size > 2000000) throw Error();
        const result = await trace.run("catalog", async (parent) => {
          const resource =
            file ||
            (await read(
              "https://raw.githubusercontent.com/" +
                upstream +
                "/" +
                s.sha +
                "/README.md",
              parent,
            ));
          return verifySource(await resource.arrayBuffer(), s);
        });
        full.set(s.sha, {
          rows: normalized(result.rows),
          duplicates: new Map(result.duplicates),
        });
        if (btn.isConnected) {
          offset = 0;
          record = null;
          catalog();
          $("query").focus();
          notice("Digest matched. Full index ready.");
        }
      } catch {
        notice(
          "Could not verify the selected revision. Offline references retained. Check connectivity, budget or file digest.",
        );
      } finally {
        btn.disabled = false;
      }
    };
    $("load").onclick = () => more();
    $("file").onchange = (e) => {
      if (e.target.files[0]) more(e.target.files[0]);
    };
  }
  records(s, all);
}
function records(s, all) {
  const rows = (all?.rows || s.rows).filter(
    (z) =>
      (!group || z.provider === group) &&
      (!only || all?.duplicates.has(z.id)) &&
      (!category || z.category === category) &&
      [z.name, z.provider, z.id]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const shown = rows.slice(offset, offset + 30);
  record = shown.includes(record) ? record : shown[0];
  const t = record;
  const r = t && canonical(t, s.sha);
  const matched = t ? data.plans.filter((z) => z.listing === t.id) : [];
  put(
    "records",
    h`<div class="cols equal"><div class="box stack">
 <div class="spread"><h3>${num(rows.length)} matches</h3><div class="row">${offset ? h`<button id="back">Previous</button>` : ""}${offset + 30 < rows.length ? h`<button id="next">Next 30</button>` : ""}</div></div>
 <div class="list scroll compactlist" id="catalog-list">${shown.map((y) => h`<button id="rec-${y.line}" class="item" aria-pressed="${y === t}"><span>${y.name}<small>${y.provider}</small></span>→</button>`)}</div>
 </div><section class="box stack">${
   t
     ? h`<p class="tag">Listing · ${t.category}</p><h2 id="listing-title" tabindex="-1">${t.name}</h2>
 ${dl([
   ["Provider group", t.provider + " · inferred from nesting or hostname"],
   ["Destination ID", t.id],
   ["Evidence", link(r.source, "README line " + t.line)],
   ["Terms on this date", "UNKNOWN"],
   [
     "Repeated lines",
     all
       ? all.duplicates.get(t.id)?.join(", ") || "None"
       : "Load full revision",
   ],
 ])}
 ${matched.length ? h`<p class="note">Related offering reviews · ${edition}</p><div class="row">${matched.map((p) => h`<button id="plan-${p.id}">${p.name} →</button>`)}</div>` : ""}
 <button id="single">Export canonical record</button>`
     : h`<p>${all ? "No matching destination." : "No match among the offline references. Load this revision above."}</p>`
 }</section></div>`,
  );
  if (t) $("single").onclick = () => download(r, "record");
  for (const p of matched) $("plan-" + p.id).onclick = () => openPlan(p.id);
  for (const z of shown)
    $("rec-" + z.line).onclick = () => {
      const pos = $("catalog-list").scrollTop;
      record = z;
      records(s, all);
      $("catalog-list").scrollTop = pos;
      if (innerWidth < 881) $("listing-title").focus();
    };
  for (const k of ["back", "next"])
    if ($(k))
      $(k).onclick = () => {
        offset += k === "next" ? 30 : -30;
        records(s, all);
        $("rec-" + record.line).focus();
      };
}
modes([
  ["design", "Design space", design],
  ["compare", "Compare services", compare],
  ["catalog", "Catalog & history", catalog],
]);
if (Object.hasOwn(plans, location.hash.slice(1)))
  openPlan(location.hash.slice(1));
