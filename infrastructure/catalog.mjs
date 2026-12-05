export const upstream = "ripienaar/free-for-dev";
export const source = (sha, line) =>
  "https://github.com/" +
  upstream +
  "/blob/" +
  sha +
  "/README.md?plain=1#L" +
  line;
export async function digest(data) {
  const bytes =
    typeof data === "string" ? new TextEncoder().encode(data) : data;
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
}
export const terms = [
  "subcategory",
  "description",
  "capability",
  "protocols",
  "deployment",
  "pricing",
  "paidUSD",
  "freeTierType",
  "quotas",
  "billingUnits",
  "period",
  "overage",
  "hardSpendLimit",
  "card",
  "commercial",
  "openSource",
  "regions",
  "residency",
  "retention",
  "auth",
  "export",
  "portability",
  "sla",
  "lockIn",
  "verified",
  "license",
  "alternatives",
  "inactivity",
  "latency",
  "operationalComplexity",
  "security",
  "availability",
  "persistence",
  "resilience",
];
export function canonical(x, rev, plan) {
  const model = plan?.id;
  return {
    ...Object.fromEntries(terms.map((k) => [k, null])),
    serviceId: model ?? x?.id,
    providerId: plan?.provider.toLowerCase() ?? x?.provider,
    name: x?.name,
    category: x?.category ?? "Official supplement",
    revision: x ? rev : null,
    source: x ? source(rev, x.line) : null,
    verification: "catalog listing only",
    confidence: "terms unknown",
    ...plan,
    ...(plan
      ? {
          verification: "selected official fields only",
          confidence: "documented limits · architecture inferred",
        }
      : {}),
  };
}
// Capture the leading destination only. Secondary prose links are not services.
export function parse(md) {
  const rows = [],
    skipped = [],
    counts = Object.create(null);
  let category, parent;
  for (const [i, l] of md.split(/\r?\n/).entries()) {
    const h = l.match(/^##\s+(.+?)\s*$/);
    if (h) {
      category = h[1];
      counts[category] ??= 0;
      parent = null;
      continue;
    }
    const bullet = l.match(/^(\s*)[*+-]\s+(.+)$/);
    if (!category || !bullet) continue;
    const depth = bullet[1].length,
      m = bullet[2].match(
        /^\*{0,2}\[([^\]]+)\]\s*\(\s*<?(https?:\/\/[^\s)>]+)>?\s*\)/i,
      );
    if (depth <= 2) parent = null;
    let url;
    try {
      url = new URL(m?.[2]);
    } catch {}
    if (!url || url.username || url.password) {
      skipped.push(i + 1);
      continue;
    }
    const domain = url.hostname.replace(/^www\./, "");
    const id = domain + url.pathname.replace(/\/+$/, "");
    const name = m[1].trim().replace(/\*\*/g, "");
    if (depth <= 2 && category === "Major Cloud Providers") parent = domain;
    rows.push({
      id,
      provider: parent || domain,
      name,
      category,
      line: i + 1,
      raw: l.trim(),
    });
    counts[category]++;
  }
  const byId = Object.create(null);
  for (const x of rows) (byId[x.id] ??= []).push(x.line);
  return {
    rows,
    counts,
    skipped,
    duplicates: Object.entries(byId).filter(([, a]) => a.length > 1),
  };
}
export function diff(
  a,
  b,
  key = (x) => x.id,
  value = (x) => x.category + " " + x.raw,
) {
  function index(rows) {
    const map = new Map();
    for (const x of rows) {
      let k = key(x);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(value(x));
    }
    return map;
  }
  const before = index(a),
    after = index(b),
    changes = { added: [], removed: [], changed: [] };
  for (const k of new Set([...before.keys(), ...after.keys()])) {
    if (!before.has(k)) changes.added.push(k);
    else if (!after.has(k)) changes.removed.push(k);
    else if (
      JSON.stringify(before.get(k).sort()) !==
      JSON.stringify(after.get(k).sort())
    )
      changes.changed.push(k);
  }
  return changes;
}
export function planChanges(a, b) {
  const result = diff(
    a,
    b,
    (x) => x.id,
    (x) =>
      JSON.stringify(
        terms.filter((k) => k !== "verified").map((k) => x[k] ?? null),
      ),
  );
  return {
    ...result,
    fields: result.changed.map((id) => [
      id,
      terms.filter(
        (k) =>
          k !== "verified" &&
          JSON.stringify(a.find((x) => x.id === id)[k]) !==
            JSON.stringify(b.find((x) => x.id === id)[k]),
      ),
    ]),
  };
}
export const normalized = (rows) => rows.map(({ raw, ...record }) => record);
export async function verifySource(bytes, meta) {
  if (bytes.byteLength > 2000000 || (await digest(bytes)) !== meta.sha256)
    throw Error("README digest mismatch");
  const data = parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (!data.rows.length) throw Error("No service rows");
  return data;
}
