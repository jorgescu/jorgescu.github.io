export const minus = (a, b) => a.map((v, i) => v - b[i]);
export const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
export const cross = ([x, y, z], [a, b, c]) => [
  y * c - z * b,
  z * a - x * c,
  x * b - y * a,
];
export function mesh(obj) {
  const v = [],
    f = [],
    normals = [],
    edges = new Map();
  for (const line of obj.trim().split("\n")) {
    const [tag, ...nums] = line.trim().split(/\s+/);
    if (tag === "v") {
      if (nums.length !== 3 || !nums.every((x) => Number.isFinite(+x)))
        throw Error("Malformed vertex");
      v.push(nums.map(Number));
    }
    if (tag === "f") f.push(nums.map((n) => Number(n) - 1));
  }
  if (!f.length || v.length > 12000 || f.length > 24000)
    throw Error("Mesh limits");
  const parent = v.map((_, i) => i);
  function root(i) {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  }
  let volume = 0,
    degenerate = 0;
  for (const face of f) {
    if (face.length < 3 || face.some((i) => !Number.isInteger(i) || !v[i]))
      throw Error("Malformed face");
    let n = [0, 0, 0];
    const a = v[face[0]];
    face.forEach((i, h) => {
      const j = face[(h + 1) % face.length],
        key = [Math.min(i, j), Math.max(i, j)].join(",");
      parent[root(j)] = root(i);
      const e = edges.get(key) || [0, 0];
      e[0]++;
      e[1] += i < j ? 1 : -1;
      edges.set(key, e);
      const c = cross(minus(v[i], a), minus(v[j], a));
      n = n.map((x, k) => x + c[k]);
    });
    const len = Math.hypot(...n);
    if (len < 1e-10) degenerate++;
    volume += dot(a, n) / 6;
    normals.push(n.map((x) => (len ? x / len : 0)));
  }
  const badEdges = [...edges.values()].filter(
    ([count, balance]) => count !== 2 || balance !== 0,
  ).length;
  const bounds = [Math.min, Math.max].map((fn) =>
    [0, 1, 2].map((j) => fn(...v.map((p) => p[j]))),
  );
  const components = new Set(parent.map((_, i) => root(i))).size;
  return {
    v,
    f,
    normals,
    stats: {
      bounds,
      size: minus(bounds[1], bounds[0]),
      vertices: v.length,
      edges: edges.size,
      faces: f.length,
      volume,
      badEdges,
      degenerate,
      components,
    },
  };
}
// Pair edge crossings within a convex or triangulated face. Half-open Z test.
export function contours(part, z) {
  const lines = [];
  let ambiguous = false;
  for (const face of part.f) {
    const pts = [];
    face.forEach((idx, j) => {
      const a = part.v[idx],
        b = part.v[face[(j + 1) % face.length]];
      if (Math.abs(a[2] - z) <= 1e-6) ambiguous = true;
      if (a[2] > z === b[2] > z) return;
      const t = (z - a[2]) / (b[2] - a[2]);
      pts.push(a.map((x, i) => x + t * (b[i] - x)));
    });
    if (pts.length === 2) lines.push(pts);
    if (pts.length > 2) ambiguous = true;
  }
  return { lines, ambiguous };
}
