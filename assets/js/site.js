/* Jared Hanline portfolio — progressive enhancement.
   Without this file every project is still listed and linked; what it adds
   is filtering, the pop-up viewer, click-to-play video and scroll reveals. */

const CALM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FILTER_KEY = "workFilter";
const EASE = "cubic-bezier(.2,.7,.2,1)";

const ytFrame = (id, title) => {
  const f = document.createElement("iframe");
  f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0`;
  f.title = title || "Video player";
  f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
  f.allowFullscreen = true;
  return f;
};

// ---- click-to-play videos on case study pages ----
document.querySelectorAll(".vid button[data-video]").forEach((btn) =>
  btn.addEventListener("click", () => btn.replaceWith(ytFrame(btn.dataset.video, btn.getAttribute("aria-label"))))
);

// ---- Work grid filters: boxes shrink out, glide across and rise in ----
const grid = document.querySelector("[data-work]");
if (grid) {
  const cards = [...grid.querySelectorAll(".card")];
  const pills = [...document.querySelectorAll(".fp")];
  const keys = pills.map((p) => p.dataset.f);
  const viewsEl = document.querySelector("[data-views]");
  const views = viewsEl ? JSON.parse(viewsEl.textContent) : null;
  const h1 = document.querySelector("h1.big");
  const quip = document.querySelector(".quip");
  const match = (c, k) =>
    k === "all" || (k === "cases" ? c.dataset.kind === "case" : c.dataset.tags.split(" ").includes(k));
  let busy = 0;

  function apply(k, animate) {
    if (!keys.includes(k)) k = "all";
    pills.forEach((p) => p.setAttribute("aria-pressed", String(p.dataset.f === k)));
    const view = views && (views[k] || views.all);
    if (view && h1) { h1.innerHTML = view.heading; if (quip) quip.textContent = view.blurb; }

    const url = new URL(location.href);
    if (k === "all") url.searchParams.delete("filter"); else url.searchParams.set("filter", k);
    history.replaceState(null, "", url);
    try { sessionStorage.setItem(FILTER_KEY, k); } catch (e) {}

    const run = ++busy;
    cards.forEach((c) => c.getAnimations().forEach((a) => a.cancel()));
    const was = new Map(cards.filter((c) => !c.hidden).map((c) => [c, c.getBoundingClientRect()]));
    const leaving = cards.filter((c) => !c.hidden && !match(c, k));
    const settle = () => {
      if (run !== busy) return;
      cards.forEach((c) => { c.hidden = !match(c, k); });
      if (!animate || CALM) return;
      cards.filter((c) => !c.hidden).forEach((c, i) => {
        const a = was.get(c), b = c.getBoundingClientRect();
        if (a && !leaving.includes(c)) {
          const dx = a.left - b.left, dy = a.top - b.top, sx = a.width / b.width, sy = a.height / b.height;
          if (dx || dy || sx !== 1 || sy !== 1)
            c.animate([{ transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})` }, { transform: "none" }], { duration: 520, easing: EASE });
        } else {
          c.animate([{ opacity: 0, transform: "translateY(18px) scale(.94)" }, { opacity: 1, transform: "none" }],
            { duration: 480, easing: EASE, delay: 120 + Math.min(i, 10) * 28, fill: "backwards" });
        }
      });
    };
    if (!animate || CALM || !leaving.length) return settle();
    leaving.forEach((c) => c.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.9)" }], { duration: 220, easing: "ease-in", fill: "forwards" }));
    setTimeout(() => { leaving.forEach((c) => c.getAnimations().forEach((a) => a.cancel())); settle(); }, 220);
  }

  pills.forEach((p) => p.addEventListener("click", () => apply(p.dataset.f, true)));
  const start = new URLSearchParams(location.search).get("filter");
  if (start) apply(start, false);
}

// back-links return to the filter you were browsing
document.querySelectorAll("[data-back-work]").forEach((a) => {
  let k = null;
  try { k = sessionStorage.getItem(FILTER_KEY); } catch (e) {}
  if (k && k !== "all") a.setAttribute("href", `index.html?filter=${encodeURIComponent(k)}#work`);
});

// ---- loops: short silent animations that play while on screen, with a pause button ----
const loops = "IntersectionObserver" in window && new IntersectionObserver((entries) =>
  entries.forEach(({ target: v, isIntersecting }) => {
    if (isIntersecting && !v.dataset.held) v.play().catch(() => {}); else v.pause();
  }), { threshold: 0.2 });
