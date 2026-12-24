// Zero-dependency site check. Usage: node scripts/check.mjs [path/to/index.html]; with no path, every page in sitemap.xml
import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];
const locsIn = (file) => [...readFileSync(file, "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

function checkPage(page) {
  const dir = dirname(page);
  const fail = (m) => errors.push(`${relative(process.cwd(), page)}: ${m}`);
  if (!existsSync(page)) return fail("page missing");
  const html = readFileSync(page, "utf8");

  const ids = new Set([...html.matchAll(/\sid=["']([^"']+)["']/g)].map((m) => m[1]));
  for (const [, h] of html.matchAll(/href=["']#([^"']*)["']/g)) {
    if (h && !ids.has(h)) fail(`anchor #${h} has no matching id`);
  }

  for (const [, dq, sq] of html.matchAll(/\s(?:href|src)=(?:"([^"]+)"|'([^']+)')/g)) {
    const u = dq ?? sq;
    if (/^(#|https?:|mailto:|tel:|data:)/.test(u)) continue;
    if (!existsSync(resolve(dir, u.split(/[?#]/)[0]))) fail(`missing local file: ${u}`);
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
  // A page in a subfolder shares the sitemap and preview image one level up.
  const sitemapPath = [dir, dirname(dir)].map((d) => resolve(d, "sitemap.xml")).find((f) => existsSync(f));
  const locs = sitemapPath ? locsIn(sitemapPath) : [];
  if (!sitemapPath) fail("sitemap.xml missing");
  else if (canonical && !locs.includes(canonical)) fail(`sitemap loc (${locs.join(", ")}) != canonical (${canonical})`);

  const ogImage = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  if (!ogImage) fail("og:image missing");
  else if (locs[0] && ogImage.startsWith(locs[0]) && !existsSync(resolve(dirname(sitemapPath), ogImage.slice(locs[0].length)))) {
    fail(`og:image file missing: ${ogImage}`);
  }

  const hasButton = /resume\.pdf/.test(html);
  if (hasButton !== existsSync(resolve(dir, "resume.pdf"))) {
    fail("resume.pdf link and file must both exist or both be absent");
  }
}

if (process.argv[2]) checkPage(resolve(process.argv[2]));
else {
  const home = resolve(root, "index.html");
  const sitemap = resolve(root, "sitemap.xml");
  const locs = existsSync(sitemap) ? locsIn(sitemap) : [];
  checkPage(home);
  for (const loc of locs.slice(1)) checkPage(resolve(root, loc.replace(locs[0], ""), "index.html"));
}

if (errors.length) {
  console.error(errors.map((e) => `FAIL ${e}`).join("\n"));
  process.exit(1);
}
console.log("check: all passed");
