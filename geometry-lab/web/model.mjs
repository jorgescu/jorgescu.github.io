export const modes = {
  mount: "Motor mount",
  pcb: "PCB enclosure",
  bracket: "Mounting bracket",
  bearing: "Bearing housing",
  vent: "Ventilated chassis",
  case: "Electronic enclosure",
  drum: "Drum interlock",
  agent: "Deterministic agent",
  boundary: "Numerical boundary",
  reed: "Reed-8 datapath",
  field: "Square cavity",
};
export const limits = {
  w: [40, 76],
  x: [-12, 12],
  t: [2, 7],
  r: [8, 16],
  turn: [0, 1],
  eps: [0.000001, 0.2],
  z: [-48, 72],
};
export function defaults(kind = "mount") {
  return {
    kind,
    w: kind === "boundary" ? 48.00002 : 56,
    x: 0,
    t: 4,
    r: 13,
    turn: 0,
    eps: 0.0001,
    z: 1,
  };
}
export function validate(p) {
  if (!p || typeof p.kind !== "string" || !Object.hasOwn(modes, p.kind))
    throw Error("Unsupported template");
  if (Object.keys(p).length !== 8) throw Error("Unexpected parameter");
  for (const [k, [lo, hi]] of Object.entries(limits))
    if (
      !Object.hasOwn(p, k) ||
      !Number.isFinite(p[k]) ||
      p[k] < lo ||
      p[k] > hi
    )
      throw Error("Invalid " + k + " (expected " + lo + " … " + hi + ")");
  if (!Number.isInteger(p.turn)) throw Error("Invalid turn");
  return Object.fromEntries(Object.keys(defaults()).map((k) => [k, p[k]]));
}
export const routes = {
  fetch: ["PC", "ROM"],
  decode: ["ROM", "Decode"],
  immediate: ["Decode", "Regs"],
  readReg: ["Decode", "Regs"],
  toAlu: ["Regs", "ALU"],
  toFlags: ["ALU", "Flags"],
  writeback: ["ALU", "Regs"],
  regAddress: ["Regs", "RAM"],
  directAddress: ["Decode", "RAM"],
  ramRead: ["RAM", "Regs"],
  ramWrite: ["Regs", "RAM"],
  testFlag: ["Flags", "PC"],
  branch: ["Decode", "PC"],
};
export function design(p) {
  const { w, x, t, r, kind, turn } = validate(p);
  const parts = [];
  function add(
    id,
    shape,
    px = 0,
    py = 0,
    pz = 0,
    color = "metal",
    group = "Structure",
  ) {
    parts.push({
      id,
      expr: shape + " | move(" + [px, py, pz].join(",") + ")",
      color,
      group,
    });
  }
  const box = (...dims) => "box(" + dims.join(",") + ")";
  const cyl = (a, h) => "cyl(" + a + "," + h + ",segs=32)";
  const ring = (a, b, h) => "pipe(" + [a, b, h].join(",") + ")";
  const walls = (depth, height, cz) => {
    for (const sign of [-1, 1])
      add(
        sign < 0 ? "Left" : "Right",
        box(t, depth, height),
        (sign * (w + t)) / 2,
        0,
        cz,
        "slate",
      );
  };
  let subject = "Carriage",
    span = 48;
  if (kind === "field") {
    add("Domain", box(w, w, t), 0, 0, 0, "blue");
    return { parts };
  }
  if (kind === "reed") {
    for (const [i, id] of [
      "PC",
      "ROM",
      "Decode",
      "Flags",
      "Regs",
      "ALU",
      "RAM",
      "Cache",
    ].entries())
      add(
        id,
        box(19, 13, t),
        ((i % 4) - 1.5) * w * 0.52,
        i < 4 ? 16 : -16,
        0,
        id === "Cache" ? "slate" : "blue",
        "Conceptual blocks",
      );
    return { parts };
  }
  if (kind === "drum") {
    walls(50, 60, 0);
    subject = "Reservoir";
    span = 42;
    add("Back", box(w, 2, 60), 0, 26, 0, "slate");
    add("Floor", box(w, 50, 2), 0, 0, -29);
    const tube = " | rot(90,0,0)";
    add("Reservoir", ring(21, 19, 33) + tube, x, -2, 3, "blue", "Plant");
    add("Drum", ring(18, 16.6, 31) + tube, x, -2, 3, "metal", "Plant");
    add("Motor", cyl(6, 8) + tube, x, 19, 3, "gold", "Requests");
    add("Door", ring(20, 14, 3) + tube, x, -24, 3, "berry", "Plant");
    add("Heater", box(27, 4, 2), x, -7, -22, "gold", "Requests");
    add("Pump", cyl(3, 5), -15, -19, -23, "slate", "Requests");
    add("Inlet", cyl(3, 4), -16, 17, 25, "blue", "Requests");
    add("Level", box(2, 3, 7), x - 19, -12, -13, "gold", "Sensors");
    add("Probe", cyl(1, 6), x + 18, -12, -13, "gold", "Sensors");
    add("Controller", box(31, 8, 2), 0, -18, 27, "blue", "Decision");
  } else if (kind === "boundary") {
    walls(55, 21, 0);
    add(subject, box(48, 34, 14), x, 0, 0, "berry", "Moving insert");
  } else {
    const board = ["pcb", "case", "vent"].includes(kind);
    const rotate = board && turn;
    span = rotate ? 32 : 48;
    const thick = board ? 2 : 6;
    const holes =
      " | cut(cyl(2.3,20,segs=16), at=[(-16,-26,0),(16,-26,0),(-16,26,0),(16,26,0)])";
    add("Base", box(w + 2 * t, 62, t) + holes, 0, 0, -t / 2 - thick / 2);
    walls(58, board ? 18 : 13, (board ? 18 : 13) / 2 - thick / 2);
    subject = board ? "PCB" : "Carriage";
    add(
      subject,
      box(48, board ? 32 : 42, thick) + (rotate ? " | rot(0,0,90)" : ""),
      x,
      0,
      0,
      board ? "blue" : "berry",
      "Moving insert",
    );
    if (board) {
      add("Processor", box(r, r, 3), x, 0, 2.5, "slate", "Moving insert");
      for (let i = -3; i <= 3; i++)
        add(
          "Pin" + (i + 3),
          box(1, 1, 5),
          rotate ? x + i * 3 : x - 20,
          rotate ? -20 : i * 3,
          3.5,
          "gold",
          "Moving insert",
        );
      for (let sign of [-1, 1])
        add(sign > 0 ? "Back" : "Front", box(w, 2, 18), 0, sign * 28, 8);
      if (kind === "vent" || kind === "case")
        add(
          "Lid",
          box(w + 2 * t, 58, t) +
            (kind === "vent"
              ? " | cut(box(3,31,18),at=[(-10,0,0),(0,0,0),(10,0,0)])"
              : ""),
          0,
          0,
          17 + t / 2,
        );
    } else if (kind === "bracket") {
      add(
        "Upright",
        box(42, t, 38) + " | cut(cyl(" + r + ",20,axis=y))",
        x,
        17,
        22,
        "metal",
        "Moving insert",
      );
    } else {
      const insert = (name, shape, h, c) =>
        add(name, shape, x, 0, h, c, "Moving insert");
      insert("Flange", ring(r + 3, r - 3, 4), 5, "metal");
      if (kind === "bearing") {
        insert("Race", ring(r, r - 3, 11), 12.5, "blue");
        insert("Bushing", ring(r - 3, 3, 15), 10.5, "gold");
      } else {
        insert("Motor", cyl(r, 22), 18, "slate");
        for (let i = 0; i < 5; i++)
          insert("Fin" + (i + 1), ring(r + 1.7, r, 1.2), 10 + i * 3.5, "metal");
        insert("Collar", cyl(r - 2, 4), 31, "berry");
        insert("Hub", cyl(5, 2), 34, "metal");
        insert("Shaft", cyl(3, 12), 41, "gold");
      }
    }
  }
  return { parts, subject, span, minimum: kind === "boundary" ? 0 : 2 };
}
