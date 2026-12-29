#!/usr/bin/env node
/**
 * build.js — generates the static site from data/data.json.
 *
 *   node build.js
 *
 * Outputs (repo root):
 *   index.html                 the Work page: statement, reel, and one grid of
 *                              every project — case studies, quick-look pieces
 *                              and the logo wall — with filters. Also holds
 *                              the About card. This is the site's entry.
 *   project-<slug>.html        one per case study
 *   logos.html                 the logo wall (when it has logos)
 *   testbench.html             tools & software experiments (toggleable)
 *   404.html                   what visitors see at an address that doesn't exist
 *   sitemap.xml, robots.txt    the list of pages for search engines
 *   home.html, work.html, archive.html, motion.html, design.html,
 *   archive-motion.html, archive-design.html
 *                              redirects, so every older link still lands
 *
 * No dependencies — plain Node. The previous (editorial) design and its
 * generator are kept at the git tag `v2-live`; the data file is unchanged
 * in shape, so that version still builds from it.
 */

const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const d = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "data.json"), "utf8"));
const { site, about } = d;
const sections = d.sections;
const work = sections.work;
const filters = d.filters || [];
const testbench = d.testbench || { enabled: false, items: [] };
if (!sections.testbench)
  sections.testbench = { label: "Test Bench", desc: "After Effects Extensions / Software Experiments", heading: "Test Bench", blurb: "" };

// Stylesheet and script links carry a fingerprint of the file's contents, so
// a browser can never pair a freshly built page with an older cached copy.
const stamp = (file) =>
  `${file}?v=${require("crypto").createHash("md5").update(fs.readFileSync(path.join(ROOT, file))).digest("hex").slice(0, 8)}`;

const WORK_PAGE = "index.html";
const LOGOS_PAGE = "logos.html";

// ---------- helpers ----------

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const pad = (n) => String(n).padStart(2, "0");

// "&" and *word* render in the accent color; "|" forces a line break
const accent = (s) =>
  esc(s)
    .replace(/&amp;/g, "<span>&amp;</span>")
    .replace(/\*([^*]+)\*/g, "<span>$1</span>")
    .replace(/\s*\|\s*/g, "<br>");

// the line under a headline is plain text, so its "|" becomes a real line break
const lines = (s) => String(s || "").replace(/\s*\|\s*/g, "\n");

const mailto = `mailto:${site.email}?subject=${encodeURIComponent(site.emailSubject || "")}`;
const ytThumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
// Pixel size of an image, read from the file's own header (PNG, JPEG, WebP),
// so every <img> can carry width and height and the page doesn't jump as
// pictures arrive. Anything it can't read simply goes without.
const sizes = new Map();
function dims(src) {
  if (!src || /^https?:/.test(src)) return "";
  if (!sizes.has(src)) {
    let wh = null;
    try { wh = readSize(fs.readFileSync(path.join(ROOT, src))); } catch (e) {}
    sizes.set(src, wh ? ` width="${wh[0]}" height="${wh[1]}"` : "");
  }
  return sizes.get(src);
}
// width over height; anything unreadable is treated as an ordinary landscape
const ratio = (src) => { const m = dims(src).match(/\d+/g); return m ? m[0] / m[1] : 1.6; };

// Smaller copies for smaller screens live in assets/img/sizes, named after the
// picture, a fingerprint of its contents, and their width:
//   hero.1a2b3c4d.800.webp
// The browser picks the lightest one that stays sharp. Replace a picture and
// its old copies stop matching, so a stale one can never show; without copies
// the picture itself is used.
const SIZES_DIR = path.join(ROOT, "assets", "img", "sizes");
const copies = fs.existsSync(SIZES_DIR) ? fs.readdirSync(SIZES_DIR) : [];
const PAGE = "(min-width:1616px) 1560px, 100vw";
const spanSizes = (part) => `(max-width:620px) 100vw, (min-width:1616px) ${Math.round(part * 1560)}px, ${Math.round(part * 100)}vw`;
const srcsets = new Map();
function srcset(src) {
  if (!src || /^https?:/.test(src)) return "";
  if (!srcsets.has(src)) {
    let set = "";
    try {
      const mark = require("crypto").createHash("md5").update(fs.readFileSync(path.join(ROOT, src))).digest("hex").slice(0, 8);
      const stem = `${path.basename(src).replace(/\.\w+$/, "")}.${mark}.`;
      const found = copies.filter((f) => f.startsWith(stem)).map((f) => [+f.slice(stem.length).split(".")[0], f]).sort((a, b) => a[0] - b[0]);
      const own = (dims(src).match(/\d+/) || [])[0];
      if (found.length && own) set = [...found.map(([w, f]) => `assets/img/sizes/${f} ${w}w`), `${src} ${own}w`].join(", ");
    } catch (e) {}
    srcsets.set(src, set);
  }
  return srcsets.get(src);
}
// everything an <img> needs after its src: width, height and the lighter copies
const fit = (src, sizes) => dims(src) + (srcset(src) ? ` srcset="${esc(srcset(src))}" sizes="${esc(sizes)}"` : "");

