(() => {
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const P = window.PROJECTS, ME = window.PROFILE;
const root = document.documentElement;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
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
$("#crt").onclick = e => {
  const on = document.body.classList.toggle("no-crt");
  e.currentTarget.textContent = on ? "crt off" : "crt on"; e.currentTarget.setAttribute("aria-pressed", !on);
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

/* ---------------- shelf tabs ---------------- */
const tabs = $("#tabs");
SHELVES.forEach(([k, name]) => {
  const n = k === "all" ? P.length : P.filter(p => p.platform === k).length;
  if (!n) return;
  const b = document.createElement("button");
  b.className = "tab"; b.role = "tab"; b.dataset.k = k; b.textContent = `${name} ${n}`;
  b.onclick = () => setShelf(k);
  tabs.append(b);
});
function setShelf(k) {
  if (busy) return;
  shelf = k;
  const cur = list[idx];
  list = k === "all" ? P.slice() : P.filter(p => p.platform === k);
  idx = Math.max(0, list.indexOf(cur));
  tabs.querySelectorAll(".tab").forEach(t => t.setAttribute("aria-selected", t.dataset.k === k));
  blip(440, .06); layout();
}
document.querySelectorAll("[data-shift]").forEach(b => b.onclick = () => shiftShelf(+b.dataset.shift));
function shiftShelf(d) {
  const ks = [...tabs.children].map(t => t.dataset.k);
  setShelf(ks[(ks.indexOf(shelf) + d + ks.length) % ks.length]);
}

/* ---------------- cartridges ---------------- */
const ring = $("#ring"), carts = new Map();
P.forEach(p => {
  const el = document.createElement("div");
  el.className = `cart case ${PLAT[p.platform]}`;
  el.style.setProperty("--body", p.body);
  const cover = p.images && p.images.length ? `<img src="${p.images[0][0]}" alt="" decoding="async">` : `<canvas></canvas>`;
  el.innerHTML = `<div class="box">
    <div class="f inside"><div class="tray"></div></div>
    <div class="disc"><canvas></canvas><i></i></div>
    <div class="cover">
      <div class="cv cv-front">
        <div class="band"><b>FERIN</b><span>${p.platform === "service" ? "repairs" : p.platform}</span></div>
        <div class="art">${cover}</div>
        <div class="ttl"><span>${p.title}</span><em>${p.label || p.platform}</em></div>
        <div class="rate"><b>FT</b><small>${p.year.slice(-4)}</small></div>
      </div>
      <div class="cv cv-in"></div>
    </div>
    <div class="f back"></div>
    <div class="f left spine"><div class="sp-band"></div><span>${p.title}</span><em>FT</em></div>
    <div class="f right"></div>
    <div class="f top"></div><div class="f bottom"></div></div>`;
  const cc = el.querySelector(".art canvas"); if (cc) drawArt(cc, p, 48, 60, 2);
  drawArt(el.querySelector(".disc canvas"), p, 40, 40, 2);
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
  const x = s * (a <= 1 ? a * 310 : 310 + (a - 1) * 190);
  const sc = 1 - Math.min(a, 3) * .1;
  return `translate3d(${x}px,0,${a ? -a * 170 : 80}px) rotateY(${-s * Math.min(a, 2) * 28}deg) scale(${sc})`;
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
    el.style.setProperty("--blur", `${Math.min(a, 3) * 1.6}px`);
    el.style.setProperty("--dim", `${1 - Math.min(a, 3) * .17}`);
    el.style.transform = o === null ? "translate3d(0,0,-900px)" : baseTransform(o);
  });
  const p = list[idx]; if (!p) return;
  root.style.setProperty("--accent", p.color);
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
  idx = (i + list.length) % list.length; blip(520 + idx * 40, .04); layout();
}
// selected cart floats and follows the pointer (on the inner box, so carousel moves stay smooth)
let t0 = performance.now(), lastBox = null;
(function loop(t) {
  tilt.x += (tiltT.x - tilt.x) * .08; tilt.y += (tiltT.y - tilt.y) * .08;
  const p = list[idx], el = p && carts.get(p), box = el && el.firstElementChild;
  if (lastBox && lastBox !== box) lastBox.style.transform = "";
  if (box && !busy && view === "library") {
    const k = reduce ? 0 : 1, s = (t - t0) / 1000;
    box.style.transform = `translateY(${(-6 - Math.sin(s * 1.6) * 6) * k}px) rotateY(${tilt.x * 26 + Math.sin(s * .7) * 7 * k}deg) rotateX(${-tilt.y * 12 + 3}deg)`;
    lastBox = box;
  }
  requestAnimationFrame(loop);
})(t0);
addEventListener("pointermove", e => { tiltT.x = e.clientX / innerWidth - .5; tiltT.y = e.clientY / innerHeight - .5; });

document.querySelectorAll("[data-move]").forEach(b => b.onclick = () => select(idx + +b.dataset.move));
$("#aOpen").onclick = () => open(list[idx]);

// wheel + swipe on the stage
let wheelLock = 0;
$("#stage").addEventListener("wheel", e => {
  e.preventDefault(); const now = Date.now(); if (now - wheelLock < 220) return;
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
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
    // 1) everything else fades back, the disc slot rises out of the shelf floor
    document.body.classList.add("inserting");
    carts.forEach(c => { if (c !== el) { c.style.setProperty("--dim", ".12"); c.style.setProperty("--blur", "6px"); } });
    const box = el.firstElementChild, cov = el.querySelector(".cover"), disc = el.querySelector(".disc"), H = el.offsetHeight;
    box.style.transition = "transform .16s ease-out"; box.style.transform = "";
    // 2) lift a little and swing the case open
    el.style.transition = "transform .22s cubic-bezier(.2,.8,.3,1)";
    el.style.transform = "translate3d(0,-26px,110px) scale(1.03)";
    blip(900, .03, "square", .03);
    cov.style.transition = "transform .26s cubic-bezier(.3,.9,.4,1)";
    cov.style.transform = "rotateY(-145deg)";
    await wait(230);
    // 3) the disc pops out, spinning, and drops into the slot
    disc.style.transition = "transform .12s ease-out";
    disc.style.transform = "translate3d(0,-10px,26px) rotate(90deg)";
    await wait(110);
    disc.style.transition = "transform .24s cubic-bezier(.55,0,.9,.45)";
    disc.style.transform = `translate3d(0,${H * .95}px,26px) rotate(400deg)`;
    await wait(230);
    // 4) it clicks in: sound, slot light, a tiny jolt
    blip(140, .09, "triangle", .12); blip(1700, .03, "square", .04);
    document.body.classList.add("clicked");
    await wait(140);
  }
  root.style.setProperty("--accent", p.color);
  await rift(p.color, () => { renderProject(p); show("screen"); document.body.classList.remove("inserting", "clicked"); });
  history.replaceState(null, "", `#/p/${p.id}`);
  busy = false;
}
function show(v) {
  view = v === "screen" ? "screen" : "library";
  screen.hidden = view !== "screen"; $("#library").hidden = view === "screen";
  if (view === "screen") { screen.scrollTop = 0;}
}
async function back() {
  if (busy || view !== "screen") return; busy = true; blip(300, .08);
  const p = list[idx];
  await rift(p ? p.color : "#e8c46a", () => { carts.forEach(el => { el.style.transition = ""; el.firstElementChild.style.transition = ""; el.querySelectorAll(".cover,.disc").forEach(n => { n.style.transition = "none"; n.style.transform = ""; }); }); show("library"); fitRing(); layout(); });
  history.replaceState(null, "", location.pathname);
  busy = false;
}
$("#back").onclick = back;

function renderProject(p) {
  const i = P.indexOf(p);
  if (!list.includes(p)) { shelf = "all"; list = P.slice(); tabs.querySelectorAll(".tab").forEach(t => t.setAttribute("aria-selected", t.dataset.k === "all")); }
  idx = list.indexOf(p);
  const imgs = p.images || [];
  const btn = (href, k, label) => href ? `<a class="act" href="${href}" target="_blank" rel="noopener"><b>${k}</b> ${label}</a>` : "";
  body.innerHTML = `
    <div>
      ${tv("", imgs.length > 1 ? imgs.length : 1)}
      <div class="crt-cap"><span><i></i>${p.id}.cart</span><span class="capt">${imgs.length ? imgs[0][1] : "no capture yet"}</span></div>
      ${imgs.length > 1 ? `<div class="thumbs">${imgs.map(([src, cap], n) => `<button class="thumb${n ? "" : " on"}" data-n="${n}" title="${cap}"><img src="${src}" alt="${cap}" loading="lazy"></button>`).join("")}</div>` : ""}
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
  const cv = body.querySelector(".crt-in canvas");
  if (imgs.length) pixelReveal(cv, imgs[0][0], p); else drawArt(cv, p, 96, 60, 3);
  staticBurst(320);
  const go = n => {
    n = (n + imgs.length) % imgs.length;
    body.querySelectorAll(".thumb").forEach(t => t.classList.toggle("on", +t.dataset.n === n));
    const [src, cap] = imgs[n];
    body.querySelector(".capt").textContent = cap; blip(800, .03); blip(220, .05, "sawtooth", .02);
    channel(n); staticBurst(220); pixelReveal(cv, src, p, true);
  };
  body.querySelectorAll(".thumb").forEach(b => b.onclick = () => go(+b.dataset.n));
  body.querySelectorAll(".knob").forEach(k => k.onclick = () => imgs.length > 1 && go(ch + (+k.dataset.d)));
}
async function swapTo(p) {
  if (busy) return; busy = true; blip(600, .05);
  await rift(p.color, () => { root.style.setProperty("--accent", p.color); renderProject(p); screen.scrollTop = 0; });
  history.replaceState(null, "", `#/p/${p.id}`); busy = false;
}
/* the CRT TV the screenshots play on */
let ch = 0;
function tv(cls, n) {
  ch = 0;
  return `<div class="tv ${cls}">
    <div class="tv-ears" aria-hidden="true"><i></i><i></i></div>
    <div class="tv-body">
      <div class="crt"><div class="crt-in"><canvas></canvas><canvas class="static" width="160" height="100"></canvas><span class="osd">CH 01</span></div></div>
      <div class="tv-side">
        <button class="knob" data-d="1" aria-label="Next picture"${n > 1 ? "" : " disabled"}><i></i></button>
        <button class="knob sm" data-d="-1" aria-label="Previous picture"${n > 1 ? "" : " disabled"}><i></i></button>
        <span class="grill" aria-hidden="true"></span>
        <span class="led" aria-hidden="true"></span>
      </div>
    </div>
    <div class="tv-legs" aria-hidden="true"><i></i><i></i></div>
  </div>`;
}
function channel(n) {
  ch = n;
  const osd = body.querySelector(".osd"); if (osd) { osd.textContent = "CH " + String(n + 1).padStart(2, "0"); osd.classList.remove("show"); void osd.offsetWidth; osd.classList.add("show"); }
  body.querySelectorAll(".knob").forEach((k, i) => k.style.setProperty("--rot", (n * (i ? -40 : 45)) + "deg"));
}
// a short burst of TV static (cheap: 160x100 canvas, a few frames)
function staticBurst(ms) {
  const c = body.querySelector(".static"); if (!c || reduce) return;
  const x = c.getContext("2d"), d = x.createImageData(160, 100), t0 = performance.now();
  c.style.opacity = 1;
  (function f(t) {
    const k = (t - t0) / ms; if (k >= 1) { c.style.opacity = 0; return; }
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255 | 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); c.style.opacity = 1 - k * k; requestAnimationFrame(f);
  })(t0);
}
// image comes in slightly soft-blocky for a moment, then sharp
function pixelReveal(cv, src, p, keep) {
  if (!keep) drawArt(cv, p, 96, 60, 3);
  const img = new Image(); img.src = src;
  img.onload = () => {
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
}

/* ---------------- profile + mail ---------------- */
async function openApp(kind) {
  if (busy) return; busy = true; blip(700, .06);
  if (view === "library" && !reduce) { document.body.classList.add("leaving"); await wait(140); }
  await rift("#efe6d2", () => {
    document.body.classList.remove("leaving");
    root.style.setProperty("--accent", "#e8c46a");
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
      staticBurst(320); pixelReveal(body.querySelector("canvas"), ME.photo, { id: "me", body: "#1d1a26", color: "#e8c46a", icon: ME.icon });
    } else body.innerHTML = `
      <div class="detail" style="grid-column:1/-1;max-width:680px">
        <p class="meta" style="justify-content:flex-start"><span>mail</span></p>
        <h2><span>Say hi.</span></h2>
        <p class="about">${ME.mail}</p>
        <div class="actions">${links}</div>
      </div>`;
    show("screen");
  });
  history.replaceState(null, "", `#/${kind}`);
  busy = false;
}
document.querySelectorAll("[data-open]").forEach(b => b.onclick = () => openApp(b.dataset.open));

/* ---------------- keyboard ---------------- */
document.addEventListener("pointerup", e => { const b = e.target.closest?.("#stage button, #shelves button"); if (b) b.blur(); });
addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (!$("#boot").classList.contains("gone")) { if (k === "enter" || k === " " || k === "a") { e.preventDefault(); startGame(); } return; }
  if (view === "screen") {
    if (k === "escape" || k === "b" || k === "backspace") { e.preventDefault(); back(); }
    else if (k === "arrowright" || k === "arrowleft") { const kn = $(`.knob[data-d="${k === "arrowright" ? 1 : -1}"]`); if (kn && !kn.disabled) { e.preventDefault(); kn.click(); } }
    return;
  }
  if (busy) return;
  if (k === "arrowright") { e.preventDefault(); select(idx + 1); }
  else if (k === "arrowleft") { e.preventDefault(); select(idx - 1); }
  else if (k === "arrowup") { e.preventDefault(); shiftShelf(-1); }
  else if (k === "arrowdown") { e.preventDefault(); shiftShelf(1); }
  else if (k === "enter" || k === "a" || k === " ") {
    const f = document.activeElement;
    // let Enter press a focused link or a non-shelf button (profile, mail, source...) like normal
    if (k !== "a" && f && f !== document.body && f.matches("a, button") && !f.closest("#stage, #shelves, .cart")) return;
    e.preventDefault(); open(list[idx]);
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
  const DPR = Math.min(2, devicePixelRatio || 1);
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
    bx.fillStyle = "rgba(13,12,18,.35)"; bx.fillRect(0, 0, W, H);
    // warp streaks (a nod to the YSES site)
    bx.strokeStyle = "#9fb4d855"; bx.lineWidth = DPR;
    const warp = Math.max(0, 1 - t / 1800);
    stars.forEach(s => {
      s.r += s.v * (1 + warp * 8); if (s.r > Math.max(W, H)) s.r = 0;
      const x = W / 2 + Math.cos(s.a) * s.r, y = H / 2 + Math.sin(s.a) * s.r, l = 4 + warp * 40;
      bx.beginPath(); bx.moveTo(x, y); bx.lineTo(x - Math.cos(s.a) * l, y - Math.sin(s.a) * l); bx.stroke();
    });
    const sweep = t > 1500 ? ((t - 1500) % 3200) / 3200 * W * 1.6 - W * .3 : -1e9;
    blocks.forEach(b => {
      const k = reduce ? 1 : Math.min(1, Math.max(0, (t - b.d) / 1100)), e = 1 - Math.pow(1 - k, 4);
      let x = b.sx + (b.tx - b.sx) * e, y = b.sy + (b.ty - b.sy) * e;
      const near = Math.max(0, 1 - Math.abs(x + (y - by0) * .5 - sweep) / (S * 6));
      bx.fillStyle = k < 1 ? "#e8c46a" : near > 0 ? `rgb(${239 + 16 * near | 0},${230 + 22 * near | 0},${210 + 30 * near | 0})` : "#efe6d2";
      bx.fillRect(x, y, S - DPR, S - DPR);
    });
    requestAnimationFrame(f);
  })(start);
}
async function startGame() {
  if (boot.classList.contains("gone") || busy) return;
  busy = true; blip(523, .08); setTimeout(() => blip(784, .14), 90);
  sessionStorage.setItem("booted", "1");
  await rift("#e8c46a", () => { boot.classList.add("gone"); booting = false; });
  busy = false; route();
}
boot.onclick = startGame;

/* ---------------- routing ---------------- */
function route() {
  const h = location.hash;
  const m = h.match(/^#\/p\/(.+)$/);
  if (m) { const p = P.find(q => q.id === m[1]); if (p) return open(p, true); }
  if (h === "#/profile" || h === "#/mail") return openApp(h.slice(2));
}
function wait(ms) { return new Promise(r => setTimeout(r, ms)); }

addEventListener("hashchange", () => { if (location.hash) route(); else if (view === "screen") back(); });
function fitRing() {
  const st = $("#stage"), h = st.clientHeight, w = st.clientWidth;
  const sc = Math.max(.4, Math.min(1.25, (h - 20) / 390, w / (w < 600 ? 500 : 820)));
  $("#ring").style.setProperty("--fit", sc);
}
addEventListener("resize", fitRing); fitRing();
setShelf("all"); layout();
if (sessionStorage.getItem("booted") || location.hash) { boot.classList.add("gone"); booting = false; route(); }
else runBoot();
})();
