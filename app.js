(() => {
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const P = window.PROJECTS, ME = window.PROFILE;
const root = document.documentElement;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
// phones / touch screens: skip the expensive blur and hover tilt so it stays smooth
const LITE = matchMedia("(max-width: 820px), (pointer: coarse)").matches;
if (LITE) document.documentElement.classList.add("lite");
const SHELVES = [["all", "all"], ["web", "web"], ["linux", "linux"], ["mobile", "mobile"], ["service", "repairs"]];
const PLAT = { web: "web", linux: "linux", mobile: "mobile", service: "service" };

let shelf = "all", list = P.slice(), idx = 0, busy = false, view = "library";

/* ---------------- sound (off by default) ---------------- */
let ac = null, soundOn = false;
function blip(f = 660, d = 0.05, type = "square", v = 0.05) {
  if (!soundOn) return;
  ac = ac || new AudioContext();
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(v, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d);
  o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
}
$("#sound").onclick = e => {
  soundOn = !soundOn; e.currentTarget.textContent = soundOn ? "♪ on" : "♪ off";
  e.currentTarget.setAttribute("aria-pressed", soundOn); blip(880, .08);
};


/* ---------------- pixel art labels ---------------- */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function hex(c) { const n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function mix(a, b, t) { return a.map((v, i) => Math.round(v + (b[i] - v) * t)); }
function drawArt(cv, p, W = 64, H = 40, s = 2) {
  cv.width = W; cv.height = H;
  const x = cv.getContext("2d"), img = x.createImageData(W, H), d = img.data;
  const top = mix(hex(p.body), [0, 0, 0], .35), bot = mix(hex(p.body), hex(p.color), .55);
  for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) {
    const t = y / H + (BAYER[(y % 4) * 4 + (i % 4)] / 16 - .5) * .35;
    const c = t > .55 ? bot : top, k = (y * W + i) * 4;
    d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
  }
  // a few "stars"
  let seed = [...p.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let n = 0; n < W * H / 90; n++) {
    const k = ((rnd() * H * .6 | 0) * W + (rnd() * W | 0)) * 4; d[k] = d[k + 1] = d[k + 2] = 200;
  }
  x.putImageData(img, 0, 0);
  const pal = { 1: "#efe6d2", 2: p.color, 3: "#1a1720" };
  const ox = Math.round(W / 2 - 6 * s), oy = Math.round(H / 2 - 6 * s);
  x.fillStyle = "#00000055"; // shadow
  p.icon.forEach((row, r) => [...row].forEach((ch, c) => { if (pal[ch]) x.fillRect(ox + c * s + s, oy + r * s + s, s, s); }));
  p.icon.forEach((row, r) => [...row].forEach((ch, c) => { if (pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(ox + c * s, oy + r * s, s, s); } }));
  return cv;
}

/* ---------------- colour themes (each project's own palette) ---------------- */
const BASE = { bg: "#0d0c12", surface: "#16141f", text: "#efe6d2", accent: "#e8c46a", on: "#0d0c12" };
function theme(t = BASE) {
  root.style.setProperty("--pbg", t.bg); root.style.setProperty("--psurf", t.surface);
  root.style.setProperty("--ptext", t.text); root.style.setProperty("--pacc", t.accent); root.style.setProperty("--pon", t.on);
}

/* ---------------- shelf tabs ---------------- */
const tabs = $("#tabs");
SHELVES.forEach(([k, name]) => {
  const n = k === "all" ? P.length : P.filter(p => p.platform === k).length;
  if (!n) return;
  const b = document.createElement("button");
  b.className = "tab"; b.dataset.k = k; b.textContent = `${name} ${n}`;
  b.onclick = () => setShelf(k);
  tabs.append(b);
});
function setShelf(k) {
  if (busy) return;
  shelf = k;
  const cur = list[idx];
  list = k === "all" ? P.slice() : P.filter(p => p.platform === k);
  idx = Math.max(0, list.indexOf(cur));
  tabs.querySelectorAll(".tab").forEach(t => t.setAttribute("aria-pressed", t.dataset.k === k));
  blip(440, .06); layout(); announce();
}
// screen readers hear the new selection only when the user changes it (not on load or on return from a page)
let announceOn = false;
function announce() { const p = list[idx]; if (announceOn && p) $("#iLive").textContent = `${p.title}, ${p.label || p.platform}, ${idx + 1} of ${list.length}`; }
document.querySelectorAll("[data-shift]").forEach(b => b.onclick = () => shiftShelf(+b.dataset.shift));
function shiftShelf(d) {
  const ks = [...tabs.children].map(t => t.dataset.k);
  setShelf(ks[(ks.indexOf(shelf) + d + ks.length) % ks.length]);
}

/* ---------------- cartridges ---------------- */
const ring = $("#ring"), carts = new Map();
P.forEach(p => {
  const el = document.createElement("div");
  el.className = `cart ${PLAT[p.platform]}`;
  el.style.setProperty("--body", p.body);
  el.innerHTML = `<div class="box">
    <div class="f front">
      <div class="grip"></div>
      <div class="label">${p.cover ? `<img src="${p.cover}" alt="" decoding="async" draggable="false">` : "<canvas></canvas>"}<div class="lt"><span>${p.title}</span><em>${p.year.slice(-4)}</em></div></div>
      ${p.private ? '<span class="lock">PRIVATE</span>' : ""}
      <div class="emboss">${p.label || p.platform}</div>
    </div>
    <div class="f back" data-id="${p.id}.cart — do not remove while on"></div>
    <div class="f left"></div><div class="f right"></div>
    <div class="f top"></div><div class="f bottom"></div></div>`;
  const lc = el.querySelector(".label canvas"); if (lc) drawArt(lc, p);
  el.onclick = () => { const i = list.indexOf(p); if (i === idx) open(p); else select(i); };
  ring.append(el); carts.set(p, el);
});

let tilt = { x: 0, y: 0 }, tiltT = { x: 0, y: 0 };
// offset from the middle cart, wrapping around so the shelf loops
function wrapOff(i) {
  const n = list.length; let o = ((i - idx) % n + n) % n;
  if (o > n / 2) o -= n;
  return o;
}
function baseTransform(o) {
  const a = Math.abs(o), s = Math.sign(o);
  const x = s * (a <= 1 ? a * 360 : 360 + (a - 1) * 230);
  const sc = 1 - Math.min(a, 3) * .1;
  return `translate3d(${x}px,0,${a ? -a * 150 : 80}px) rotateY(${-s * Math.min(a, 2) * 24}deg) scale(${sc})`;
}
function layout() {
  P.forEach(p => {
    const el = carts.get(p), i = list.indexOf(p);
    const o = i < 0 ? null : wrapOff(i), a = o === null ? 9 : Math.abs(o);
    // a cart that wraps from one end to the other jumps instead of sliding across the middle
    if (o !== null && el._o !== undefined && el._o !== null && Math.abs(o - el._o) > 1.5) {
      el.style.transition = "none"; el.style.transform = baseTransform(o); void el.offsetWidth; el.style.transition = "";
    }
    el._o = o;
    el.classList.toggle("far", a > 3);
    el.classList.toggle("sel", o === 0);
    el.style.zIndex = 10 - a;
    el.style.setProperty("--blur", LITE ? "0px" : `${[0, .4, 1.2, 2][Math.min(a, 3)]}px`);
    el.style.setProperty("--dim", `${[1, .9, .78, .65][Math.min(a, 3)]}`);
    el.style.transform = o === null ? "translate3d(0,0,-900px)" : baseTransform(o);
  });
  const p = list[idx]; if (!p) return;
  root.style.setProperty("--accent", p.color);
  theme(p.theme);
  $("#iPlat").textContent = p.label || p.platform;
  $("#iYear").textContent = p.year;
  $("#iCount").textContent = `${idx + 1} / ${list.length}`;
  $("#iTitle").textContent = p.title;
  $("#iTag").textContent = p.tagline;
  link($("#aSrc"), p.source); link($("#aLive"), p.live);
}
function link(a, href) {
  if (href) { a.href = href; a.removeAttribute("aria-disabled"); a.tabIndex = 0; }
  else { a.removeAttribute("href"); a.setAttribute("aria-disabled", "true"); a.tabIndex = -1; }
}
function select(i) {
  if (busy || !list.length) return;
  idx = (i + list.length) % list.length; blip(520 + idx * 40, .04); layout(); announce();
}
// selected cart floats and follows the pointer (on the inner box, so carousel moves stay smooth)
let t0 = performance.now(), lastBox = null, running = false, stageSeen = true;
// only animate while the carts are actually on screen (saves battery on phones)
const active = () => view === "library" && stageSeen && !document.hidden;
function kick() { if (!running && active()) { running = true; requestAnimationFrame(loop); } }
new IntersectionObserver(es => { stageSeen = es[0].isIntersecting; kick(); }, { threshold: .15 }).observe($("#stage"));
document.addEventListener("visibilitychange", kick);
// phones / reduced motion: no float loop at all; the selected cart just sits lifted (set in CSS)
const FLOAT = !LITE && !reduce;
function loop(t) {
  if (!FLOAT || !active()) { running = false; return; }
  tilt.x += (tiltT.x - tilt.x) * .08; tilt.y += (tiltT.y - tilt.y) * .08;
  const p = list[idx], el = p && carts.get(p), box = el && el.firstElementChild;
  if (lastBox && lastBox !== box) lastBox.style.transform = "";
  if (box && !busy && view === "library") {
    const k = reduce ? 0 : 1, s = (t - t0) / 1000;
    box.style.transform = `translateY(${(-6 - Math.sin(s * 1.6) * 6) * k}px) rotateY(${tilt.x * 26 + Math.sin(s * .7) * 7 * k}deg) rotateX(${-tilt.y * 12 + 3}deg)`;
    lastBox = box;
  }
  requestAnimationFrame(loop);
}
kick();
addEventListener("pointermove", e => { tiltT.x = e.clientX / innerWidth - .5; tiltT.y = e.clientY / innerHeight - .5; });

document.querySelectorAll("[data-move]").forEach(b => b.onclick = () => select(idx + +b.dataset.move));
$("#aOpen").onclick = () => open(list[idx]);

// wheel + swipe on the stage
let wheelLock = 0;
$("#stage").addEventListener("wheel", e => {
  // sideways scroll / shift+wheel flips carts; normal up/down scroll still moves the page
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
  if (!d) return;
  e.preventDefault(); const now = Date.now(); if (now - wheelLock < 220) return;
  if (Math.abs(d) > 8) { wheelLock = now; select(idx + Math.sign(d)); }
}, { passive: false });
let sx = null;
$("#stage").addEventListener("pointerdown", e => sx = e.clientX);
addEventListener("pointerup", e => {
  if (sx === null) return; const dx = e.clientX - sx; sx = null;
  if (Math.abs(dx) > 40) select(idx - Math.sign(dx));
});

/* ---------------- pixel rift transition ---------------- */
const rc = $("#rift"), rx = rc.getContext("2d");
function rift(color, onMid) {
  // one hue only: blocks grow in along a diagonal sweep, then shrink away the same way
  return new Promise(res => {
    if (reduce) { onMid(); return res(); }
    const C = innerWidth < 700 ? 22 : 30;
    const cols = Math.ceil(innerWidth / C), rows = Math.ceil(innerHeight / C);
    rc.width = cols * C; rc.height = rows * C;
    const base = hex(color), ink = hex("#0d0c12");
    const shades = [.0, .1, .2].map(t => `rgb(${mix(base, ink, t).join(",")})`);
    const cells = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++)
      cells.push({ x: c * C, y: r * C, k: ((c / cols) * .6 + (r / rows) * .4) * .75 + Math.random() * .25,
        col: shades[(BAYER[(r % 4) * 4 + (c % 4)] / 16 * 3) | 0] });
    const ease = v => v < .5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2;
    const T = 820, start = performance.now(); let mid = false;
    (function f(now) {
      const t = Math.min(1, (now - start) / T);
      const out = t >= .5, tt = out ? (t - .5) * 2 : t * 2;
      if (out && !mid) { mid = true; onMid(); }
      rx.clearRect(0, 0, rc.width, rc.height);
      for (const q of cells) {
        let p = Math.min(1, Math.max(0, (tt - q.k * .55) / .45));
        p = ease(out ? 1 - p : p);
        if (p <= 0) continue;
        const s = C * p;
        rx.fillStyle = q.col;
        rx.fillRect(q.x + (C - s) / 2, q.y + (C - s) / 2, s + .5, s + .5);
      }
      if (t < 1) requestAnimationFrame(f); else { rx.clearRect(0, 0, rc.width, rc.height); res(); }
    })(start);
  });
}

/* ---------------- game screen ---------------- */
const screen = $("#screen"), body = $("#screenBody");
async function open(p, fromHash) {
  if (busy || !p) return; busy = true;
  blip(520, .05);
  const el = carts.get(p);
  if (!fromHash && view === "library" && !reduce) {
    if (!atGames()) { toSection("games"); await wait(450); }
    // 1) everything else fades back, the slot rises out of the shelf floor
    document.body.classList.add("inserting");
    carts.forEach(c => { if (c !== el) { c.style.setProperty("--dim", ".12"); c.style.setProperty("--blur", "6px"); } });
    const box = el.firstElementChild, H = el.offsetHeight;
    box.style.transition = "transform .16s ease-out"; box.style.transform = "";
    // 2) anticipation: a quick lift, straightened up
    el.style.transition = "transform .17s cubic-bezier(.2,.8,.3,1)";
    el.style.transform = "translate3d(0,-34px,120px) scale(1.04)";
    await wait(170);
    // 3) drop: accelerates like it is falling into the slot
    el.style.transition = "transform .2s cubic-bezier(.6,0,.95,.5)";
    el.style.transform = `translate3d(0,${H * .46}px,80px) scale(1)`;
    await wait(200);
    // 4) impact: click, flash, a little settle and shake
    blip(140, .09, "triangle", .12); blip(1700, .03, "square", .04);
    document.body.classList.add("clicked");
    el.style.transition = "transform .11s cubic-bezier(.3,1.6,.5,1)";
    el.style.transform = `translate3d(0,${H * .43}px,80px) scale(1.01,.99)`;
    await wait(150);
  }
  root.style.setProperty("--accent", p.color);
  await rift(p.color, () => { renderProject(p); show("screen"); document.body.classList.remove("inserting", "clicked"); });
  setHash(`#/p/${p.id}`, !fromHash);
  busy = false;
}
// opening a page from the site adds a history entry, so the phone's back button / gesture returns to the
// projects instead of leaving the site; the on-screen Back then steps back through that same entry
let pendingHash = null; // set while a back/forward is waiting for an animation to finish
function setHash(h, push) {
  if (pendingHash !== null) return; // the user already navigated away; don't overwrite that URL
  if (push) history.pushState({ ft: 1 }, "", h); else history.replaceState(history.state, "", h);
}
let leaving = false; // history.back() is async: ignore a second Back/Esc until its hashchange arrives
function goBack() {
  if (view !== "screen" || busy || leaving) return;
  if (history.state && history.state.ft) { leaving = true; history.back(); } else back();
}
// in-site links like "see past repairs" get the same history entry as the buttons
document.addEventListener("click", e => {
  const a = e.target.closest?.('a[href^="#/"]'); if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault(); if (busy) return; history.pushState({ ft: 1 }, "", a.getAttribute("href")); route();
});
function show(v) {
  const L = $("#library");
  view = v === "screen" ? "screen" : "library";
  document.body.classList.toggle("on-screen", view === "screen");
  setTimeout(kick);
  screen.hidden = view !== "screen"; $("#library").hidden = view === "screen";
  // keyboard / screen reader focus follows the page change (it was left on a now-hidden button)
  // keyboard users land on Back / Open; after a tap or a link the page itself takes focus (no ring on Back)
  if (view === "screen") { screen.scrollTop = 0; (byKey ? $("#back") : screen).focus({ preventScroll: true }); }
  else { L.scrollTop = $("#games").offsetTop; if (byKey) $("#aOpen").focus({ preventScroll: true }); else document.activeElement?.blur(); } // coming back lands on the games
}
async function back() {
  if (busy || view !== "screen") return; busy = true; blip(300, .08);
  const p = list[idx];
  await rift(p ? p.color : "#e8c46a", () => { carts.forEach(el => { el.style.transition = ""; el.firstElementChild.style.transition = ""; el.querySelectorAll(".cover,.disc").forEach(n => { n.style.transition = "none"; n.style.transform = ""; }); }); show("library"); fitRing(); layout(); });
  history.replaceState(null, "", location.pathname);
  busy = false;
}
$("#back").onclick = goBack;

function renderProject(p) {
  const i = P.indexOf(p);
  theme(p.theme); document.body.classList.remove("hi-page");
  if (!list.includes(p)) { shelf = "all"; list = P.slice(); tabs.querySelectorAll(".tab").forEach(t => t.setAttribute("aria-pressed", t.dataset.k === "all")); }
  idx = list.indexOf(p);
  const imgs = p.images || [];
  const btn = (href, k, label) => href ? `<a class="act" href="${href}" target="_blank" rel="noopener"><b>${k}</b> ${label}</a>` : "";
  body.innerHTML = `
    <div>
      ${tv("", imgs.length > 1 ? imgs.length : 1)}
      <div class="crt-cap"><span><i></i>${p.id}.cart</span><span class="capt">${imgs.length ? imgs[0][1] : "no capture yet"}</span></div>
      ${imgs.length > 1 ? `<div class="thumbs">${imgs.map(([src, cap], n) => `<button class="thumb${n ? "" : " on"}" data-n="${n}" title="${cap}"><img src="${sized(src, "thumbs")}" alt="${cap}" loading="lazy" decoding="async" width="240" height="150" onerror="this.onerror=null;this.src='${src}'"></button>`).join("")}</div>` : ""}
    </div>
    <div class="detail">
      <p class="meta" style="justify-content:flex-start"><span>${p.label || p.platform}</span><span>${p.year}</span>${p.badge ? `<span>${p.badge}</span>` : ""}</p>
      <h2><span>${p.title}</span></h2>
      <p class="tl">${p.why || p.tagline}</p>
      ${p.impact ? `<h3><span>what it changed</span></h3><ol class="wins">${p.impact.map((f, n) => `<li><b>${n + 1}</b><span>${f}</span></li>`).join("")}</ol>` : ""}
      <div class="actions">${p.contact ? btn(ME.facebook, "A", "message me on facebook") : ""}${btn(p.live, "Y", p.liveLabel || "open live")}${btn(p.source, "B", "source")}</div>
      ${p.note ? `<p class="note">${p.note}</p>` : ""}
    </div>
    <details class="manual">
      <summary><span class="m-tag">instruction manual</span><span class="m-t">${p.title}: how it works</span><span class="m-x">open ▾</span></summary>
      <div class="m-pages">
        <section><h4><i>01</i>the story</h4><p>${p.about}</p><p class="m-tl">${p.tagline}</p></section>
        <section><h4><i>02</i>${p.featuresLabel || "features"}</h4><ul>${p.features.map(f => `<li>${f}</li>`).join("")}</ul></section>
        <section><h4><i>03</i>${p.stackLabel || "built with"}</h4><div class="chips">${p.stack.map(s => `<span class="chip">${s}</span>`).join("")}</div>
          ${p.source ? `<p class="m-src">Full readme and code on <a href="${p.source}" target="_blank" rel="noopener">GitHub ↗</a></p>` : ""}</section>
      </div>
    </details>
    <nav class="navp">
      <button data-go="${(i - 1 + P.length) % P.length}">◂ ${P[(i - 1 + P.length) % P.length].title}</button>
      <button data-go="${(i + 1) % P.length}">${P[(i + 1) % P.length].title} ▸</button>
    </nav>`;
  body.querySelectorAll("[data-go]").forEach(b => b.onclick = () => swapTo(P[+b.dataset.go]));
  const man = body.querySelector(".manual");
  man.addEventListener("toggle", () => { blip(man.open ? 880 : 440, .05); man.querySelector(".m-x").textContent = man.open ? "close ▴" : "open ▾"; if (man.open) setTimeout(() => man.scrollIntoView({ behavior: "smooth", block: "start" }), 60); });
  screen.setAttribute("aria-label", p.title);
  const cv = body.querySelector(".crt-in canvas");
  cv.setAttribute("role", "img"); cv.setAttribute("aria-label", imgs.length ? `${p.title}: ${imgs[0][1]}` : p.title);
  if (imgs.length) pixelReveal(cv, imgs[0][0], p); else drawArt(cv, p, 96, 60, 3);
  const go = n => {
    n = (n + imgs.length) % imgs.length;
    body.querySelectorAll(".thumb").forEach(t => t.classList.toggle("on", +t.dataset.n === n));
    const [src, cap] = imgs[n];
    body.querySelector(".capt").textContent = cap; cv.setAttribute("aria-label", `${p.title}: ${cap}`); blip(800, .03); blip(220, .05, "sawtooth", .02);
    channel(n); pixelReveal(cv, src, p, true);
  };
  body.querySelectorAll(".thumb").forEach(b => b.onclick = () => go(+b.dataset.n));
  body.querySelectorAll(".knob").forEach(k => k.onclick = () => imgs.length > 1 && go(ch + (+k.dataset.d)));
}
async function swapTo(p) {
  if (busy) return; busy = true; blip(600, .05);
  await rift(p.color, () => { root.style.setProperty("--accent", p.color); renderProject(p); screen.scrollTop = 0; });
  setHash(`#/p/${p.id}`, false); busy = false; // keeps the entry's state, so Back still steps back
}
/* the CRT TV the screenshots play on */
let ch = 0;
function tv(cls, n) {
  ch = 0;
  return `<div class="shot ${cls}">
    <div class="crt-in"><canvas></canvas><span class="osd">01</span>
      ${n > 1 ? `<button class="knob prev" data-d="-1" aria-label="Previous picture">‹</button><button class="knob next" data-d="1" aria-label="Next picture">›</button>` : ""}
    </div>
  </div>`;
}
function channel(n) {
  ch = n;
  const osd = body.querySelector(".osd"); if (osd) { osd.textContent = String(n + 1).padStart(2, "0"); osd.classList.remove("show"); void osd.offsetWidth; osd.classList.add("show"); }
}
// smaller copies of the project pictures (made once, see assets/sm and assets/thumbs):
// 800 px for phones, 240 px for the gallery thumbs; the 1600 px original only where it is shown big
const sized = (src, dir) => /^assets\/.+\.jpg$/.test(src) && src !== ME.photo ? src.replace(/^assets\//, `assets/${dir}/`).replace(/\.jpg$/, ".webp") : src;
// image comes in slightly soft-blocky for a moment, then sharp
function pixelReveal(cv, src, p, keep) {
  if (!keep) drawArt(cv, p, 96, 60, 3);
  // wait one frame: on a page change this runs before the screen is shown, and the size pick below needs layout
  cv._want = src; // when pictures are switched fast, only the last one asked for gets drawn
  requestAnimationFrame(() => {
  if (cv._want !== src) return;
  const img = new Image();
  img.src = cv.clientWidth * Math.min(devicePixelRatio || 1, 2) <= 820 ? sized(src, "sm") : src;
  img.onerror = () => { if (img.src.includes("/sm/")) { img.onerror = null; img.src = src; } };
  img.onload = () => {
    if (cv._want !== src) return;
    const steps = reduce ? [0] : [40, 90, 200, 0]; let s = 0;
    const sq = !!cv.closest(".portrait"), dpr = Math.min(devicePixelRatio || 1, 2);
    const W = Math.round(Math.max(cv.clientWidth, 300) * dpr), H = Math.round(W * (sq ? 1 : cv.clientHeight / cv.clientWidth || .625));
    cv.width = W; cv.height = H; cv.style.imageRendering = "pixelated";
    const x = cv.getContext("2d"), tmp = document.createElement("canvas"), tx = tmp.getContext("2d");
    const sc = Math.max(W / img.width, H / img.height), dw = img.width * sc, dh = img.height * sc;
    (function step() {
      const n = steps[s++];
      x.imageSmoothingEnabled = !n;
      if (n) {
        tmp.width = n; tmp.height = Math.round(n * H / W);
        tx.drawImage(img, (tmp.width - dw * n / W) / 2, (tmp.height - dh * n / W) / 2, dw * n / W, dh * n / W);
        x.drawImage(tmp, 0, 0, W, H);
      } else {
        // whole picture fits (no cropping); the gaps get a dim, blurred copy like an old TV zoom
        x.imageSmoothingQuality = "high"; cv.style.imageRendering = "auto";
        const fc = Math.min(W / img.width, H / img.height), fw = img.width * fc, fh = img.height * fc;
        if (fw < W - 2 || fh < H - 2) { x.filter = "blur(18px) brightness(.45)"; x.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh); x.filter = "none"; }
        x.drawImage(img, (W - fw) / 2, (H - fh) / 2, fw, fh);
      }
      if (s < steps.length) setTimeout(step, 55);
    })();
  };
  });
}

/* ---------------- profile + mail ---------------- */
async function openApp(kind, fromHash) {
  if (busy) return; busy = true; blip(700, .06);
  if (view === "library" && !reduce) { document.body.classList.add("leaving"); await wait(140); }
  await rift("#efe6d2", () => {
    document.body.classList.remove("leaving");
    root.style.setProperty("--accent", "#e8c46a"); theme(BASE);
    document.body.classList.toggle("hi-page", kind === "mail");
    const links = (ME.facebook ? [["facebook", ME.facebook], ...ME.links] : ME.links).map(([k, h]) => `<a class="act" href="${h}" target="_blank" rel="noopener"><b>↗</b> ${k}</a>`).join("");
    if (kind === "profile") {
      body.innerHTML = `
      <div>${tv("portrait", 1)}
      <div class="crt-cap"><span><i></i>player 1</span><span>${ME.handle}</span></div></div>
      <div class="detail">
        <p class="meta" style="justify-content:flex-start"><span>profile</span><span>${ME.role}</span></p>
        <h2><span>${ME.name}</span></h2>
        <p class="tl">${ME.school}</p>
        <p class="about">${ME.bio}</p>
        <h3><span>orgs</span></h3>
        <div class="orgs">${ME.orgs.map(o => `
          <a class="org" ${o.url ? `href="${o.url}" target="_blank" rel="noopener"` : ""}>
            <span class="org-tag">${o.short}</span>
            <span class="org-body"><b>${o.name}</b><em>${o.role}</em><span>${o.about}</span>
            ${o.did ? `<ul>${o.did.map(d => `<li>${d}</li>`).join("")}</ul>` : ""}</span>
          </a>`).join("")}</div>
        <h3><span>stats</span></h3><ul>${ME.facts.map(([k, v]) => `<li><span class="dim">${k} /</span> ${v}</li>`).join("")}</ul>
        <div class="actions">${links}</div>
      </div>`;
      screen.setAttribute("aria-label", "Profile");
      const pc = body.querySelector("canvas"); pc.setAttribute("role", "img"); pc.setAttribute("aria-label", `Photo of ${ME.name}`);
      pixelReveal(pc, ME.photo, { id: "me", body: "#1d1a26", color: "#e8c46a", icon: ME.icon });
    } else {
      const fb = ME.facebook, gh = (ME.links.find(([k]) => k === "github") || [])[1];
      const card = (href, ico, title, text, cta, ext = true) => href ? `<a class="hi-card" href="${href}"${ext ? ' target="_blank" rel="noopener"' : ""}>
        <span class="hi-ico">${ico}</span><span class="hi-body"><b>${title}</b><span>${text}</span></span><span class="hi-go">${cta} ${ext ? "↗" : "▸"}</span></a>` : "";
      body.innerHTML = `
      <div class="hi" style="grid-column:1/-1">
        <p class="meta" style="justify-content:flex-start"><span>contact</span><span>pick what you need</span></p>
        <h2 class="hi-h"><span>Say hi.</span></h2>
        <p class="hi-sub">${ME.mail}</p>
        <div class="hi-grid">
          ${card(fb, "✉", "Message me", "The fastest way to reach me. Facebook Messenger, any time.", "open messenger")}
          ${card(fb, "🔧", "Get a device fixed", "Send your laptop, PC, tablet or phone model and what is wrong. I'll check the part and quote you.", "send your model")}
          ${card(fb, "★", "Work with me", "Internships, a website for your business, or a hackathon team. Tell me what you're building.", "tell me about it")}
          ${card(gh, "⌥", "See my code", "Everything public is on GitHub: Nightfall, TypeShi, trackpad-edges and more.", "open github")}
        </div>
        <div class="hi-more">
          <a class="act" href="#/p/repairs"><b>▸</b> see past repairs</a>
          <button class="act" id="hiBack"><b>◂</b> back to projects</button>
        </div>
      </div>`;
      screen.setAttribute("aria-label", "Contact");
      body.querySelector("#hiBack").onclick = goBack;
    }
    show("screen");
  });
  setHash(`#/${kind}`, !fromHash);
  busy = false;
}
document.querySelectorAll("[data-open]").forEach(b => b.onclick = () => openApp(b.dataset.open));

/* ---------------- keyboard ---------------- */
let byKey = false; // was the last input a key press (vs. a tap / click)?
addEventListener("keydown", () => byKey = true, true);
addEventListener("pointerdown", () => byKey = false, true);
document.addEventListener("pointerup", e => { const b = e.target.closest?.("#stage button, #shelves button, #toGames, #cue"); if (b) b.blur(); });
addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (!$("#boot").classList.contains("gone")) { if (k === "enter" || k === " " || k === "a") { e.preventDefault(); startGame(); } return; }
  if (view === "screen") {
    if (k === "escape" || k === "b" || k === "backspace") { e.preventDefault(); goBack(); }
    else if (k === "arrowright" || k === "arrowleft") { const kn = $(`.knob[data-d="${k === "arrowright" ? 1 : -1}"]`); if (kn && !kn.disabled) { e.preventDefault(); kn.click(); } }
    return;
  }
  if (busy) return;
  if (k === "arrowright") { e.preventDefault(); select(idx + 1); }
  else if (k === "arrowleft") { e.preventDefault(); select(idx - 1); }
  else if (k === "arrowup") { e.preventDefault(); toSection("hero"); }
  else if (k === "arrowdown") { e.preventDefault(); toSection("games"); }
  else if (k === "enter" || k === "a" || k === " ") {
    const f = document.activeElement;
    // Enter/Space on a focused link or button (arrows, shelf tabs, profile, source...) presses that button as normal;
    // the shelf buttons drop focus after a mouse/touch press (pointerup below), so this only affects keyboard users
    if (k !== "a" && f && f !== document.body && f.matches("a, button")) return;
    e.preventDefault();
    if (!atGames()) toSection("games"); else open(list[idx]);
  }
  else if (k === "q") shiftShelf(-1);
  else if (k === "e") shiftShelf(1);
  else if (k === "b" && list[idx].source) window.open(list[idx].source, "_blank", "noopener");
  else if (k === "y" && list[idx].live) window.open(list[idx].live, "_blank", "noopener");
});