function readSize(b) {
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    const kind = b.toString("latin1", 12, 16);
    if (kind === "VP8X") return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    if (kind === "VP8L") { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >>> 14) & 0x3fff) + 1]; }
    if (kind === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  }
  if (b.readUInt16BE(0) === 0xffd8) {
    for (let i = 2; i < b.length - 9; ) {
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}
const listed = (names) => new Intl.ListFormat("en").format(names);
const jsonScript = (obj) => JSON.stringify(obj).replace(/</g, "\\u003c");
const item = (obj) => esc(JSON.stringify(obj));

const hasFilter = (key) => filters.some((f) => f.key === key);
const tagsOf = (x) => (x.tags || []).filter(hasFilter);
const label = (key) => (filters.find((f) => f.key === key) || {}).label || key;
const workHref = (key) => (key ? `${WORK_PAGE}?filter=${encodeURIComponent(key)}` : WORK_PAGE);

const cases = d.caseStudies.filter((p) => !p.hidden);
const arch = d.archive.filter((a) => !a.hidden);
const bench = testbench.enabled ? testbench.items || [] : [];

// The logo wall is one project on the Work grid that opens a page of marks.
// Pieces a logo links to are reached through the wall, so they give up their
// own box on the grid.
const logos = d.logos && d.logos.enabled !== false && (d.logos.items || []).length ? d.logos : null;
const viaWall = new Set(logos ? logos.items.map((l) => l.link).filter(Boolean) : []);
const gridArch = arch.filter((a) => !viaWall.has(a.id));

// a mark is drawn as a mask, so one file takes the page's ink colour in light
// and dark alike (SVG, or any image with transparency). The image is set inline rather than
// through a CSS variable: a url() inside a variable resolves from the
// stylesheet's folder, which would point at the wrong place.
const mark = (l, withColor) =>
  `<span class="mark" style="-webkit-mask-image:url('${esc(l.mono)}');mask-image:url('${esc(l.mono)}')" role="img" aria-label="${esc(l.name)}"></span>${
    withColor && l.color ? `<img class="full" src="${esc(l.color)}"${dims(l.color)} alt="" loading="lazy">` : ""
  }`;

// ---------- shared shell ----------

// link previews: apps only show a picture given as a full address, and most
// can't read WebP, so each page points at a 1200 × 630 JPG in assets/img/share
// (named after the project's slug). A project without one falls back to its
// own image; other pages use the home picture.
const SITE_URL = (site.url || "").replace(/\/+$/, "");
const pageUrl = (page) => `${SITE_URL}/${page === WORK_PAGE ? "" : page}`;
function shareImage(name, fallback) {
  const file = `assets/img/share/${name}.jpg`;
  if (fs.existsSync(path.join(ROOT, file))) return { src: file, sized: true };
  return fallback ? { src: fallback } : shareImage("home", site.reelPoster);
}

// what search engines are told about who made the work
const person = {
  "@type": "Person",
  name: site.name,
  jobTitle: site.role,
  url: pageUrl(WORK_PAGE),
  image: `${SITE_URL}/${about.portrait}`,
  sameAs: site.social.map((s) => s.url),
};

function head({ title, description, page, share = shareImage("home", site.reelPoster), data }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${page ? `<link rel="canonical" href="${esc(pageUrl(page))}">` : `<meta name="robots" content="noindex">
<base href="/">`}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.name)}">
${page ? `<meta property="og:url" content="${esc(pageUrl(page))}">
` : ""}<meta property="og:image" content="${esc(`${SITE_URL}/${share.src}`)}">
${share.sized ? `<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
` : ""}<meta name="twitter:card" content="summary_large_image">
${data ? `<script type="application/ld+json">${jsonScript({ "@context": "https://schema.org", ...data })}</script>
` : ""}<link rel="icon" href="assets/img/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${stamp("assets/css/style.css")}">
</head>
<body>
<div class="page">`;
}

function nav(active) {
  const link = (href, text, key) => `<a class="pill${active === key ? " on" : ""}" href="${href}"${active === key ? ' aria-current="page"' : ""}>${text}</a>`;
  return `<header class="bar">
  <a href="${WORK_PAGE}"><b>${esc(site.name)}<i>.</i></b></a>
  <nav class="pills" aria-label="Main">
    ${link(WORK_PAGE, esc(work.label || "Work"), "work")}
    ${testbench.enabled ? link("testbench.html", esc(sections.testbench.label), "testbench") : ""}
    ${link(`${WORK_PAGE}#about`, "About", "about")}
    <a class="pill cta" href="${mailto}">Let's talk &nearr;</a>
  </nav>
