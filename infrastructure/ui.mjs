import data from "./snapshot.mjs";
export { data };
export const plans = Object.fromEntries(data.plans.map((s) => [s.id, s]));
export const $ = (id) => document.getElementById(id);
const escape = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("'", "&#39;");
class Fragment {
  constructor(value) {
    this.value = value;
  }
}
function render(v) {
  return v instanceof Fragment
    ? v.value
    : Array.isArray(v)
      ? v.map(render).join("")
      : escape(v);
}
export function h(parts, ...a) {
  return new Fragment(parts.map((s, i) => s + render(a[i])).join(""));
}
export function put(id, v) {
  const active = document.activeElement;
  const key = $(id).contains(active) ? active.id : null;
  $(id).innerHTML = render(v);
  if (key) $(key)?.focus({ preventScroll: true });
}
export const num = (x) =>
  x == null
    ? "UNKNOWN"
    : x === Infinity
      ? "∞"
      : Number(x).toLocaleString("en", { maximumSignificantDigits: 6 });
export const fmt = (v) =>
  v == null ? "UNKNOWN" : typeof v === "object" ? JSON.stringify(v) : String(v);
export const field = (k) =>
  k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (s) => s.toUpperCase());
export const stat = (value, label) =>
  h`<div class="stat"><b>${value}</b>${label}</div>`;
export function link(url, label) {
  if (
    typeof url !== "string" ||
    !/^https:\/\/|^\/(?!\/)/.test(url) ||
    /\\/.test(url)
  )
    return "UNKNOWN";
  return h`<a href="${url}">${label} →</a>`;
}
export function select(id, label, entries, current) {
  return h`<label>${label}<select id="${id}">${entries.map(([k, val]) => h`<option value="${k}" ${k === current ? "selected" : ""}>${val}</option>`)}</select></label>`;
}
export const dl = (items) =>
  h`<dl>${items.map(([k, v]) => h`<div><dt>${k}</dt><dd>${v ?? "UNKNOWN"}</dd></div>`)}</dl>`;
export function tag(s) {
  return h`<span class="tag ${["OUTSIDE", "DEGRADED", "UNAVAILABLE", "STALE", "failure", "MISMATCH"].includes(s) ? "warn" : ""}">${s}</span>`;
}
export function download(obj, file) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" }),
  );
  a.download = file + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
let timer;
export function notice(s) {
  clearTimeout(timer);
  $("announce").textContent = s;
  timer = setTimeout(() => ($("announce").textContent = ""), 6000);
}
export function modes(items, initial) {
  put(
    "modes",
    items.map(([key, name]) => h`<button id="${key}">${name}</button>`),
  );
  const show = (id) => {
    for (const [k] of items)
      $(k).setAttribute("aria-pressed", String(k === id));
    items.find((x) => x[0] === id)[2]();
  };
  for (const [id] of items) $(id).onclick = () => show(id);
  show(initial || items[0][0]);
}
export function meter(v, max = 1) {
  return h`<svg class="meter" aria-hidden="true" viewBox="0 0 100 6" preserveAspectRatio="none"><rect width="100" height="6"/><rect class="${v > max ? "over" : "fill"}" width="${Math.min(v / max, 1) * 100}" height="6"/><line x1="99.7" x2="99.7" y1="0" y2="6"/></svg>`;
}
let observer;
export function graph(lanes, edges, selected, pick) {
  const el = $("graph");
  put(
    "graph",
    h`<svg aria-hidden="true" id="wires"></svg>${lanes.filter((a) => a.length).map((nodes) => h`<div class="lane">${nodes.map(([id, title, sub]) => h`<button id="node-${id}" aria-pressed="${id === selected}">${title}<small>${sub}</small></button>`)}</div>`)}`,
  );
  for (const [key] of lanes.flat()) $("node-" + key).onclick = () => pick(key);
  observer?.disconnect();
  observer = new ResizeObserver(() => {
    if (!el.isConnected) {
      observer.disconnect();
      return;
    }
    const rect = el.getBoundingClientRect();
    put(
      "wires",
      edges.map(([a, b]) => {
        const u = $("node-" + a).getBoundingClientRect(),
          v = $("node-" + b).getBoundingClientRect();
        let x = u.right - rect.x,
          y = u.y + u.height / 2 - rect.y,
          end = v.left - rect.x,
          z = v.y + v.height / 2 - rect.y,
          m = (x + end) / 2;
        const c = [a, b].includes(selected) ? "#ef93ba" : "#84767c";
        return h`<path d="M ${x} ${y} C ${m} ${y}, ${m} ${z}, ${end} ${z}" stroke="${c}" fill="none" stroke-width="1.5"/><circle cx="${end - 2}" cy="${z}" r="2.7" fill="${c}"/>`;
      }),
    );
  });
  observer.observe(el);
}
