# Jaeden Hernan — IT Portfolio

A plain HTML + CSS portfolio. No build step, no JavaScript, no dependencies.

Files: `index.html`, `full-disk/` (writeup), `styles.css`, `og.png`, `robots.txt`, `sitemap.xml`; font, favicon and screenshots in `assets/`; checks in `scripts/`.

The Archivo font is self-hosted under the SIL Open Font License (`assets/fonts/OFL.txt`). Category icons are from [Lucide](https://lucide.dev) (ISC, some from Feather under MIT; `assets/LICENSE-lucide.txt`). The network map and project diagrams are inline SVG.

## Preview locally

Open `index.html` in a browser, or serve the folder:

```bash
python -m http.server 8000   # then visit http://localhost:8000
```

## Checks

```bash
node scripts/check.mjs        # anchors, local files, one h1, img attrs, placeholders, SEO tags, sitemap
node scripts/check.test.mjs   # confirms the check fails on a broken copy
```

Node stdlib only; exit code 0 on pass.

## Deploy

All options are free and serve the folder as-is.

**GitHub Pages**
1. Push this folder to a GitHub repo.
2. Settings → Pages → Source: "Deploy from a branch", branch `master`, folder `/ (root)`.
3. Site appears at `https://<username>.github.io/<repo>/`.

**Netlify** — drag the folder onto app.netlify.com/drop, or connect the repo with no build command and publish directory `.`.

**Cloudflare Pages** — connect the repo, framework preset "None", build command empty, output directory `/`.

**Any web host** — upload `index.html`, `styles.css`, `og.png`, `robots.txt`, `sitemap.xml` and the `assets` and `full-disk` folders to the web root.

## Accessibility notes

Semantic landmarks, skip link, visible focus styles, one `h1` with ordered headings, AA-contrast colours, 44px tap targets, and `prefers-reduced-motion` respected. The home server map and the monitoring chart have text descriptions; decorative diagrams are hidden from screen readers. Animations follow scrolling and are off when reduced motion is set.
