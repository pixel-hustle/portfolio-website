# jaredhanline.com — portfolio

Static portfolio site for Jared Hanline (art direction, branding, motion design).
No frameworks, no build dependencies — plain HTML/CSS/JS generated from a single
data file.

## How it works

```
data/data.json     ← ALL content lives here (projects, archive pieces, logos, test bench, about, site info)
build.js           ← turns data.json into the HTML pages
admin.js           ← local CMS: edit content in the browser, saves + rebuilds
assets/img/        ← every image on the site
assets/css/style.css
assets/js/site.js
index.html         ← the Work page and site entry: statement, reel, one grid of every
                     project with filters, and the About card   (generated, don't edit by hand)
project-*.html     ← case study pages (generated)
logos.html         ← the logo wall (generated)
testbench.html     ← tools & experiments, toggleable (generated)
home.html, work.html, archive.html, motion.html, design.html, archive-*.html
                   ← redirects so old links still land
```

The previous design (editorial, with a separate landing page and Archive page)
is kept at the git tag `v2-live`. The data file kept its shape, so
`git checkout v2-live -- build.js assets/css assets/js && node build.js`
brings that version back from today's content.

## Editing content (the CMS)

```bash
node admin.js
```

Then open **http://localhost:5252/admin** — add, edit, remove, and reorder
case studies and archive pieces, upload images, edit the about page.
Click **Save & Rebuild** when done. Preview the result at
**http://localhost:5252**.

The CMS runs only on your machine. What you publish is still just static files.

**Very large images:** to keep a page light, save a smaller copy for the page
(about 2800 px wide) and put the original beside it with `-full` in its name, like
`poster.webp` and `poster-full.webp`. The page shows the first and links to the second.

**Smaller copies:** `assets/img/sizes/` holds 800, 1200 and 1600 px copies of the
site's images, and the browser picks the lightest one that stays sharp. They are
optional and tied to the exact file they were made from: replace a picture and its
old copies are ignored until new ones are made.

**Animations:** save them as a silent MP4 with a still image beside it, same name
(`loader.mp4` and `loader.webp`), and pick the still in the CMS. The page plays the
video with a pause button. Animated GIFs and WebPs work too, but are far heavier.

**Link previews:** a 1200 × 630 JPG named after a project's slug in
`assets/img/share/` is the picture people see when that page is shared.
`home.jpg` covers every other page.

## Rebuilding without the CMS

If you edit `data/data.json` by hand:

```bash
node build.js
```

## Publishing

Upload the whole folder (minus `admin.js` / `build.js` / `data/` if you like,
but they're harmless) to any static host — GitHub Pages, Netlify, Vercel,
Cloudflare Pages. No build step needed on the host; the HTML is already built.

## Design notes

- "Studio" look: soft grey page, white rounded cards, one orange accent;
  Inter Tight with JetBrains Mono labels.
- Light/dark mode follows the visitor's OS setting automatically — no toggle.
- The Work grid is four columns of equal cells. Every project is a box of some
  size (Small, Wide, Tall, Large, Full); order and size are set in the CMS's
  Work Grid tab. Case studies open their own page; smaller pieces open in a
  pop-up viewer; the Logo Design box opens the logo wall.
- Logos on the wall are drawn from a single-colour file (SVG ideally) that the
  site tints for light and dark; an optional full-colour file shows on hover.
- Filters animate boxes out, across and in. Videos are click-to-play YouTube
  embeds (`youtube-nocookie.com`). Motion is skipped for reduced-motion visitors.
