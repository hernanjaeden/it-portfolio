// Verifies check.mjs passes on the real page and fails on a broken copy.
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const run = (p) => spawnSync("node", ["scripts/check.mjs", ...(p ? [p] : [])]).status;
if (run() !== 0) throw new Error("real page should pass");
const d = mkdtempSync(join(tmpdir(), "chk-"));
for (const f of ["index.html", "styles.css", "sitemap.xml", "og.png"]) cpSync(f, join(d, f));
const p = join(d, "index.html");
writeFileSync(p, readFileSync(p, "utf8").replace('href="#about"', 'href="#nope"'));
const bad = run(p);
rmSync(d, { recursive: true });
if (bad !== 1) throw new Error("broken copy should exit 1");
console.log("check.test: ok");