</header>`;
}

function footer() {
  const socials = site.social
    .map((s) => `<a class="pill" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`)
    .join("");
  return `<section class="grid">
  <div class="box foot rise">
    <h2>Let's connect and create <span>something.</span></h2>
    <div class="acts"><a class="pill cta" href="${mailto}">Email me &nearr;</a>${socials}</div>
  </div>
  <div class="base mono"><span>&copy; ${new Date().getFullYear()} ${esc(site.name)}</span><span>${esc(site.email)}</span><span>Charlotte, NC</span></div>
</section>
</div>
<dialog class="look" aria-labelledby="look-title"><header><strong id="look-title"></strong><a class="pill" target="_blank" rel="noopener" hidden>Full size &nearr;</a><button class="pill on" type="button">Close &#10005;</button></header><div class="stack"></div></dialog>
<script src="${stamp("assets/js/site.js")}"></script>
</body>
</html>`;
}

// ---------- work page ----------

const meta = (x, extra) => [...new Set([extra, ...tagsOf(x).map(label)])].filter(Boolean).map(esc).join(" &middot; ");

const tileSizes = (size) => (size === "small" || size === "tall" ? "(max-width:900px) 50vw, 25vw" : size === "full" ? PAGE : "(max-width:900px) 100vw, 50vw");
// touch screens never hover, so they get an empty picture instead of the hover one
const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

const caseCard = (p, size) => `<a class="card" href="project-${esc(p.slug)}.html" data-kind="case" data-size="${esc(size)}" data-tags="${esc(tagsOf(p).join(" "))}">
  <div class="im"><img src="${esc(p.thumb)}"${fit(p.thumb, tileSizes(size))} alt="" loading="lazy">${p.thumbHover ? `<picture><source media="(hover:none)" srcset="${BLANK}"><img class="hov" src="${esc(p.thumbHover)}"${fit(p.thumbHover, tileSizes(size))} alt="" loading="lazy"></picture>` : ""}</div>
  <span class="kind mono">Case study</span>
  <div class="cap"><strong>${esc(p.title)}</strong><span class="mono">${esc(p.client)} &middot; ${esc(p.discipline)}</span></div></a>`;

// a piece is labelled Video or Stills by what it holds; "kind" in the data
// overrides that (animated images, say)
const popupImages = (a) => (a.images || []).map((src) => (loopFor(src) ? { src, loop: loopFor(src) } : src));
const kindOf = (a) => a.kind || (a.video ? "Video" : "Stills");
const pieceCard = (a, size) => `<button type="button" class="card piece" data-kind="piece" data-size="${esc(size)}" data-tags="${esc(tagsOf(a).join(" "))}" data-item="${item({ title: a.title, video: a.video, images: popupImages(a) })}">
  <span class="im"><img src="${esc(a.thumb)}"${fit(a.thumb, tileSizes(size))} alt="" loading="lazy">${loopFor(a.thumb) ? `<video class="hov" src="${esc(loopFor(a.thumb))}" muted loop playsinline preload="none" aria-hidden="true" tabindex="-1"></video>` : ""}</span>
  <span class="kind mono">${a.video ? "&#9654; " : ""}${esc(kindOf(a))}</span>
  <span class="cap"><strong>${esc(a.title)}</strong><span class="mono">${meta(a, kindOf(a))}</span></span></button>`;

// a 3 × 3 sheet of marks: the first three logos sit whole in the middle row,
// the rest fill the cut-off rows above and below (repeating if there are few)
const wallCard = (size) => `<a class="card wall" href="${LOGOS_PAGE}" data-kind="logos" data-size="${esc(size)}" data-tags="${esc(tagsOf(logos).join(" "))}">
  <div class="marks">${[3, 4, 5, 0, 1, 2, 6, 7, 8]
    .map((n) => logos.items[n % logos.items.length])
    .map((l) => `<span>${mark(l)}</span>`)
    .join("")}</div>
  <span class="kind mono">${pad(logos.items.length)} logos</span>
  <div class="cap"><strong>${esc(logos.title)}</strong></div></a>`;

// Order and size come from the CMS (Work Grid tab): data.workOrder lists item
// ids, and each item may carry its own "size". Until an order is saved, the
// same starter rhythm the CMS seeds is used: a case study, then a couple of
// smaller pieces. Auto size = Large for case studies and the logo wall,
// Small for quick looks; the grid's dense flow packs whatever results.
function workSequence() {
  const tagged = [
    ...cases.map((x) => ({ kind: "case", item: x })),
    ...gridArch.map((x) => ({ kind: "piece", item: x })),
    ...(logos ? [{ kind: "logos", item: logos }] : []),
  ];
  let ordered;
  if (Array.isArray(d.workOrder) && d.workOrder.length) {
    const byId = new Map(tagged.filter((x) => x.item.id).map((x) => [x.item.id, x]));
    ordered = d.workOrder.map((id) => byId.get(id)).filter(Boolean);
    tagged.forEach((x) => { if (!ordered.includes(x)) ordered.push(x); });
  } else {
    ordered = [];
    const cs = tagged.filter((x) => x.kind === "case");
    const ps = tagged.filter((x) => x.kind === "piece");
    if (logos) ps.splice(Math.min(2, ps.length), 0, { kind: "logos", item: logos });
    const per = cs.length ? Math.max(1, Math.floor(ps.length / cs.length)) : 0;
    cs.forEach((c) => { ordered.push(c); ordered.push(...ps.splice(0, per)); });
    ordered.push(...ps);
  }
  return ordered.map((x) =>
    x.kind === "logos" ? wallCard(x.item.size || "large")
    : x.kind === "case" ? caseCard(x.item, x.item.size || "large")
    : pieceCard(x.item, x.item.size || "small")
  );
}

function buildWork() {
  const all = [...cases, ...gridArch, ...(logos ? [logos] : [])];
  const count = (k) => all.filter((x) => tagsOf(x).includes(k)).length;
  const nCases = cases.length;
  const fp = (k, name, n, on) => `<button type="button" class="fp" data-f="${esc(k)}" aria-pressed="${!!on}">${esc(name)}<sup>${pad(n)}</sup></button>`;
  const pills = [fp("all", "All", all.length, true)];
  if (nCases && nCases < all.length) pills.push(fp("cases", "Case studies", nCases));
  filters.filter((f) => count(f.key)).forEach((f) => pills.push(fp(f.key, f.label, count(f.key))));

  // each filter can bring its own header text; blank falls back to the page's own
  const views = { all: { heading: accent(work.heading || work.label), blurb: lines(work.blurb) } };
  filters.forEach((f) => { if (f.heading) views[f.key] = { heading: accent(f.heading), blurb: lines(f.blurb) }; });

  const reel = site.reelVideo && (work.showReel || filters.some((f) => f.showReel));
  const full = reel ? "" : " full";
  const tool = bench[0];
  const benchCard = tool
    ? `<a class="box tri dark rise" href="testbench.html" style="flex-direction:row;align-items:stretch"><div style="flex:1;display:flex;flex-direction:column;justify-content:space-between"><div><span class="mono">${esc(sections.testbench.label)}</span><h3 style="margin-top:10px">${esc(tool.name)}${bench.length > 1 ? ` + ${bench.length - 1} more tool${bench.length > 2 ? "s" : ""}` : ""}</h3><p style="margin-top:8px">${esc(sections.testbench.desc)}</p></div><span class="mono">Open the bench &rarr;</span></div>${
        (tool.images || [])[0] ? `<div class="shot" style="flex:1.2;align-self:center"><img src="${esc(tool.images[0])}"${fit(tool.images[0], "360px")} alt="" loading="lazy"></div>` : ""
      }</a>`
    : "";

  return `${head({ title: site.title, description: site.tagline, page: WORK_PAGE, data: { "@type": "WebSite", name: site.name, url: pageUrl(WORK_PAGE), author: person } })}