/* ---------------- boot screen ---------------- */
const boot = $("#boot"), bc = $("#bootCanvas"), bx = bc.getContext("2d");
let booting = true;
async function runBoot() {
  try { await document.fonts.load('40px "Silkscreen"'); } catch {}
  // phones redraw the whole screen every frame here, so keep the canvas at 1x there
  const DPR = LITE ? 1 : Math.min(2, devicePixelRatio || 1);
  bc.width = innerWidth * DPR; bc.height = innerHeight * DPR;
  const W = bc.width, H = bc.height;
  // rasterise the name into blocks
  const word = "FERIN", tw = 5 * 8, th = 10;
  const o = document.createElement("canvas"); o.width = tw * 2; o.height = th * 2;
  const ox = o.getContext("2d"); ox.fillStyle = "#fff"; ox.font = '16px "Silkscreen"'; ox.textBaseline = "top";
  const m = ox.measureText(word).width; ox.fillText(word, (o.width - m) / 2, 2);
  const data = ox.getImageData(0, 0, o.width, o.height).data;
  const S = Math.floor(Math.min(W * .7 / o.width, H * .24 / o.height));
  const bx0 = (W - o.width * S) / 2, by0 = H * .38 - o.height * S / 2;
  const blocks = [];
  for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++)
    if (data[(y * o.width + x) * 4 + 3] > 128) {
      const a = Math.random() * Math.PI * 2, r = Math.max(W, H) * (.6 + Math.random() * .5);
      blocks.push({ tx: bx0 + x * S, ty: by0 + y * S, sx: W / 2 + Math.cos(a) * r, sy: H / 2 + Math.sin(a) * r, d: Math.random() * 500 });
    }
  const stars = Array.from({ length: 180 }, () => ({ a: Math.random() * 6.283, r: Math.random() * W, v: 2 + Math.random() * 6 }));
  const start = performance.now();
  (function f(now) {
    if (!booting) return;
    const t = now - start;
    bx.fillStyle = reduce ? "#0d0c12" : "rgba(13,12,18,.35)"; bx.fillRect(0, 0, W, H);
    if (!reduce) {
    // warp streaks (a nod to the YSES site)
    bx.strokeStyle = "#9fb4d855"; bx.lineWidth = DPR;
    const warp = Math.max(0, 1 - t / 1800);
    stars.forEach(s => {
      s.r += s.v * (1 + warp * 8); if (s.r > Math.max(W, H)) s.r = 0;
      const x = W / 2 + Math.cos(s.a) * s.r, y = H / 2 + Math.sin(s.a) * s.r, l = 4 + warp * 40;
      bx.beginPath(); bx.moveTo(x, y); bx.lineTo(x - Math.cos(s.a) * l, y - Math.sin(s.a) * l); bx.stroke();
    });
    }
    const sweep = t > 1500 ? ((t - 1500) % 3200) / 3200 * W * 1.6 - W * .3 : -1e9;
    blocks.forEach(b => {
      const k = reduce ? 1 : Math.min(1, Math.max(0, (t - b.d) / 1100)), e = 1 - Math.pow(1 - k, 4);
      let x = b.sx + (b.tx - b.sx) * e, y = b.sy + (b.ty - b.sy) * e;
      const near = Math.max(0, 1 - Math.abs(x + (y - by0) * .5 - sweep) / (S * 6));
      bx.fillStyle = k < 1 ? "#e8c46a" : near > 0 ? `rgb(${239 + 16 * near | 0},${230 + 22 * near | 0},${210 + 30 * near | 0})` : "#efe6d2";
      bx.fillRect(x, y, S - DPR, S - DPR);
    });
    if (reduce) return; // reduced motion: one still frame (name in place, no warp streaks or shimmer)
    requestAnimationFrame(f);
  })(start);
}
async function startGame() {
  if (boot.classList.contains("gone") || busy) return;
  busy = true; blip(523, .08); setTimeout(() => blip(784, .14), 90);
  sessionStorage.setItem("booted", "1");
  await rift("#e8c46a", () => { boot.classList.add("gone"); boot.inert = true; booting = false; });
  busy = false; route();
}
boot.onclick = startGame;

