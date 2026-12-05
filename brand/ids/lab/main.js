import config from "../generated/catalog.js";
import {
  layers,
  graph,
  resolve,
  prop,
  contrast,
  checkPairs,
  reachable,
} from "../core.js";
import { parts, seek, mount } from "../components/viewer.js";
import release from "./release.js";
import { model } from "./vision.js";
import runs from "./evidence/runs.js";
import audits from "./evidence/audits.js";
const { tokens: T, trace, version, uses, mappings, decisions } = config;
const $ = (id) => document.getElementById(id);
const all = (sel) => Array.from(document.querySelectorAll(sel));
function el(tag, txt, cls) {
  const n = document.createElement(tag);
  if (txt != null) n.textContent = txt;
  if (cls) n.className = cls;
  return n;
}
function table(headers, rows) {
  const t = el("table"),
    h = el("tr");
  headers.forEach((name) => {
    const th = el("th", name);
    th.scope = "col";
    h.append(th);
  });
  t.append(h);
  for (const cells of rows) {
    const tr = el("tr");
    cells.forEach((x) => tr.append(el("td", x)));
    t.append(tr);
  }
  return t;
}
const anchor = (name, url) => {
  const a = el("a", name + " ↗");
  a.href = url;
  return a;
};
const views = [$("original"), $("candidate")];
const link = (path) => release.root + "/" + path;
$("spec").href = link("DESIGN.md");
$("version").textContent = version;
$("study").href = link("docs/case-study.md");
$("trace").href = trace.url;
const baseline = resolve(T).values,
  makeGraph = (x) => graph(T, x, uses, mappings);
const standard = makeGraph({});
const labels = {
  primitives: "Primitive",
  semantic: "Semantic",
  components: "Component",
  domain: "Domain",
};
const targets = {
  "Page palette": ["Adapter", "generated/portfolio.css"],
  "Lane palette": ["Adapter", "generated/chronos.css"],
  "Lab controls": ["Region", "lab/style.css"],
  Workspace: ["Interface", "lab/main.js"],
  "Trace viewer": ["Interface", "components/viewer.js"],
  "Design Lab": ["Project", "index.html"],
  "Editorial pages": ["Interface", "adapters/mappings.json"],
  Workbench: ["Interface", "adapters/mappings.json"],
  Portfolio: ["Project", "adapters/mappings.json"],
  "Chronos Lab": ["Project", "adapters/mappings.json"],
};
const level = (k) =>
  T[k]
    ? "0" + layers.indexOf(T[k].layer) + " · " + labels[T[k].layer]
    : targets[k]?.[0] || "Region";
const file = (k) =>
  T[k]
    ? "tokens/" + T[k].layer + ".json"
    : targets[k]?.[1] || "components/viewer.js";
const say = (txt) => ($("status").textContent = txt);
let selected = "accent.brand",
  page = "tokens",
  edits = {},
  edges = standard,
  mobile = false,
  timer,
  solution = resolve(T);