${nav("work")}
<main>
<script type="application/json" data-views>${jsonScript(views)}</script>
<div class="grid">
  <section class="box state${full}"><div><h1 class="big">${views.all.heading}</h1><p class="quip">${esc(views.all.blurb)}</p></div>
    <p class="intro">${esc(site.tagline)}</p></section>
  <div class="label filters${full}" id="work"><h2>${esc(work.label || "Work")}</h2><div class="fpills" role="group" aria-label="Filter projects">${pills.join("")}</div></div>
  ${
    reel
      ? `<div class="side solo"><button type="button" class="box reel" data-item="${item({ title: "Motion reel", video: site.reelVideo })}" aria-label="Play the motion reel"><img src="${esc(site.reelPoster || ytThumb(site.reelVideo))}"${fit(site.reelPoster, "(max-width:900px) 100vw, 33vw")} alt=""><span class="chip"><i>&#9654;</i> Play the motion reel</span></button></div>`
      : ""
  }
</div>
<div class="workwrap"><div class="work" data-work>
  ${workSequence().join("\n  ")}
</div></div>
<section class="grid">
  <div class="label" id="about"><h2>About</h2><span class="mono">Charlotte, NC</span></div>
  <div class="box tri about rise${benchCard ? "" : " wide"}"><div class="ph"><img src="${esc(about.portrait)}"${fit(about.portrait, "(max-width:620px) 100vw, 330px")} alt="Portrait of ${esc(site.name)}" loading="lazy"></div><div class="tx"><p>${esc(about.intro)}</p><a class="pill cta" href="${mailto}" style="align-self:flex-start">Email me &nearr;</a></div></div>
  ${benchCard}