/* ---------------- profile hero (first thing you see) ---------------- */
$("#hName").textContent = ME.name; $("#pcName").textContent = ME.name;
$("#hRole").textContent = `${ME.role} · ${ME.school}`;
$("#hBio").textContent = ME.bio;
$("#pcHandle").textContent = "@" + ME.handle;
$("#pcSchool").textContent = ME.school;
$("#pcStats").innerHTML = ME.facts.map(([k, v]) => `<span><em>${k}</em>${v}</span>`).join("");
$("#hOrgs").innerHTML = ME.orgs.map(o => `<a class="horg" href="${o.url}" target="_blank" rel="noopener"><b>${o.short}</b><span>${o.role}</span></a>`).join("")
  + (ME.facebook ? `<a class="horg" href="${ME.facebook}" target="_blank" rel="noopener"><b>fb</b><span>message me</span></a>` : "")
  + ME.links.map(([k, h]) => `<a class="horg" href="${h}" target="_blank" rel="noopener"><b>${k}</b><span>code</span></a>`).join("");
const LIB = $("#library");
function toSection(id) { LIB.scrollTo({ top: id === "games" ? $("#games").offsetTop : 0, behavior: reduce ? "auto" : "smooth" }); }
$("#toGames").onclick = $("#cue").onclick = () => toSection("games");
const atGames = () => LIB.scrollTop > $("#games").offsetTop * .5;
LIB.addEventListener("scroll", () => document.body.classList.toggle("at-games", atGames()), { passive: true });

