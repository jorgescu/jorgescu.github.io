// SPDX-License-Identifier: GPL-3.0-or-later
export const revision = "5cecae80d791c63d0e9524996b51a3183d6f472c";
export const digest =
  "f95ace5dd0a468431485ab8a61cd46e5ac35e84cc1537cc8cae42f288921596d";
export const url =
  "https://raw.githubusercontent.com/wrong-nebula/forma/" +
  revision +
  "/wasm/forma.wasm";
const enc = new TextEncoder(),
  dec = new TextDecoder();
export async function sha(bytes) {
  if (typeof bytes === "string") bytes = enc.encode(bytes);
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
export async function kernel(bytes) {
  if ((await sha(bytes)) !== digest) throw Error("Forma integrity mismatch");
  const {
    instance: { exports: w },
  } = await WebAssembly.instantiate(bytes, {});
  // Copy results immediately. Any call may grow linear memory or replace the buffer.
  function call(fn, ...args) {
    const owned = [];
    try {
      const values = args.flatMap((x) => {
        if (typeof x !== "string") return x;
        const b = enc.encode(x),
          ptr = w.forma_alloc(b.length);
        owned.push([ptr, b.length]);
        new Uint8Array(w.memory.buffer, ptr, b.length).set(b);
        return [ptr, b.length];
      });
      w["forma_" + fn](...values);
      const bytes = new Uint8Array(
        w.memory.buffer,
        w.forma_result_ptr(),
        w.forma_result_len(),
      ).slice();
      if (w.forma_result_is_err()) throw Error(dec.decode(bytes));
      return dec.decode(bytes);
    } finally {
      for (const a of owned) w.forma_dealloc(...a);
    }
  }
  return {
    spec: () => call("spec", 0, 0),
    memory: () => w.memory.buffer.byteLength,
    session(run) {
      const id = w.forma_session_new();
      try {
        call("session_set_unit", id, "mm");
        return run({
          eval: (code) => {
            const o = JSON.parse(call("session_eval", id, code, 0, 1));
            if (!o.ok) throw Error(o.text);
            return o.text;
          },
          tx: (op, name) => call("session_tx", id, op, name),
          lint: () => call("session_lint", id, 0),
          export: (part, format = "obj") =>
            call("session_export", id, format, part, 0),
        });
      } finally {
        w.forma_session_free(id);
      }
    },
  };
}
