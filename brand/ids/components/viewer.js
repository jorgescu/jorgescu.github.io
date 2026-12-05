// Scoped component rules are also the machine-readable dependency registry.
export const parts = {
  Frame: {
    contract:
      "Container for a single resolution. Supplies inherited ink, font, spacing and surface to both children.",
    css: ".spec {background:var(--ids-surface-raised);color:var(--ids-specimen-ink);font:var(--ids-specimen-size)/1.45 var(--ids-font-interface);padding:var(--ids-specimen-space);border:var(--ids-specimen-rule) solid var(--ids-specimen-edge);container-type:inline-size;overflow-wrap:anywhere}",
  },
  Timeline: {
    contract:
      "Chronos trace, policy and integer tick, 0 ≤ tick < horizon. Inclusive start, exclusive end. Empty intervals indicate idle CPU. Two labeled task lanes. The table below mirrors every interval.",
    css: ".lane,.axis{display:grid;grid-template-columns:2em 1fr;align-items:center;font-family:var(--ids-timeline-number);font-size:.85em;gap:var(--ids-gap-tight)}.lane{margin-top:var(--ids-gap-small)}.track{height:1.12em;background:var(--ids-timeline-track);position:relative}.segment{position:absolute;height:100%;background:var(--ids-schedule-a);box-shadow:inset -1px 0 var(--ids-timeline-track)}.laneB .segment{background:var(--ids-schedule-b)}.cursor{position:absolute;inset-block:-.28em;width:3px;transform:translateX(-50%);background:var(--ids-timeline-cursor);outline:1px solid var(--ids-timeline-outline)}.axis{color:var(--ids-text-secondary);margin-top:var(--ids-gap-small)}.scale{display:flex;justify-content:space-between}",
  },
  Evidence: {
    contract:
      "Policy, job at the selected tick, busy ticks and deadline misses over the entire horizon. Computed from archived simulation output. Read the count with its unit and window.",
    css: ".evidence{border-left:calc(3 * var(--ids-specimen-rule)) solid var(--ids-evidence-rail);padding-left:var(--ids-gap-small);margin-top:var(--ids-gap-group);display:flex;justify-content:space-between;flex-wrap:wrap;gap:var(--ids-gap-small);font-family:var(--ids-font-number);font-size:.85em}.verdict{color:var(--ids-state-completed);transition:color var(--ids-evidence-update)}.verdict.miss{color:var(--ids-schedule-miss)}@container(max-width:22rem){.evidence{display:grid}}@media(prefers-reduced-motion:reduce){.verdict{transition:none}}",
  },
};
export function consumers() {
  const extract = (s) =>
    Array.from(s.matchAll(/var\(--ids-([a-z0-9-]+)\)/g), (m) =>
      m[1].replaceAll("-", "."),
    );
  return Object.fromEntries(
    Object.keys(parts).map((k) => [
      k,
      [...new Set(extract(parts[k].css + " " + parts.Frame.css))],
    ]),
  );
}
export function current(data, tick) {
  return data.segments.find((x) => x.start <= tick && tick < x.end);
}
function field(node, tag, css, text) {
  const el = document.createElement(tag);
  el.className = css;
  if (text !== undefined) el.textContent = text;
  node.append(el);
  return el;
}
export function mount(node, trace, policy) {
  node.replaceChildren();
  const data = trace[policy],
    timeline = field(node, "div", "timeline");
  node.dataset.part = "Frame";
  timeline.dataset.part = "Timeline";
  for (const id of ["A", "B"]) {
    const lane = field(timeline, "div", "lane lane" + id);
    field(lane, "strong", "", id);
    const track = field(lane, "div", "track");
    for (const segment of data.segments.filter((x) => x.id === id)) {
      const block = field(track, "span", "segment");
      block.title =
        id + segment.seq + " · " + segment.start + "–" + segment.end + " ticks";
      block.style.left = (100 * segment.start) / trace.horizon + "%";
      block.style.width =
        (100 * (segment.end - segment.start)) / trace.horizon + "%";
    }
    field(track, "span", "cursor");
  }
  const axis = field(timeline, "div", "axis");
  field(axis, "span", "", "t");
  const scale = field(axis, "div", "scale");
  for (const v of [0, 7, 14, 21, 28, 35]) field(scale, "span", "", v);
  const evidence = field(node, "div", "evidence");
  evidence.dataset.part = "Evidence";
  field(evidence, "strong", "now");
  field(
    evidence,
    "span",
    "verdict" + (data.misses ? " miss" : ""),
    data.misses + " missed / " + trace.horizon + " ticks",
  );
}
export function seek(node, trace, policy, tick) {
  const job = current(trace[policy], tick);
  for (const cursor of node.querySelectorAll(".cursor"))
    cursor.style.left = (tick * 100) / trace.horizon + "%";
  node.querySelector(".now").textContent =
    "t=" + tick + " · " + (job ? job.id + job.seq + " running" : "Idle");
}
