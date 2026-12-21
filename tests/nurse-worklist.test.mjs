import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const result = spawnSync("npx", ["--yes", "tsx", "tests/nurse-worklist.check.ts"], {
  cwd: root,
  encoding: "utf8",
  shell: true,
});

if (result.status !== 0) {
  console.error(result.stdout);
  console.error(result.stderr);
  process.exit(result.status || 1);
}

assert.match(`${result.stdout || ""}${result.stderr || ""}`, /nurse-worklist-ok/);
console.log("nurse-worklist.test.mjs ok");