</section>
</main>
${footer()}`;
}

// ---------- logo wall ----------

function buildLogos() {
  const target = (id) => arch.find((a) => a.id === id) || cases.find((c) => c.id === id || c.slug === id);
  const tile = (l) => {
    const t = l.link && target(l.link);
    const inner = `<span class="art">${mark(l, true)}</span><span class="nm mono"><span>${esc(l.name)}</span>${t ? "<b>View project &nearr;</b>" : ""}</span>`;
    const cls = `logo rise${l.color ? " has-full" : ""}`;
    if (t && t.slug) return `<a class="${cls}" href="project-${esc(t.slug)}.html">${inner}</a>`;
    if (t) return `<button type="button" class="${cls}" data-item="${item({ title: t.title, video: t.video, images: popupImages(t) })}">${inner}</button>`;
    return `<div class="${cls}">${inner}</div>`;
  };
  return `${head({ title: `${logos.title} — ${site.name}`, description: `${logos.title} by ${site.name}, including ${listed(logos.items.map((l) => l.name))}.`, page: LOGOS_PAGE })}
${nav("work")}
<main>
<div class="grid">
  <section class="box wallhead"><div><a class="mono backlink" href="${WORK_PAGE}#work" data-back-work style="display:block;margin-bottom:18px">&larr; Back to work</a><h1>${esc(logos.title)}</h1></div><p>${esc(logos.intro || "")}</p></section>
</div>
<div class="wall-grid">
  ${logos.items.map(tile).join("\n  ")}
</div>
</main>
${footer()}`;
}

// ---------- test bench ----------

function buildTestbench() {
  const tb = sections.testbench;
  const items = testbench.items || [];
  const entries = items
    .map((t, i) => {
      const shots = (t.images && t.images.length ? t.images : [t.image]).filter(Boolean);
      const payload = item({ title: t.name, images: shots });
      const shot = (src, n) => `<button type="button" class="shot" data-item="${payload}" data-index="${n}" aria-label="View ${esc(t.name)} screenshot ${n + 1} of ${shots.length}"><img src="${esc(src)}"${fit(src, n ? "(max-width:900px) 50vw, 32vw" : "(max-width:900px) 100vw, 65vw")} alt="${esc(t.name)} screenshot ${n + 1}" loading="lazy"></button>`;
      // no link yet → no button at all
      const action =
        t.link && t.link.url
          ? t.link.type === "download"
            ? `<a class="pill cta" href="${esc(t.link.url)}" download>Get this &darr;</a>`
            : `<a class="pill cta" href="${esc(t.link.url)}" target="_blank" rel="noopener">Try it &nearr;</a>`
          : "";
      return `<article class="bench rise">
  <div class="box info"><span class="num mono">${pad(i + 1)}</span><h2>${esc(t.name)}</h2><p>${esc(t.blurb || "")}</p>${action}</div>
  <div class="shots">${shots.length ? shot(shots[0], 0) : ""}${
        shots.length > 1 ? `<div class="thumbs">${shots.slice(1).map((s, n) => shot(s, n + 1)).join("")}</div>` : ""
      }</div>
