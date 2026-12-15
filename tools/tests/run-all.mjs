// Runs every database test file in order and fails if any check fails.
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
let failed = false;
for (const f of readdirSync(dir).filter((f) => f.endsWith(".test.mjs")).sort()) {
  try {
    execFileSync(process.execPath, [join(dir, f)], { stdio: "inherit" });
  } catch {
    failed = true;
  }
}
process.exit(failed ? 1 : 0);
