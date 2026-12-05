import { resolve } from "node:path";
const root = resolve(process.argv[2], "packages/machine-core");
const { assemble } = await import(root + "/assembler.ts");
const { execute } = await import(root + "/step.ts");
const program = assemble(
  "MOV R0, 42\nMOV R1, 18\nADD R0, R1\nSTORE [R1], R0\nLOAD R2, [R1]\nHALT",
);
console.log(JSON.stringify({ program, frames: execute(program.words) }));
