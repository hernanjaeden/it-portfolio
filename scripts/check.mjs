// Zero-dependency site check. Usage: node scripts/check.mjs [path/to/index.html]
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const indexPath = resolve(process.argv[2] ?? `${root}/index.html`);
const dir = process.argv[2] ? dirname(indexPath) : root;
const html = readFileSync(indexPath, "utf8");
const errors = [];
const fail = (m) => errors.push(m);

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
const ogImage = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
if (!ogImage) fail("og:image missing");
else if (canonical && ogImage.startsWith(canonical) && !existsSync(resolve(dir, ogImage.slice(canonical.length)))) {
  fail(`og:image file missing: ${ogImage}`);
}

const sitemapPath = resolve(dir, "sitemap.xml");
if (!existsSync(sitemapPath)) fail("sitemap.xml missing");
else if (canonical) {
  const loc = readFileSync(sitemapPath, "utf8").match(/<loc>([^<]+)<\/loc>/)?.[1];
  if (loc !== canonical) fail(`sitemap loc (${loc}) != canonical (${canonical})`);
}

const hasButton = /resume\.pdf/.test(html);
if (hasButton !== existsSync(resolve(dir, "resume.pdf"))) {
  fail("resume.pdf link and file must both exist or both be absent");
}

if (errors.length) {
  console.error(errors.map((e) => `FAIL ${e}`).join("\n"));
  process.exit(1);
}
console.log("check: all passed");
