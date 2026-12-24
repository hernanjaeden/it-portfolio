// Verifies check.mjs passes on the real page and reports the right failure on broken copies.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const run = (base, ...args) => spawnSync(process.execPath, [join(base, "scripts/check.mjs"), ...args], { encoding: "utf8" });
const swap = (from, to) => (html) => {
  if (!html.includes(from)) throw new Error(`fixture text not found: ${from}`);
  return html.replace(from, to);
};
const addBody = (tag) => swap("</main>", `${tag}</main>`);

// [name, edit, file to delete, expected message (null means it must pass), file to edit (index.html unless given),
//  page to check (the edited file unless given; "" checks the whole sitemap)]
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
  ["canonical differs from sitemap", swap('rel="canonical" href="', 'rel="canonical" href="https://x.test/'), null, "should be"],
  ["resume link without file", addBody('<a href="resume.pdf">x</a>'), null, "resume.pdf link and file"],
  ["resume file without link", () => "x", null, "resume.pdf link and file", "resume.pdf", "index.html"],
  ["duplicate id", addBody('<p id="about"></p>'), null, "duplicate id: about"],
  ["label id missing", swap('aria-labelledby="mon-title"', 'aria-labelledby="nope"'), null, "aria-labelledby points to missing id: nope"],
  ["font file missing", swap("archivo.woff2", "nope.woff2"), null, "stylesheet file missing", "styles.css", "index.html"],
  ["writeup page", (h) => h, null, null, "full-disk/index.html"],
  ["writeup canonical points home", swap("full-disk/\">\n</head>", "\">\n</head>"), null, "should be", "full-disk/index.html"],
  ["writeup missing from sitemap", swap("full-disk/</loc>", "other/</loc>"), null, "page not in sitemap", "sitemap.xml", "full-disk/index.html"],
  ["whole site, writeup broken", addBody("<h1>x</h1>"), null, "expected exactly one h1", "full-disk/index.html", ""],
  ["whole site, sitemap reversed", (x) => x.replace(/(<url>[\s\S]*?<\/url>)(\s*)(<url>[\s\S]*?<\/url>)/, "$3$2$1"), null, null, "sitemap.xml", ""],
  ["whole site, listed page missing", swap("full-disk/</loc>", "a/b/</loc>"), null, "page missing", "sitemap.xml", ""],
  ["writeup link to missing homepage id", swap('index.html#skills"', 'index.html#nope"'), null, "index.html#nope has no matching id", "full-disk/index.html"],
  ["whole site, linked page not in sitemap", (x) => x.replace(/<url>\s*<loc>[^<]*full-disk\/<\/loc>[\s\S]*?<\/url>/, ""), null, "page not in sitemap", "sitemap.xml", ""],
  ["folder link", addBody('<a href="full-disk/">x</a>'), null, null],
  ["folder link to missing id", addBody('<a href="full-disk/#nope">x</a>'), null, "full-disk/#nope has no matching id"],
  ["page not named index.html", () => "<h1>x</h1>", null, "page must be named index.html", "extra.html"],
  ["writeup preview image gone", (h) => h, "og.png", "og:image file missing", "full-disk/index.html"],
];

const real = run(root);
if (real.status !== 0) throw new Error(`real page should pass: ${real.stderr}`);
for (const [name, edit, remove, expected, file = "index.html", target = file] of cases) {
  const dir = mkdtempSync(join(tmpdir(), "chk-"));
  try {
    for (const f of ["index.html", "styles.css", "sitemap.xml", "og.png", "assets", "full-disk", "scripts"]) cpSync(join(root, f), join(dir, f), { recursive: true });
    const edited = join(dir, file);
    writeFileSync(edited, edit(existsSync(edited) ? readFileSync(edited, "utf8") : ""));
    if (remove) rmSync(join(dir, remove));
    const { status, stderr } = run(dir, ...(target ? [join(dir, target)] : []));
    const ok = expected === null ? status === 0 : status === 1 && stderr.includes(expected);
    if (!ok) throw new Error(`${name}: exit ${status}, output: ${stderr}`);
  } finally {
    rmSync(dir, { recursive: true });
  }
}
console.log(`check.test: ok (${cases.length} cases)`);