</article>`;
    })
    .join("\n");

  return `${head({ title: `${tb.label} — ${site.name}`, description: `After Effects extensions and software experiments by ${site.name}${items.length ? `, including ${listed(items.map((t) => t.name))}` : ""}.`, page: "testbench.html" })}
${nav("testbench")}
<main>
<div class="grid">
  <section class="box wallhead"><div><h1 class="big">${accent(tb.heading || tb.label)}</h1></div><p>${esc(tb.blurb || tb.desc || "")}</p></section>
  ${items.length ? entries : `<p class="box empty">Tools are being loaded onto the bench &mdash; check back soon.</p>`}
</div>
</main>
${footer()}`;
}

// ---------- case study pages ----------

// An animation is a short silent video with a still beside it: name.mp4 next
// to name.webp. Pick the still in the CMS and the page plays the video.
const loopFor = (src) => {
  const mp4 = String(src || "").replace(/\.\w+$/, ".mp4");
  return mp4 !== src && fs.existsSync(path.join(ROOT, mp4)) ? mp4 : "";
};
// site.js swaps the browser's own controls for a pause button and plays the
// loop only while it is on screen (never for reduced-motion visitors)
const loopTag = (src, alt) =>
  `<div class="loop"><video src="${esc(loopFor(src))}" poster="${esc(src)}"${dims(src)} aria-label="${esc(alt)}" muted loop playsinline controls preload="none"></video></div>`;

// an image with a larger copy beside it (name-full.webp next to name.webp)
// links to that copy, so pages stay light and the detail is one click away
const fullSize = (src) => {
  const big = src.replace(/(\.\w+)$/, "-full$1");
  return big !== src && fs.existsSync(path.join(ROOT, big)) ? big : "";
};

// A run of images is laid out in rows of like shapes, so no picture sits in an
// empty box beside a taller one. Very wide pieces get a row each; ordinary
// landscapes go one large, then in pairs; tall ones stand three or four
// abreast. Within a row each width follows the picture's shape, which makes
// every height equal without cropping.
function mediaRows(run) {
  const groups = [];
  run.forEach((b) => {
    const r = ratio(b.src);
    const shape = r > 2.6 ? "strip" : r > 1.25 ? "wide" : r > 0.8 ? "square" : "tall";
    const open = shape !== "strip" && groups.find((g) => g.shape === shape);
    if (open) open.items.push(b); else groups.push({ shape, items: [b] });
  });
  const rows = [];
  groups.forEach(({ shape, items }) => {
    const add = (list) => list.length && rows.push({ shape, items: list });
    if (shape === "wide") {
      const rest = items.length === 2 ? items : (add(items.slice(0, 1)), items.slice(1));
      for (let i = 0; i < rest.length; i += 2) add(rest.slice(i, i + 2));
    } else {
      const most = shape === "tall" ? 4 : 3;
      let left = items.slice();
      while (left.length) {
        // 6 tall pieces read better as 3 + 3 than 4 + 2
        const n = left.length <= most ? left.length : left.length - most === 2 || (left.length % most && left.length % (most - 1) === 0) ? most - 1 : most;
        add(left.splice(0, n));
      }
    }
  });
  return rows;
}

// A picture that leads nowhere else opens larger in the pop-up viewer. It is a
// plain link to the image file, so it still works if the script does not run.
const lightbox = (href, title, alt, pic, big) =>
  `<a class="zoom" href="${esc(href)}" data-box="${esc(title)}"${big ? ` data-full="${esc(big)}"` : ""} aria-label="${esc(alt)}, view larger">${pic}</a>`;

function rowHtml({ shape, items }, p) {
  const total = items.reduce((n, b) => n + ratio(b.src), 0);
  // one or two tall pieces alone would tower over the window, so cap them
  const cap = shape === "tall" && items.length < 3 ? ` style="max-width:${Math.round(total * 720 + (items.length - 1) * 10)}px"` : "";
  const figures = items.map((b) => {
    const text = b.alt || b.caption || p.title;
    const part = ratio(b.src) / total;
    const sizes = shape === "tall" ? spanSizes(part).replace("620px) 100vw", "620px) 50vw") : spanSizes(part);
    const pic = loopFor(b.src) ? loopTag(b.src, text) : `<img src="${esc(b.src)}"${fit(b.src, sizes)} alt="${esc(text)}" loading="lazy">`;
    const big = fullSize(b.src);
    // a long strip is no bigger in the viewer than on the page: it links straight
    // to its full-size original, where other pictures offer that inside the viewer
    const linked = big && shape === "strip" ? `<a class="zoom" href="${esc(big)}" target="_blank" rel="noopener" aria-label="${esc(text)}, open full size">${pic}<span class="mono">Full size &nearr;</span></a>` : loopFor(b.src) ? pic : lightbox(b.src, b.caption || p.title, text, pic, big);
    return `<figure class="media rise" style="flex-grow:${ratio(b.src).toFixed(3)}">${linked}${b.caption ? `<figcaption class="mono">${esc(b.caption)}</figcaption>` : ""}</figure>`;
  });
  return `<div class="row ${shape}"${cap}>${figures.join("")}</div>`;
}

// text sections become cards, images rows, and videos run the full width
function projectBlocks(p) {
  const out = [];
  let run = [];
  const flush = () => { mediaRows(run).forEach((row) => out.push(rowHtml(row, p))); run = []; };
  for (const b of p.blocks || []) {
    if (b.type === "image" && b.src) { run.push(b); continue; }
    flush();
    if (b.type === "text") {
      out.push(`<section class="box text rise"><h2 class="mono">${esc(b.heading)}</h2><div>${(b.body || []).map((t) => `<p>${esc(t)}</p>`).join("")}</div></section>`);
    } else if (b.type === "video" && b.id) {
      out.push(`<figure class="media m12 rise"><div class="vid"><button type="button" data-video="${esc(b.id)}" aria-label="Play: ${esc(b.caption || p.title)}"><img src="https://i.ytimg.com/vi/${esc(b.id)}/maxresdefault.jpg" alt="" loading="lazy" onload="if(this.naturalWidth<=120)this.src='${esc(ytThumb(b.id))}'"><i>&#9654;</i></button></div>${b.caption ? `<figcaption class="mono">${esc(b.caption)}</figcaption>` : ""}</figure>`);
    }
  }
  flush();
  return out.join("\n  ");
}