function setupLoop(box) {
  const v = box.querySelector("video");
  const btn = document.createElement("button");
  const face = () => {
    btn.textContent = v.paused ? "\u25B6" : "\u275A\u275A";
    btn.setAttribute("aria-label", v.paused ? "Play the animation" : "Pause the animation");
  };
  btn.type = "button";
  btn.addEventListener("click", () => {
    if (v.paused) { delete v.dataset.held; v.play().catch(() => {}); } else { v.dataset.held = "1"; v.pause(); }
  });
  v.addEventListener("play", face);
  v.addEventListener("pause", face);
  v.muted = true;
  v.controls = false;
  if (CALM || !loops) v.dataset.held = "1";
  face();
  box.append(btn);
  if (loops) loops.observe(v);
}
document.querySelectorAll(".loop").forEach(setupLoop);

// an animated tile on the Work grid plays while it is hovered or focused
if (!CALM) document.querySelectorAll(".card [data-loop]").forEach((im) => {
  const card = im.closest(".card");
  const v = document.createElement("video");
  v.className = "hov"; v.preload = "none"; v.src = im.dataset.loop;
  v.muted = v.loop = v.playsInline = true;
  v.setAttribute("aria-hidden", "true");
  im.append(v);
  ["pointerenter", "focus"].forEach((e) => card.addEventListener(e, () => v.play().catch(() => {})));
  ["pointerleave", "blur"].forEach((e) => card.addEventListener(e, () => v.pause()));
});

// ---- pop-up viewer: quick-look projects, the reel, logo projects, bench screenshots, project page pictures ----
const dlg = document.querySelector("dialog.look");
if (dlg) {
  const stack = dlg.querySelector(".stack");
  const full = document.createElement("a");
  full.className = "pill"; full.target = "_blank"; full.rel = "noopener"; full.hidden = true;
  full.textContent = "Full size \u2197";
  dlg.querySelector("header button").before(full);
  document.querySelectorAll("[data-item]").forEach((c) =>
    c.addEventListener("click", () => {
      const d = JSON.parse(c.dataset.item);
      dlg.querySelector("strong").textContent = d.title;
      stack.innerHTML = "";
      if (d.video) {
        const v = document.createElement("div");
        v.className = "vid";
        v.appendChild(ytFrame(d.video, d.title));
        stack.appendChild(v);
      }
      (d.images || []).forEach((it) => {
        const src = it.src || it;
        if (it.loop) {
          const box = document.createElement("div");
          const v = document.createElement("video");
          box.className = "loop";
          v.src = it.loop; v.poster = src; v.loop = v.playsInline = true;
          v.setAttribute("aria-label", d.title);
          box.appendChild(v);
          stack.appendChild(box);
          return setupLoop(box);
        }
        const im = new Image();
        im.src = src;
        im.alt = d.title;
        stack.appendChild(im);
      });
      dlg.showModal();
      const at = Number(c.dataset.index) || 0;
      // pictures above the chosen one have no height until they load, so wait for them
      const pick = at && stack.children[at];
      if (pick) Promise.allSettled([...stack.querySelectorAll("img")].slice(0, at + 1).map((im) => im.decode()))
        .then(() => { if (pick.isConnected) pick.scrollIntoView(); });
    })
  );
  // pictures on project pages open on their own, fitted to the window; a click
  // with a modifier key still opens the file in a new tab
  document.querySelectorAll("a[data-box]").forEach((a) =>
    a.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const from = a.querySelector("img");
      const im = new Image();
      dlg.querySelector("strong").textContent = a.dataset.box;
      im.alt = from ? from.alt : a.dataset.box;
      im.src = a.href;
      stack.replaceChildren(im);
      full.hidden = !a.dataset.full;
      if (a.dataset.full) full.href = a.dataset.full;
      dlg.classList.add("single");
      dlg.showModal();
    })
  );
  stack.addEventListener("click", () => { if (dlg.classList.contains("single")) dlg.close(); });
  dlg.querySelector("button").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  // emptying the viewer stops any video that was playing
  dlg.addEventListener("close", () => { stack.innerHTML = ""; dlg.classList.remove("single"); full.hidden = true; });
}

// ---- entrances: the first screen shows at once; boxes below it rise in as they scroll into view ----
if (!CALM && "IntersectionObserver" in window) {
  const boxes = [...document.querySelectorAll(".rise, .box, .work .card, figure.media, .logo, .label, .bench")]
    .filter((el) => !el.matches(".bench .box"))
    .filter((el) => el.getBoundingClientRect().top >= innerHeight);
  const show = (el, delay) => {
    el.style.animationDelay = `${delay}ms`;
    el.classList.replace("wait", "in");
    // once settled, drop the animation so hover and filter transforms work normally
    setTimeout(() => { el.classList.add("done"); el.style.animationDelay = ""; }, delay + 950);
  };
  const io = new IntersectionObserver((entries) => {
    // boxes arriving together cascade top-to-bottom, left-to-right
    entries
      .filter((e) => e.isIntersecting)
      .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left)
      .forEach((e, n) => { io.unobserve(e.target); show(e.target, Math.min(n, 9) * 70); });
  }, { rootMargin: "0px 0px -4% 0px" });
  boxes.forEach((el) => { el.classList.add("wait"); io.observe(el); });
}