const value = (k) => solution.values[k] || "Unresolved";
function dot(k) {
  const color = T[k]?.type === "color" && solution.values[k];
  const span = el("span", color ? "" : !T[k] ? "↗" : T[k].type[0], "dot");
  span.setAttribute("aria-hidden", "true");
  if (color) span.style.background = color;
  return span;
}
function browse() {
  const query = $("search").value.toLowerCase().trim();
  const matches = Object.keys(T).filter(
    (k) =>
      (!$("layer").value || $("layer").value === T[k].layer) &&
      (k + " " + value(k)).toLowerCase().includes(query),
  );
  const idx = $("index"),
    y = idx.scrollTop;
  idx.replaceChildren();
  $("count").textContent = matches.length + " / " + Object.keys(T).length;
  for (const group of ["semantic", "components", "domain", "primitives"]) {
    const rows = matches.filter((k) => T[k].layer === group);
    if (!rows.length) continue;
    idx.append(el("div", level(rows[0]), "group"));
    for (const k of rows) {
      const b = el("button", null, "idx");
      if (selected === k) b.setAttribute("aria-current", "true");
      b.append(dot(k), k + (Object.hasOwn(edits, k) ? " *" : ""));
      b.onclick = () => {
        $("toggle").setAttribute("aria-expanded", "false");
        select(k, true);
      };
      idx.append(b);
    }
  }
  if (!matches.length) idx.append(el("p", "No matches. Try another layer."));
  idx.scrollTop = y;
}
$("search").oninput = $("layer").onchange = () => {
  browse();
  $("index").scrollTop = 0;
};
$("toggle").onclick = () => {
  const b = $("toggle");
  b.setAttribute("aria-expanded", b.getAttribute("aria-expanded") !== "true");
};
function chip(k) {
  const b = el("button", k);
  b.onclick = () => {
    if ($("info").open) $("info").close();
    openPage("tokens");
    select(k, true);
  };
  return b;
}
function sources() {
  const k = selected,
    t = T[k],
    details = $("details"),
    decision = t && decisions[t.decision];
  details.replaceChildren(
    el("h2", k),
    el("p", "IDS " + version + " · " + release.revision),
    anchor(file(k), link(file(k))),
  );
  if (t) {
    details.append(
      el(
        "p",
        "Source " +
          t.value +
          " → " +
          baseline[k] +
          ". Sandbox " +
          value(k) +
          ".",
      ),
      anchor(t.decision, decision.source),
      el("p", decision.problem + " " + decision.rule + " " + decision.limit),
    );
  } else if (parts[k]) details.append(el("p", parts[k].contract));
  details.append(
    anchor("Verification", link("tests")),
    el(
      "p",
      "Alias and CSS inputs are detected. Region edges include inherited and conditional rules. Interface membership and adapter mappings are declared. The external projects are not edited here. Their current deployment is unverified by this graph.",
    ),
  );
  const incident = edges.filter((e) => e.from === k || e.to === k);
  details.append(
    table(
      ["Source", "Consumer", "Evidence"],
      incident.map((e) => [e.from, e.to, e.kind]),
    ),
  );
  const chain = reachable(edges, [k]).slice(1);
  details.append(el("h3", "Reachable consumers · " + chain.length));
  const list = el("div", null, "chips");
  chain.forEach((x) => list.append(chip(x)));
  details.append(list);
  $("info").showModal();
}
$("origin").onclick = sources;
$("info").setAttribute("aria-label", "Sources and impact");
function draw() {
  if (page !== "tokens") return;
  const canvas = $("wires"),
    bounds = canvas.getBoundingClientRect(),
    pivot = $("selected").firstElementChild;
  if (!pivot) return;
  canvas.replaceChildren();
  function wire(src, to) {
    const a = src.getBoundingClientRect(),
      b = to.getBoundingClientRect();
    const x = a.right - bounds.left,
      z = b.left - bounds.left,
      m = (x + z) / 2,
      y = a.top + a.height / 2 - bounds.top,
      t = b.top + b.height / 2 - bounds.top;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute(
      "d",
      x <= z
        ? "M" +
            x +
            "," +
            y +
            " C" +
            m +
            " " +
            y +
            " " +
            m +
            " " +
            t +
            " " +
            z +
            " " +
            t
        : "M" + z + "," + y + "h-9 V" + t + "h9",
    );
    canvas.append(path);
  }
  all("#inputs .node").forEach((n) => wire(n, pivot));
  all("#outputs .node").forEach((n) => wire(pivot, n));
}
new ResizeObserver(draw).observe($("graph"));
function column(id, keys) {
  const box = $(id);
  box.replaceChildren();
  if (!keys.length)
    box.append(
      el("span", id === "inputs" ? "Literal / root" : "No mapped use", "empty"),
    );
  for (const k of keys.slice(0, 4)) {
    const b = el("button", null, "node"),
      name = el("span", k);
    if (id === "selected")
      name.append(el("small", T[k] ? value(k) : "Inspect source"));
    b.append(dot(k), name);
    b.onclick = id === "selected" ? sources : () => select(k, true);
    box.append(b);
  }
  if (keys.length > 4) {
    const more = el("button", "+" + (keys.length - 4) + " more", "sub");
    more.onclick = () => {
      sources();
      const row = el("div", null, "chips");
      keys.forEach((k) => row.append(chip(k)));
      $("details").prepend(row);
    };
    box.append(more);
  }
}
function select(k, focus = false) {
  selected = k;
  browse();
  $("level").textContent = level(k);
  column("selected", [k]);
  column(
    "inputs",
    edges.filter((e) => e.to === k).map((e) => e.from),
  );
  column(
    "outputs",
    edges.filter((e) => e.from === k).map((e) => e.to),
  );
  $("edit").hidden = !T[k];
  if (T[k]) {
    const t = T[k],
      v = solution.values[k] || baseline[k];
    $("val").value = edits[k] ?? v;
    $("swatch").hidden = t.type !== "color";
    if (t.type === "color") $("swatch").value = v;
    $("restore").disabled = !Object.hasOwn(edits, k);
    $("format").className = solution.errors[k] ? "bad" : "meta";
    $("format").textContent =
      solution.errors[k] ||
      {
        color: "#RRGGBB",
        font: "Font list",
        duration: "0–500ms",
        length: "0–48px or 0–3rem",
        opacity: "0–1",
      }[t.type] + " or {alias}";
  }
  draw();
  if (focus) $("selected").firstElementChild.focus();
}
$("edit").onsubmit = (e) => {
  e.preventDefault();
  edits[selected] = $("val").value.trim();
  update();
};
$("swatch").onchange = (e) => {
  edits[selected] = e.target.value.toUpperCase();
  update();
};
$("restore").onclick = () => {
  delete edits[selected];
  update();
  $("val").focus();
};
$("remove").onclick = () => {
  edits[selected] = null;
  update();
};
$("reset").onclick = () => {
  mobile = false;
  edits = {};
  $("vision").value = "";
  $("gray").checked = false;
  update();
};
$("scenario").onchange = (e) => {
  const action = e.target.value;
  const preset = {
    "New brand": { "accent.brand": "#55AFFF" },
    "Denser layout": {
      "gap.small": "4px",
      "gap.group": "6px",
      "gap.panel": "8px",
    },
    "Smaller type": { "size.body": "12px" },
    "No borders": { "border.width": "0px" },
    "Higher contrast": {
      "text.primary": "#FFFFFF",
      "text.secondary": "#ECECEC",
      "surface.raised": "#000000",
      "border.default": "#EEEEEE",
    },
    "No transitions": {
      "p.fast": "0ms",
      "p.travel": "0ms",
      "evidence.update": "0ms",
    },
    "Remove brand": { "accent.brand": null },
  };
  if (action === "Mobile width") mobile = !mobile;
  else if (preset[action]) {
    Object.assign(edits, preset[action]);
    selected = Object.keys(preset[action])[0];
  }
  e.target.value = "";
  update();
};
$("export").onclick = () => {
  const payload = {
    version,
    revision: release.revision,
    edits,
    mobile,
    vision: $("vision").value,
    grayscale: $("gray").checked,
    policy: $("policy").value,
    tick: +$("time").value,
    issues: solution.issues,
  };
  const a = el("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
  );
  a.download = "ids-experiment.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
function update() {
  solution = resolve(T, edits);
  edges = makeGraph(edits).filter(
    (e) => e.kind !== "alias" || Object.hasOwn(T, e.from),
  );
  const candidate = $("candidate");
  for (const [k, v] of Object.entries(baseline)) {
    const val = solution.values[k] ?? v;
    candidate.style.setProperty(
      prop(k),
      T[k].type === "color" ? model(val, $("vision").value) : val,
    );
  }
  candidate.classList.toggle("mobile", mobile);
  candidate.classList.toggle("gray", $("gray").checked);
  $("fallback").textContent = solution.issues.length
    ? "· unresolved values use original"
    : "";
  select(selected);
  const changed = Object.keys(T).filter(
    (k) => baseline[k] !== solution.values[k],
  );
  const affected = reachable(
    [...edges, ...standard],
    Object.keys(edits),
  ).filter((k) => !T[k]);
  const pairs = checkPairs(solution.values),
    failed = pairs.filter((x) => !x.pass);
  const issues = [
    ...solution.issues,
    ...failed.map(
      (p) =>
        p.a +
        " against " +
        p.b +
        " · " +
        (p.ratio?.toFixed(2) ?? "unresolved") +
        " / " +
        p.min,
    ),
  ];
  if (parseFloat(getComputedStyle(candidate).fontSize) < 16)
    issues.push("Specimen type below 16px. Secondary labels shrink with it.");
  if (parseFloat(getComputedStyle(candidate).borderLeftWidth) === 0)
    issues.push("Frame and evidence boundaries removed. Check grouping.");
  if (
    candidate.scrollWidth > candidate.clientWidth + 1 &&
    candidate.clientWidth
  )
    issues.push("Specimen overflows its container.");
  const summary =
    ($("vision").value ? $("vision").value + " · " : "") +
    Object.keys(edits).length +
    " edits · " +
    changed.length +
    " changed values · " +
    issues.length +
    " flags" +
    (mobile ? " · 320px cap" : "") +
    ($("gray").checked ? " · grayscale" : "");
  $("delta").textContent = summary;
  $("delta").className = issues.length ? "bad" : "";
  $("effects").replaceChildren(
    ...issues.map((x) => el("p", x, "bad")),
    el(
      "p",
      "Potential impact across original and experimental paths: " +
        (affected.join(", ") || "no mapped consumers") +
        ". Only view B changes. Lab controls and external projects stay pinned. Conditional styles may be inactive. Literal overrides detach aliases. Layout and grayscale filters do not change token values.",
    ),
  );
  if (changed.length)
    $("effects").append(
      table(
        ["Token", "A", "B"],
        changed.map((k) => [k, baseline[k], value(k)]),
      ),
    );
  if (issues.length) $("changes").open = true;
  $("pairs").textContent =
    pairs.length + " checked pairs · " + failed.length + " flagged";
  $("pairlist").replaceChildren(
    table(
      ["Ink / surface", "Ratio", "Minimum", "Result"],
      pairs.map((p) => [
        p.a + " / " + p.b,
        p.ratio?.toFixed(3) ?? "—",
        p.min,
        p.pass ? "Pass" : "Flag",
      ]),
    ),
  );
  measure();
  if (Object.keys(edits).length && !affected.includes("Trace viewer"))
    $("delta").textContent += " · no trace consumer";
  say($("delta").textContent);
}
function move() {
  const tick = +$("time").value;
  $("tick").textContent = tick + (tick === 1 ? " tick" : " ticks");
  views.forEach((n) => seek(n, trace, $("policy").value, tick));
  if (page === "anatomy") inspect();
}
function stop() {
  clearInterval(timer);
  timer = null;
  $("play").textContent = "Play";
}
$("play").onclick = () => {
  if (timer) {
    stop();
    return;
  }
  if (+$("time").value === 34) $("rewind").click();
  $("play").textContent = "Pause";
  timer = setInterval(() => {
    const t = +$("time").value + 1;
    $("time").value = t;
    move();
    if (t >= 34) stop();
  }, 650);
};
document.onvisibilitychange = () => {
  if (document.hidden) stop();
};
$("rewind").onclick = () => {
  stop();
  $("time").value = 0;
  move();
};
$("time").oninput = () => {
  stop();
  move();
};
function renderTrace() {
  stop();
  const policy = $("policy").value,
    segments = trace[policy].segments;
  views.forEach((n) => mount(n, trace, policy));
  $("intervals").replaceChildren(
    table(
      ["Job", "Start (ticks)", "End (ticks)"],
      segments.map((s) => [s.id + s.seq, s.start, s.end]),
    ),
  );
  region();
  move();
}
$("policy").onchange = () => {
  renderTrace();
  measure();
};
function samples(n) {
  return [n, ...n.querySelectorAll("*")].filter(
    (x) => x.closest("[data-part]").dataset.part === $("part").value,
  );
}
function region() {
  const k = $("part").value;
  $("elements").replaceChildren(
    ...samples(views[0]).map(
      (x, i) =>
        new Option(
          i + " · " + (x.classList[0] || x.tagName) + " " + (x.title || ""),
          i,
        ),
    ),
  );
  $("contract").textContent =
    parts[k].contract +
    " This region is read-only. Use the shared policy, playback buttons and arrow keys on the tick slider.";
  $("deps").replaceChildren(...uses[k].map(chip));
  inspect();
}
function inspect() {
  all(".marked").forEach((x) => x.classList.remove("marked"));
  if (page !== "anatomy") return;
  const picked = views.map((n) => samples(n)[+$("elements").value]);
  const rows = [
    "display",
    "font-family",
    "font-size",
    "color",
    "background-color",
    "padding",
    "gap",
    "border-left",
    "transition-duration",
    "width",
    "height",
  ].map((k) => [
    k,
    ...picked.map((e) => getComputedStyle(e).getPropertyValue(k)),
  ]);
  rows.push(
    ["Element", ...picked.map((e) => e.tagName.toLowerCase())],
    ["Role attribute", ...picked.map((e) => e.getAttribute("role") || "none")],
    ["Tab index", ...picked.map((e) => e.tabIndex)],
  );
  $("styles").replaceChildren(table(["Computed", "A", "B"], rows));
  picked.forEach((x) => x.classList.add("marked"));
}
views.forEach(
  (n) =>
    (n.onclick = (e) => {
      if (page !== "anatomy") return;
      $("part").value = e.target.closest("[data-part]").dataset.part;
      region();
      $("elements").value = samples(n).indexOf(e.target);
      inspect();
    }),
);
$("part").onchange = region;
$("elements").onchange = inspect;
for (const id of ["fg", "bg"]) {
  $(id).append(
    ...Object.keys(T)
      .filter((k) => T[k].type === "color")
      .sort()
      .map((k) => new Option(k, k)),
  );
  $(id).onchange = measure;
}
$("fg").value = "accent.brand";
$("bg").value = "surface.canvas";
$("vision").onchange = $("gray").onchange = update;
const motion = matchMedia("(prefers-reduced-motion:reduce)");
motion.onchange = measure;
function measure() {
  inspect();
  if (page !== "audit") return;
  const a = solution.values[$("fg").value],
    b = solution.values[$("bg").value];
  const r = a && b ? contrast(a, b) : null;
  $("ratio").textContent = r
    ? r.toFixed(3) +
      ":1 · normal text " +
      (r >= 4.5 ? "passes" : "fails") +
      " · large text / essential graphics " +
      (r >= 3 ? "pass" : "fail")
    : "Unresolved pair";
  const controls = all("button,input,select,a,summary").filter((x) =>
    x.checkVisibility ? x.checkVisibility() : x.offsetWidth,
  );
  const small = controls.filter(
    (x) =>
      Math.min(
        x.getBoundingClientRect().width,
        x.getBoundingClientRect().height,
      ) < 24,
  );
  const labels = all(
    "#candidate .lane strong, #candidate .verdict, #candidate .now",
  );
  const missing =
    4 - labels.filter((x) => x.textContent.trim() && x.offsetHeight).length;
  $("checks").textContent =
    small.length +
    "/" +
    controls.length +
    " visible targets under 24 × 24 CSS px before exceptions. " +
    small.map((x) => x.id || x.textContent).join(", ") +
    " Reduced motion " +
    (motion.matches ? "requested" : "off") +
    " · computed verdict transition " +
    getComputedStyle($("candidate").querySelector(".verdict"))
      .transitionDuration +
    ". " +
    missing +
    " missing text cues among lanes, job and miss count. Check cue readability, focus order, clipping and unregistered states manually.";
}
document.addEventListener(
  "toggle",
  () => {
    if (page === "audit") measure();
  },
  true,
);
let focusLog = [];
document.addEventListener("focusin", ({ target: x }) => {
  if (page === "audit" && x.matches(":focus-visible")) {
    focusLog = [
      ...focusLog.slice(-4),
      x.getAttribute("aria-label") || x.id || x.textContent.trim().slice(0, 22),
    ];
    $("keyboard").textContent = "Visible focus path · " + focusLog.join(" → ");
  }
});
window.addEventListener("resize", measure);
$("audits").replaceChildren(...audits.map((x) => el("p", x)));
if (!audits.length) $("audits").textContent = "No audit recorded.";
function diff() {
  if (!runs.length) {
    $("report").textContent = "No comparison has been recorded.";
    return;
  }
  for (const run of runs) {
    const section = el("details");
    section.open = true;
    section.append(
      el("summary", run.title),
      el("p", run.environment),
      el("p", "Baseline " + run.before + " · Candidate " + run.after),
      el("p", run.change),
      el("p", run.pixels + " changed pixels · " + run.layout),
    );
    const row = el("div", null, "shots");
    for (const key of ["Baseline", "Candidate", "Difference"]) {
      const img = el("img");
      img.alt = key + " · " + run.title;
      img.loading = "lazy";
      img.src = "./lab/evidence/" + run.id + key + ".png";
      const link = anchor(key, img.src);
      link.append(img);
      row.append(link);
    }
    section.append(row);
    $("report").append(section);
  }
}
function openPage(name) {
  page = name;
  all("#nav button").forEach((b) => {
    const on = b.dataset.page === page;
    b.setAttribute("aria-pressed", on);
    $(b.dataset.page).hidden = !on;
  });
  $("shelf").hidden = page !== "tokens";
  $("sandbox").hidden = page === "diff";
  $("sandbox").classList.toggle("inspect", page === "anatomy");
  stop();
  measure();
  draw();
}
all("#nav button").forEach((b) => (b.onclick = () => openPage(b.dataset.page)));
renderTrace();
update();
diff();