// The hero shows whole at any width, so it should be wide (2800 × 1400 is
// ideal). Phones can have a squarer one of their own: "heroPhone". An older
// square hero with no wide version is still trimmed to fit the window. When the
// hero is cut from a bigger picture, "heroFull" names it for the pop-up viewer.
function heroFigure(p) {
  if (!p.hero) return "";
  const phone = p.heroPhone ? `<source media="(max-width:620px)" srcset="${esc(srcset(p.heroPhone) || p.heroPhone)}" sizes="100vw"${dims(p.heroPhone)}>` : "";
  const img = `<img src="${esc(p.hero)}"${fit(p.hero, PAGE)} alt="${esc(p.heroAlt || p.title)}">`;
  const pic = lightbox(p.heroFull || p.hero, p.title, p.heroAlt || p.title, phone ? `<picture>${phone}${img}</picture>` : img);
  return `<figure class="media hero${ratio(p.hero) < 1.6 ? " tall" : ""}">${pic}</figure>`;
}

function buildProject(p) {
  const i = cases.findIndex((x) => x.slug === p.slug);
  const prev = cases[(i - 1 + cases.length) % cases.length] || p;
  const next = cases[(i + 1) % cases.length] || p;
  const role = (p.credits && p.credits[0] ? p.credits[0].split(":")[0] : "Art Direction").trim();
  const pn = (q, text) => `<a class="box pn rise" href="project-${esc(q.slug)}.html">${q.thumb ? `<div class="ph"><img src="${esc(q.thumb)}"${fit(q.thumb, "220px")} alt="" loading="lazy"></div>` : ""}<div class="tx"><span class="mono">${text}</span><strong>${esc(q.title)}</strong></div></a>`;

  return `${head({
    title: `${p.title} — ${site.name}`,
    description: p.summary || `${p.title} · ${p.client} · ${p.discipline}`,
    page: `project-${p.slug}.html`,
    share: shareImage(p.slug, p.hero || p.thumb),
    data: {
      "@type": "CreativeWork",
      name: p.title,
      description: p.summary,
      url: pageUrl(`project-${p.slug}.html`),
      image: `${SITE_URL}/${shareImage(p.slug, p.hero || p.thumb).src}`,
      creator: person,
    },
  })}
${nav("work")}
<main class="grid">
  <section class="box title"><a class="mono backlink" href="${WORK_PAGE}#work" data-back-work>&larr; Back to work</a><h1>${esc(p.title)}</h1></section>
  <div class="facts"><div class="box fact"><span class="mono">Client</span><strong>${esc(p.client)}</strong></div><div class="box fact"><span class="mono">Discipline</span><strong>${esc(p.discipline)}</strong></div><div class="box fact"><span class="mono">Role</span><strong>${esc(role)}</strong></div></div>
  ${heroFigure(p)}
  ${projectBlocks(p)}
  <section class="box credits rise"><span class="mono">Credits</span><ul>${(p.credits || []).map((c) => `<li>${esc(c)}</li>`).join("")}</ul></section>
  ${pn(prev, "&larr; Previous")}${pn(next, "Next &rarr;")}
</main>
${footer()}`;
}

