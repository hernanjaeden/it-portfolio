// Verifies check.mjs passes on the real page and reports the right failure on broken copies.
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const run = (...args) => spawnSync(process.execPath, [join(root, "scripts/check.mjs"), ...args], { encoding: "utf8" });
const swap = (from, to) => (html) => {
  if (!html.includes(from)) throw new Error(`fixture text not found: ${from}`);
  return html.replace(from, to);
};
const addBody = (tag) => swap("</main>", `${tag}</main>`);

// [name, page edit, file to delete, expected message (null means it must pass), page (index.html unless given)]
const cases = [
  ["valid image", addBody('<img src="og.png" alt="x" width="1" height="1">'), null, null],
  ["image without alt", addBody('<img src="og.png" width="1" height="1">'), null, "img missing alt"],
  ["image without width", addBody('<img src="og.png" alt="x" height="1">'), null, "img missing width"],
  ["image without height", addBody('<img src="og.png" alt="x" width="1">'), null, "img missing height"],
  ["single-quoted anchor", addBody("<p id='q'></p><a href='#q'>x</a>"), null, null],
  ["broken single-quoted anchor", addBody("<a href='#nope'>x</a>"), null, "anchor #nope"],
  ["your- placeholder", addBody("<p>Your-Name</p>"), null, "/your-/i"],
  ["year placeholder", addBody("<p>20xx</p>"), null, "/20XX/i"],
  ["TODO left in", addBody("<p>TODO</p>"), null, "/TODO/"],
  ["lorem ipsum left in", addBody("<p>Lorem Ipsum</p>"), null, "/lorem ipsum/i"],
  ["broken anchor", swap('href="#about"', 'href="#nope"'), null, "anchor #nope"],
  ["missing local file", addBody("<a href='nope.html'>x</a>"), null, "missing local file: nope.html"],
  ["second h1", addBody("<h1>x</h1>"), null, "expected exactly one h1"],
  ["placeholder in title", swap("<title>", "<title>[Your Name] "), null, "placeholder text"],
  ["no canonical", swap('rel="canonical"', 'rel="x"'), null, "canonical link missing"],
  ["no og:image", swap('property="og:image"', 'property="x"'), null, "og:image missing"],
  ["og:image file gone", (h) => h, "og.png", "og:image file missing"],
  ["sitemap gone", (h) => h, "sitemap.xml", "sitemap.xml missing"],
  ["canonical differs from sitemap", swap('rel="canonical" href="', 'rel="canonical" href="https://x.test/'), null, "sitemap loc"],
  ["resume link without file", addBody('<a href="resume.pdf">x</a>'), null, "resume.pdf link and file"],
  ["writeup page", (h) => h, null, null, "full-disk/index.html"],
  ["writeup missing from sitemap", swap("full-disk/\">\n</head>", "other/\">\n</head>"), null, "sitemap loc", "full-disk/index.html"],
  ["writeup preview image gone", (h) => h, "og.png", "og:image file missing", "full-disk/index.html"],
];

const real = run();
if (real.status !== 0) throw new Error(`real page should pass: ${real.stderr}`);
for (const [name, edit, remove, expected, file = "index.html"] of cases) {
  const dir = mkdtempSync(join(tmpdir(), "chk-"));
  try {
    for (const f of ["index.html", "styles.css", "sitemap.xml", "og.png", "assets", "full-disk"]) cpSync(join(root, f), join(dir, f), { recursive: true });
    const page = join(dir, file);
    writeFileSync(page, edit(readFileSync(page, "utf8")));
    if (remove) rmSync(join(dir, remove));
    const { status, stderr } = run(page);
    const ok = expected === null ? status === 0 : status === 1 && stderr.includes(expected);
    if (!ok) throw new Error(`${name}: exit ${status}, output: ${stderr}`);
  } finally {
    rmSync(dir, { recursive: true });
  }
}
console.log(`check.test: ok (${cases.length} cases)`);
