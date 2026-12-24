// Zero-dependency site check. Usage: node scripts/check.mjs [path/to/index.html]; with no path, every page in sitemap.xml or linked from one
import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];
const checked = new Set();
const linked = new Set();
const idsIn = (html) => [...html.matchAll(/\sid=["']([^"']+)["']/g)].map((m) => m[1]);
const locsIn = (file) => [...readFileSync(file, "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

// The homepage URL is the prefix of every other one, so it is the shortest whatever the order.
const homeOf = (locs) => locs.reduce((a, b) => (b.length < a.length ? b : a), locs[0] ?? "");

function siteRootOf(dir) {
  if (existsSync(resolve(dir, "sitemap.xml"))) return dir;
  return dirname(dir) === dir ? null : siteRootOf(dirname(dir));
}

function checkStyles(file, fail) {
  for (const [, u] of readFileSync(file, "utf8").matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
    if (/^(#|https?:|data:)/.test(u)) continue;
    if (!existsSync(resolve(dirname(file), u.trim().split(/[?#]/)[0]))) fail(`stylesheet file missing: ${u}`);
  }
}

function checkPage(page) {
  checked.add(page);
  const dir = dirname(page);
  const fail = (m) => errors.push(`${relative(process.cwd(), page)}: ${m}`);
  if (!existsSync(page)) return fail("page missing");
  // Page URLs are folder URLs, so any other filename cannot be matched to its sitemap entry.
  if (basename(page) !== "index.html") return fail("page must be named index.html in its own folder");
  const html = readFileSync(page, "utf8");

  const idList = idsIn(html);
  const ids = new Set(idList);
  for (const id of ids) {
    if (idList.indexOf(id) !== idList.lastIndexOf(id)) fail(`duplicate id: ${id}`);
  }
  for (const [, attr, value] of html.matchAll(/\s(aria-labelledby|aria-describedby)=["']([^"']+)["']/g)) {
    for (const id of value.trim().split(/\s+/)) {
      if (!ids.has(id)) fail(`${attr} points to missing id: ${id}`);
    }
  }
  for (const [, h] of html.matchAll(/href=["']#([^"']*)["']/g)) {
    if (h && !ids.has(h)) fail(`anchor #${h} has no matching id`);
  }

  for (const [, dq, sq] of html.matchAll(/\s(?:href|src)=(?:"([^"]+)"|'([^']+)')/g)) {
    const u = dq ?? sq;
    if (/^(#|https?:|mailto:|tel:|data:)/.test(u)) continue;
    const path = resolve(dir, u.split(/[?#]/)[0]);
    const file = existsSync(path) && statSync(path).isDirectory() ? resolve(path, "index.html") : path;
    if (!existsSync(file)) fail(`missing local file: ${u}`);
    else if (file.endsWith(".css")) checkStyles(file, fail);
    else if (file.endsWith(".html")) {
      linked.add(file);
      const id = u.split("#")[1];
      if (id && !idsIn(readFileSync(file, "utf8")).includes(id)) fail(`link ${u} has no matching id`);
    }
  }

  const h1 = (html.match(/<h1[\s>]/g) ?? []).length;
  if (h1 !== 1) fail(`expected exactly one h1, found ${h1}`);

  for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
    for (const a of ["alt", "width", "height"]) {
      if (!new RegExp(`\\s${a}=`).test(tag)) fail(`img missing ${a}: ${tag}`);
    }
  }

  const body = html.replace(/<script[\s\S]*?<\/script>/g, "");
  for (const re of [/\[/, /your-/i, /20XX/i, /TODO/, /lorem ipsum/i]) {
    if (re.test(body)) fail(`placeholder text matches ${re}`);
  }

  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  if (!canonical) fail("canonical link missing");
  const siteRoot = siteRootOf(dir);
  const locs = siteRoot ? locsIn(resolve(siteRoot, "sitemap.xml")) : [];
  const home = homeOf(locs);
  if (!siteRoot) fail("sitemap.xml missing");
  else {
    const folder = relative(siteRoot, dir).split(sep).join("/");
    const url = home + (folder && `${folder}/`);
    if (!locs.includes(url)) fail(`page not in sitemap: ${url}`);
    if (canonical && canonical !== url) fail(`canonical (${canonical}) should be ${url}`);
  }

  const ogImage = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  if (!ogImage) fail("og:image missing");
  else if (home && ogImage.startsWith(home) && !existsSync(resolve(siteRoot, ogImage.slice(home.length)))) {
    fail(`og:image file missing: ${ogImage}`);
  }

  const hasButton = /resume\.pdf/.test(html);
  if (hasButton !== existsSync(resolve(dir, "resume.pdf"))) {
    fail("resume.pdf link and file must both exist or both be absent");
  }
}

if (process.argv[2]) checkPage(resolve(process.argv[2]));
else {
  const sitemap = resolve(root, "sitemap.xml");
  const locs = existsSync(sitemap) ? locsIn(sitemap) : [];
  const home = homeOf(locs);
  checkPage(resolve(root, "index.html"));
  for (const loc of locs) {
    if (loc === home) continue;
    if (loc.startsWith(home)) checkPage(resolve(root, loc.slice(home.length), "index.html"));
    else errors.push(`sitemap.xml: ${loc} is outside ${home}`);
  }
  // A Set visits entries added while it is being looped over, so pages linked from linked pages are covered too.
  for (const page of linked) if (!checked.has(page)) checkPage(page);
}

if (errors.length) {
  console.error(errors.map((e) => `FAIL ${e}`).join("\n"));
  process.exit(1);
}
console.log("check: all passed");