// ---------- missing pages ----------

// GitHub Pages shows 404.html for any address that doesn't exist, however
// deep, so head() gives this page (the one with no address) a <base> of "/"
function buildMissing() {
  return `${head({ title: `Page not found — ${site.name}`, description: site.tagline })}
${nav("")}
<main>
<div class="grid">
  <section class="box wallhead"><div><h1 class="big">${accent("This Page |Isn't *Here*")}</h1></div><div><p>It broke a little more than usual. The work is still where I left it.</p><a class="pill cta" href="${WORK_PAGE}" style="display:inline-block;margin-top:18px">See my work &rarr;</a></div></section>
</div>
</main>
${footer()}`;
}

// older URLs stay alive as redirects (keeping any ?filter= and #hash)
function redirectPage(to) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Redirecting…</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="${esc(to)}">
<meta http-equiv="refresh" content="0; url=${esc(to)}">
<script>location.replace(${JSON.stringify(to)} + (${JSON.stringify(to)}.indexOf("?") < 0 && ${JSON.stringify(to)}.indexOf("#") < 0 ? location.search + location.hash : ""))</script>
</head>
<body><a href="${esc(to)}">Continue</a></body>
</html>
`;
}

// ---------- write everything ----------

function write(name, html) {
  fs.writeFileSync(path.join(ROOT, name), html);
  console.log("  built", name);
}

console.log("Building site from data/data.json ...");

const redirects = {
  "home.html": `${WORK_PAGE}#about`,
  "work.html": WORK_PAGE,
  "archive.html": WORK_PAGE,
  "motion.html": workHref(hasFilter("motion") && "motion"),
  "design.html": workHref(hasFilter("design") && "design"),
  "archive-motion.html": workHref(hasFilter("motion") && "motion"),
  "archive-design.html": workHref(hasFilter("design") && "design"),
};

const expected = new Set([WORK_PAGE, "404.html", ...Object.keys(redirects)]);
if (logos) expected.add(LOGOS_PAGE);
if (testbench.enabled) expected.add("testbench.html");
cases.forEach((p) => expected.add(`project-${p.slug}.html`));

// remove generated pages that shouldn't exist anymore
const generated = /^(project-.*|home|about|logos|archive|archive-motion|archive-design|motion|design|work|testbench)\.html$/;
for (const f of fs.readdirSync(ROOT)) {
  if (generated.test(f) && !expected.has(f)) {
    fs.unlinkSync(path.join(ROOT, f));
    console.log("  removed stale", f);
  }
}

write(WORK_PAGE, buildWork());
if (logos) write(LOGOS_PAGE, buildLogos());
if (testbench.enabled) write("testbench.html", buildTestbench());
cases.forEach((p) => write(`project-${p.slug}.html`, buildProject(p)));
write("404.html", buildMissing());
for (const [name, to] of Object.entries(redirects)) write(name, redirectPage(to));

// the site map lists only the pages meant to be found: no redirects
const listedPages = [WORK_PAGE, ...cases.map((p) => `project-${p.slug}.html`), logos && LOGOS_PAGE, testbench.enabled && "testbench.html"].filter(Boolean);
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${listedPages.map((p) => `  <url><loc>${esc(pageUrl(p))}</loc></url>`).join("\n")}
</urlset>
`);
write("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);

console.log("Done.");
