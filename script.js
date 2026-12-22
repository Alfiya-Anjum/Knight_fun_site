(() => {
  "use strict";

  /* ================= config ================= */
  const FRAME_COUNT = 301;
  const framePath = i => `frames/f${String(i + 1).padStart(3, "0")}.webp`;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const narrowMQ = matchMedia("(max-width:760px), (max-aspect-ratio:4/5)");

  /* ================= elements ================= */
  const tale = document.getElementById("tale");
  const canvas = document.getElementById("frameCanvas");
  const ctx = canvas.getContext("2d");
  const loader = document.getElementById("loader");
  const loaderFill = document.getElementById("loaderFill");
  const loaderPct = document.getElementById("loaderPct");
  const bladeFill = document.getElementById("bladeFill");
  const overlays = [...document.querySelectorAll(".stage [data-from]")];
  /* ================= preload frames ================= */
  const frames = new Array(FRAME_COUNT);
  let loaded = 0;
  document.body.classList.add("loading");

  function onFrameDone() {
    loaded++;
    const pct = Math.round((loaded / FRAME_COUNT) * 100);
    loaderFill.style.width = pct + "%";
    loaderPct.textContent = pct + "%";
    if (loaded === 1) requestDraw(true);
    if (loaded === FRAME_COUNT) {
      setTimeout(() => {
        loader.classList.add("done");
        document.body.classList.remove("loading");
      }, 350);
    }
  }
  for (let i = 0; i < FRAME_COUNT; i++) {
    const img = new Image();
    img.decoding = "async";
    img.onload = onFrameDone;
    img.onerror = onFrameDone;
    img.src = framePath(i);
    frames[i] = img;
  }

  // nearest frame that has actually finished loading
  function getFrame(i) {
    for (let d = 0; d < FRAME_COUNT; d++) {
      const a = frames[i - d], b = frames[i + d];
      if (a && a.complete && a.naturalWidth) return a;
      if (b && b.complete && b.naturalWidth) return b;
    }
    return null;
  }

  /* ================= canvas sizing ================= */
  function sizeCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    requestDraw(true);
  }

  /* The video is tall (9:16) and a laptop screen is wide, so only a horizontal band
     of each frame fits. This "camera" says where that band is centred (0 = top of
     the frame, 1 = bottom) at different points in the video, so the crown, the
     butterfly, the sword and finally the castle stay in view. */
  const CAMERA = [
    [0, 0.34],    // crown + gauntlet close-up
    [60, 0.40],   // butterfly on the hand
    [120, 0.38],  // helmet + butterfly
    [170, 0.37],  // pulling back into the meadow
    [215, 0.38],  // knight and sword
    [255, 0.33],
    [300, 0.26],  // tilt up to the castle on the hill
  ];
  function cameraY(f) {
    for (let k = 1; k < CAMERA.length; k++) {
      const [f1, y1] = CAMERA[k], [f0, y0] = CAMERA[k - 1];
      if (f <= f1) {
        const t = (f - f0) / (f1 - f0), e = t * t * (3 - 2 * t);
        return y0 + (y1 - y0) * e;
      }
    }
    return CAMERA[CAMERA.length - 1][1];
  }

  // draw only the visible part of the frame (sharper and cheaper than drawing it all)
  function drawCover(c, w, h, img, focusY) {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const cr = w / h;
    let sw, sh, sx, sy;
    if (iw / ih > cr) { sh = ih; sw = ih * cr; sx = (iw - sw) / 2; sy = 0; }
    else {
      sw = iw; sh = iw / cr; sx = 0;
      sy = Math.min(ih - sh, Math.max(0, focusY * ih - sh / 2));
    }
    c.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  }

  /* ================= scroll → frame ================= */
  let target = 0, current = 0, lastDrawn = -1, lastImg = null, forceDraw = false;

  function taleProgress() {
    const r = tale.getBoundingClientRect();
    const span = r.height - innerHeight;
    return Math.min(1, Math.max(0, -r.top / span));
  }

  function draw(idx) {
    const img = getFrame(idx);
    if (!img) return;
    ctx.imageSmoothingQuality = "high";
    drawCover(ctx, canvas.width, canvas.height, img, cameraY(idx));
    lastDrawn = idx;
    lastImg = img;
  }

  function requestDraw(force) { if (force) forceDraw = true; }

  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  function updateOverlays(p) {
    const narrow = narrowMQ.matches;
    const FADE = 0.03;
    for (const el of overlays) {
      const from = +el.dataset.from, to = +el.dataset.to;
      const inV = el.hasAttribute("data-hold-start") ? 1 : smooth(from, from + FADE, p);
      const outV = el.hasAttribute("data-hold-end") ? 1 : 1 - smooth(to - FADE, to, p);
      const o = Math.min(inV, outV);
      // slide up while entering, drift up further while leaving
      const y = (1 - inV) * 40 - (1 - outV) * 40;
      el.style.opacity = o.toFixed(3);
      el.style.transform = narrow ? `translateY(${y}px)` : `translateY(calc(-50% + ${y}px))`;
      el.style.visibility = o < 0.01 ? "hidden" : "visible";
    }
  }

  function updateSword() {
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = max > 0 ? scrollY / max : 0;
    bladeFill.setAttribute("height", (170 * p).toFixed(1));
  }

  function tick() {
    const p = taleProgress();
    target = p * (FRAME_COUNT - 1);
    current += (target - current) * (reduceMotion ? 1 : 0.16);
    if (Math.abs(target - current) < 0.01) current = target;
    const idx = Math.round(current);
    // redraw when the frame changes, or when a better (exact) frame has finished loading
    if (idx !== lastDrawn || forceDraw || getFrame(idx) !== lastImg) { draw(idx); forceDraw = false; }
    updateOverlays(p);
    updateSword();
    requestAnimationFrame(tick);
  }

  addEventListener("resize", sizeCanvases);
  sizeCanvases();
  requestAnimationFrame(tick);

  /* ================= golden motes ================= */
  const motes = document.getElementById("motes");
  const mx = motes.getContext("2d");
  let parts = [];
  function sizeMotes() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    motes.width = innerWidth * dpr;
    motes.height = innerHeight * dpr;
    mx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = reduceMotion ? 0 : Math.round(Math.min(90, (innerWidth * innerHeight) / 18000));
    parts = Array.from({ length: n }, () => newMote(true));
  }
  function newMote(anywhere) {
    return {
      x: Math.random() * innerWidth,
      y: anywhere ? Math.random() * innerHeight : innerHeight + 10,
      r: Math.random() * 1.8 + 0.4,
      vy: Math.random() * 0.35 + 0.12,
      sway: Math.random() * 2 * Math.PI,
      swaySpeed: Math.random() * 0.01 + 0.004,
      a: Math.random() * 0.6 + 0.2,
      tw: Math.random() * 0.03 + 0.01,
    };
  }
  function drawMotes() {
    mx.clearRect(0, 0, innerWidth, innerHeight);
    for (const m of parts) {
      m.y -= m.vy;
      m.sway += m.swaySpeed;
      m.x += Math.sin(m.sway) * 0.35;
      m.a += Math.sin(m.sway * 3) * m.tw * 0.3;
      if (m.y < -10) Object.assign(m, newMote(false));
      const alpha = Math.max(0.05, Math.min(0.85, m.a));
      const g = mx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 4);
      g.addColorStop(0, `rgba(255,232,170,${alpha})`);
      g.addColorStop(1, "rgba(255,200,110,0)");
      mx.fillStyle = g;
      mx.beginPath();
      mx.arc(m.x, m.y, m.r * 4, 0, Math.PI * 2);
      mx.fill();
    }
    requestAnimationFrame(drawMotes);
  }
  addEventListener("resize", sizeMotes);
  sizeMotes();
  requestAnimationFrame(drawMotes);

  /* ================= reveal on scroll ================= */
  const io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }, { threshold: 0.18 });
  document.querySelectorAll(".reveal").forEach(el => io.observe(el));

  /* ================= the oath ================= */
  const EPITHETS = [
    "the Gentle", "the Unbroken", "Keeper of Butterflies", "of the Rose Fields",
    "the Dawnbringer", "Warden of the Golden Hour", "the Quiet Blade", "Shield of the Meadow",
    "the Ever-Patient", "Friend of Small Wings",
  ];
  const VOWS = [
    "May your blade rest more often than it rises.",
    "May every road you walk lead someone home.",
    "May your crown be heavy, and your hand be light.",
    "May the flowers forget every battle you fight.",
    "May even the butterflies trust you.",
  ];
  const pick = a => a[Math.floor(Math.random() * a.length)];

  const form = document.getElementById("oathForm");
  const decree = document.getElementById("decree");
  form.addEventListener("submit", e => {
    e.preventDefault();
    const name = document.getElementById("oathName").value.trim().replace(/\s+/g, " ");
    if (!name) return;
    const title = document.getElementById("oathTitle").value;
    document.getElementById("decreeName").textContent = `Arise, ${title} ${name}`;
    document.getElementById("decreeEpithet").textContent = pick(EPITHETS);
    document.getElementById("decreeVow").textContent = pick(VOWS);
    decree.hidden = false;
    decree.style.animation = "none"; void decree.offsetWidth; decree.style.animation = "";
    const r = form.querySelector("button").getBoundingClientRect();
    releaseButterflies(r.left + r.width / 2, r.top + r.height / 2, 14);
  });

  const BFLY_COLORS = [["#f08a24", "#ffcf6e"], ["#e3a33a", "#fff0b8"], ["#d9622b", "#ffb347"]];
  function butterflySVG([c1, c2]) {
    return `<svg viewBox="-14 -12 28 24">
      <g class="wl"><path d="M0 0 C-4 -12 -14 -12 -13 -4 C-12 2 -5 2 0 0 Z" fill="${c1}" stroke="#2a1a0a" stroke-width=".8"/>
        <path d="M0 1 C-3 8 -10 10 -10 5 C-10 2 -5 1 0 1 Z" fill="${c2}" stroke="#2a1a0a" stroke-width=".8"/></g>
      <g class="wr"><path d="M0 0 C4 -12 14 -12 13 -4 C12 2 5 2 0 0 Z" fill="${c1}" stroke="#2a1a0a" stroke-width=".8"/>
        <path d="M0 1 C3 8 10 10 10 5 C10 2 5 1 0 1 Z" fill="${c2}" stroke="#2a1a0a" stroke-width=".8"/></g>
      <ellipse cx="0" cy="1" rx="1" ry="5" fill="#2a1a0a"/></svg>`;
  }
  function releaseButterflies(x, y, n) {
    if (reduceMotion) return;
    for (let i = 0; i < n; i++) {
      const b = document.createElement("div");
      b.className = "bfly";
      b.innerHTML = butterflySVG(pick(BFLY_COLORS));
      b.style.left = x - 14 + "px";
      b.style.top = y - 12 + "px";
      document.body.appendChild(b);
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4;
      const dist = 260 + Math.random() * 420;
      const steps = 6, kf = [];
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const wob = Math.sin(t * Math.PI * 3 + i) * 50 * t;
        const dx = Math.cos(ang) * dist * t + wob;
        const dy = Math.sin(ang) * dist * t - 120 * t * t;
        const rot = Math.cos(ang) * 30 + Math.sin(t * 9 + i) * 20;
        const sc = 0.6 + Math.random() * 0.7;
        kf.push({ transform: `translate(${dx}px,${dy}px) rotate(${rot}deg) scale(${sc})`, opacity: t > 0.8 ? (1 - t) * 5 : 1 });
      }
      b.animate(kf, { duration: 2800 + Math.random() * 1800, easing: "cubic-bezier(.3,.6,.4,1)", delay: i * 60, fill: "both" })
        .onfinish = () => b.remove();
    }
  }
})();