/* ---------------- routing ---------------- */
function route() {
  const h = location.hash;
  const m = h.match(/^#\/p\/(.+)$/);
  if (m) { const p = P.find(q => q.id === m[1]); if (p) return open(p, true); }
  if (h === "#/profile" || h === "#/mail") return openApp(h.slice(2), true);
}
function wait(ms) { return new Promise(r => setTimeout(r, ms)); }

// back/forward while a page change is still animating: wait for it, then follow the URL
function onHash() {
  if (busy) return setTimeout(onHash, 120);
  const h = pendingHash; pendingHash = null; leaving = false;
  if (h) route(); else if (view === "screen") back();
}
addEventListener("hashchange", () => { pendingHash = location.hash; onHash(); });
function fitRing() {
  const st = $("#stage"), h = st.clientHeight, w = st.clientWidth;
  const sc = Math.max(.45, Math.min(1.3, (h - 30) / 360, w / (w < 600 ? 520 : 900)));
  $("#ring").style.setProperty("--fit", sc);
  // tall phone screens: when the carts are width-limited, centre them in the stage instead of leaving a gap above
  st.style.setProperty("--floor", `${Math.max(30, Math.round((h - 380 * sc) / 2))}px`);
}
// the stage height also changes when a longer tagline wraps, not only on resize
new ResizeObserver(fitRing).observe($("#stage")); fitRing();
setShelf("all"); layout(); announceOn = true;
if (sessionStorage.getItem("booted") || location.hash) { boot.classList.add("gone"); boot.inert = true; booting = false; route(); }
else runBoot();
})();
