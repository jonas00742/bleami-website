"use strict";
/* Start page: draws the sky and handles time, slider and dragging. Colours: sky.js */

document.documentElement.classList.add("js");

// The colours and the related maths helpers are in sky.js

/* ---------- Readability ---------- */

const GRID = 6;   // The sky is computed at a sixth of the resolution and scaled up

// As faint as possible but still readable (above 4.5:1): lowest opacity for the text in an area
function faintest(area, isDark) {
  const w = small.width, d = image.data;
  const x0 = Math.floor(area.left / GRID), x1 = Math.min(Math.ceil(area.right / GRID), w);
  const y0 = Math.floor(area.top / GRID), y1 = Math.min(Math.ceil(area.bottom / GRID), small.height);
  let Y = isDark ? 1 : 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * w + x) * 4, h = luminance(LINEAR[d[i]], LINEAR[d[i + 1]], LINEAR[d[i + 2]]);
    Y = isDark ? Math.min(Y, h) : Math.max(Y, h);
  }
  const ground = srgb(Y), ink = isDark ? .04 : 1;
  for (let a = .66; a < 1; a += .02) {
    if (contrast(linear(mix(ground, ink, a)), Y) >= 4.8) return a.toFixed(2);
  }
  return 1;
}

/* ---------- Drawing ---------- */

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const skyCanvas = document.querySelector(".sky");
const g = skyCanvas.getContext("2d");
const small = document.createElement("canvas");
const smallCtx = small.getContext("2d");
const clock = document.querySelector("time");
const layout = document.querySelector(".layout");
const clockBox = document.querySelector(".clock"), backButton = document.querySelector("button");
const linesBox = document.querySelector(".lines"), lineDe = document.querySelector(".line"), lineEn = document.querySelector(".en");
const legalNav = document.querySelector("nav");
const themeColor = document.querySelector("meta[name=theme-color]");
const slider = document.querySelector("input");

// Finer than 8 bit, so the dithering below can blend between two colour steps
const FINE = new Float32Array(32769);
for (let i = 0; i <= 32768; i++) FINE[i] = 255 * srgb(i / 32768);
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => linear(i / 255));

// Like the real one, the starry sky rotates around a point, 15 degrees per hour. Visible while dragging.
// Always the same stars: angle, distance and size come from a fixed number sequence. Few are bright, many barely visible.
let stars = [], pole;
function sowStars() {
  pole = { x: viewW * .34, y: viewH * .12 };
  const spread = Math.hypot(Math.max(pole.x, viewW - pole.x), viewH - pole.y);
  let z = 20261228;
  const random = () => (z = (z * 48271) % 2147483647) / 2147483647;
  stars = Array.from({ length: Math.round(Math.PI * spread * spread / 3000) }, () => {
    const angle = random() * 2 * Math.PI, distance = Math.sqrt(random()) * spread, shine = random() ** 2.4, tone = random();
    return { angle, distance, shine, color: tone < .15 ? "255,226,196" : tone < .5 ? "205,220,255" : "236,241,255" };
  });
}
function drawStars(minute, night, s) {
  const rotation = minute / 1440 * 2 * Math.PI, clearRadius = track.r * mix(1.2, 4.5, s.light);
  for (const { angle, distance, shine, color } of stars) {
    const x = pole.x + Math.cos(angle - rotation) * distance, y = pole.y + Math.sin(angle - rotation) * distance;
    if (x < 0 || x > viewW || y < 0 || y > textTop) continue;
    if (x > clockArea.l && x < clockArea.r && y > clockArea.t && y < clockArea.b) continue;
    // Bright stars appear first. They fade towards the text and around the moon.
    const a = clamp(night * 1.7 - (1 - shine) * .7) * (.36 + .6 * shine) * (1 - smoothstep(textTop * .55, textTop, y))
            * (1 - s.opacity * (1 - smoothstep(track.r * .9, clearRadius, Math.hypot(x - s.x, y - s.y))));
    if (a < .02) continue;
    g.fillStyle = `rgba(${color},${a.toFixed(3)})`;
    g.beginPath(); g.arc(x, y, .5 + .95 * shine, 0, 7); g.fill();
  }
}

// Fine grain against colour banding: its own static layer above the sky
const grainLayer = document.querySelector(".grain");
{
  const grain = document.createElement("canvas");
  grain.width = grain.height = 256;
  const k = grain.getContext("2d"), d = k.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) {
    const n = Math.random() + Math.random() + Math.random() - 1.5;   // roughly normally distributed
    d.data[i] = d.data[i + 1] = d.data[i + 2] = n > 0 ? 255 : 0;
    d.data[i + 3] = Math.abs(n) * 6;
  }
  k.putImageData(d, 0, 0);
  grainLayer.style.backgroundImage = `url(${grain.toDataURL()})`;
}

let viewW = 0, viewH = 0, density = 1, track, clockArea, enArea, navArea, textTop, image, dither;

function measure() {
  viewW = document.body.clientWidth; viewH = document.body.clientHeight;
  density = Math.min(devicePixelRatio || 1, 2);
  skyCanvas.width = Math.round(viewW * density); skyCanvas.height = Math.round(viewH * density);
  small.width = Math.ceil(viewW / GRID); small.height = Math.ceil(viewH / GRID);
  image = smallCtx.createImageData(small.width, small.height);
  grainLayer.style.backgroundSize = 256 / Math.max(1, Math.round(devicePixelRatio || 1)) + "px";
  dither = new Float32Array(small.width * small.height);
  for (let i = 0; i < dither.length; i++) dither[i] = Math.random() + Math.random() - 1;

  clock.textContent ||= "00:00";   // placeholder for measuring
  // Position on the page, even while scrolled
  const boxOf = el => { const f = el.getBoundingClientRect(); return { left: f.left, right: f.right, top: f.top + scrollY, bottom: f.bottom + scrollY }; };
  // On phones the clock sits at the bottom near the text, so the sky needs no calm spot for it at the top
  const offscreen = { left: -1e5, right: -1e5, top: -1e5, bottom: -1e5 };
  const u = getComputedStyle(clockBox).position === "absolute" ? boxOf(clockBox) : offscreen;
  clockArea = { l: u.left - 16, r: u.right + 16, t: u.top - 12, b: u.bottom + 12 };
  textTop = boxOf(document.querySelector(".text")).top - 12;
  navArea = boxOf(legalNav);
  const e = boxOf(lineEn), t = boxOf(linesBox);
  enArea = { left: e.left, right: Math.min(t.right, e.left + 340), top: e.top, bottom: e.bottom };

  // The track of sun and moon stays above the text
  const r = clamp(Math.min(viewW, viewH) * (viewW < 700 ? .075 : .042), 22, 44);
  const margin = parseFloat(getComputedStyle(layout).paddingLeft);
  const low = Math.max(textTop - r - 20, viewH * .2);
  const high = Math.min(Math.max(viewH * .16, clockArea.b + r), low);
  track = { r, left: margin + r, right: viewW - margin - r, low, high };
  sowStars();

  // Clouds are soft: a small image scaled up by the browser looks the same and costs little
  for (const [canvas, ctx, scale] of [[cloudCanvas, cloudCtx, 1 / 3], [birdCanvas, birdCtx, density]]) {
    canvas.width = Math.round(viewW * scale); canvas.height = Math.round(textTop * scale);
    canvas.style.height = textTop + "px";
    ctx.setTransform(canvas.width / viewW, 0, 0, canvas.height / textTop, 0, 0);
  }
  windMinute = -1;
}

// Where are sun or moon, and how clearly do they show?
function celestialBody(minute) {
  const { isSun, p, elevation } = orbit(minute), h = idealMinute(minute) / 60;
  const opacity = isSun ? fadeWindow(h, 5.75, 6.2, 19.35, 19.8) : 1 - fadeWindow(h, 4.4, 5.1, 20.6, 21.1);
  return { isSun, opacity, elevation, p, light: isSun ? 1 : moonLight(), x: mix(track.left, track.right, p), y: mix(track.low, track.high, elevation) };
}

// "side" glides from 0 to 1 when the text colour changes, so the sky does not jump
function draw(minute, side) {
  const stops = skyAt(minute), s = celestialBody(minute), h = idealMinute(minute) / 60;
  // Right after the switch the sky behind the text stays close to the limit and only then opens up
  const ceiling = MIN_BEHIND_DARK + 6 * Math.max(lowerLuminance(stops) - THRESHOLD, 0);
  const low = 1 - smoothstep(.1, .6, s.elevation);     // 1 = sun just above the horizon

  const core = s.isSun ? [1, mix(.97, .6, low), mix(.86, .26, low)] : [.71, .76, .85];
  // High up the halo is cool white (otherwise it looks violet on blue), golden in the middle, orange low down
  const [from, to, u] = low < .5 ? [[.5, .79, 1], [1, .84, .55], low * 2] : [[1, .84, .55], [1, .34, .07], low * 2 - 1];
  const halo = s.isSun ? from.map((c, i) => mix(c, to[i], u)) : [.2, .34, .66];
  const strength = s.opacity * (s.isSun ? 1 : .3 * s.light);
  const spread = s.isSun ? .07 * (1 - .85 * low) : .03;

  // Twilight glow on the horizon: left in the morning, right in the evening
  const dawn = Math.exp(-(((h - 5.9) / .8) ** 2)), dusk = Math.exp(-(((h - 19.35) / .75) ** 2));
  const glow = h < 12 ? { a: .42 * dawn, x: viewW * .12, f: [1, .36, .17] } : { a: .46 * dusk, x: viewW * .88, f: [1, .24, .05] };

  const w = small.width, rows = small.height, d = image.data;
  const fx = viewW / w, fy = viewH / rows, fade = viewH * .34, clockFade = 40;
  // The glow falls off to the sides and upwards: the share per column is computed up front
  const glowColumn = new Float64Array(w);
  for (let k = 0; k < w; k++) glowColumn[k] = Math.exp(-2 * (((k + .5) * fx - glow.x) / (viewW * .7)) ** 2);
  for (let j = 0, i = 0; j < rows; j++) {
    const y = (j + .5) * fy;
    const row = fromOklab(colorAt(stops, y / viewH));
    const wBottom = smoothstep(textTop - fade, textTop, y);
    const glowRow = glow.a * Math.exp(-2 * ((y - viewH) / (viewH * .34)) ** 2);
    const dy = Math.max(clockArea.t - y, 0, y - clockArea.b);
    for (let k = 0; k < w; k++, i += 4) {
      const x = (k + .5) * fx;
      let r = row[0], gr = row[1], b = row[2];
      // Distance to the clock: the halo is toned down there so the digits stay readable
      const dx = Math.max(clockArea.l - x, 0, x - clockArea.r);
      const toClock = Math.sqrt(dx * dx + dy * dy);

      if (glow.a > .004) {
        const a = glowRow * glowColumn[k];
        r += (glow.f[0] - r) * a; gr += (glow.f[1] - gr) * a; b += (glow.f[2] - b) * a;
      }
      if (strength > 0) {
        const e = Math.sqrt((x - s.x) ** 2 + (y - s.y) ** 2) / track.r;
        const a = strength * (.3 + .7 * smoothstep(0, 340, toClock)) * (.5 * Math.exp(-((e / 2) ** 2)) + .2 * Math.exp(-e / 3.2) + spread * Math.exp(-e / 10));
        r += (halo[0] - r) * a; gr += (halo[1] - gr) * a; b += (halo[2] - b) * a;
      }

      // Text behind the clock is always light
      const wClock = 1 - smoothstep(0, clockFade, toClock);
      if (wClock > 0) {
        const Y = luminance(r, gr, b);
        if (Y > MAX_BEHIND_LIGHT) { const f = 1 - wClock * (1 - MAX_BEHIND_LIGHT / Y); r *= f; gr *= f; b *= f; }
      }
      if (wBottom > 0) {
        const Y = luminance(r, gr, b);
        const forLight = Math.min(Y, MAX_BEHIND_LIGHT), forDark = clamp(Y, MIN_BEHIND_DARK, ceiling);
        const f = mix(1, mix(forLight, forDark, side) / Y, wBottom);   // hue stays, only the luminance changes
        r = Math.min(r * f, 1); gr = Math.min(gr * f, 1); b = Math.min(b * f, 1);
      }
      const n = dither[i >> 2];
      d[i] = FINE[r * 32768 | 0] + n; d[i + 1] = FINE[gr * 32768 | 0] + n; d[i + 2] = FINE[b * 32768 | 0] + n; d[i + 3] = 255;
    }
  }
  smallCtx.putImageData(image, 0, 0);

  g.setTransform(density, 0, 0, density, 0, 0);
  g.drawImage(small, 0, 0, w, rows, 0, 0, viewW, viewH);

  const night = 1 - fadeWindow(h, 3.6, 5, 20.8, 23);
  if (night > 0) drawStars(minute, night, s);

  if (s.opacity > 0) drawDisc(s, core);

  const isDark = side >= .5;
  layout.style.setProperty("--bottom-text", isDark ? "var(--dark)" : "var(--light)");
  layout.style.setProperty("--faint-en", faintest(enArea, isDark));
  layout.style.setProperty("--faint-nav", faintest(navArea, isDark));
  showLine(minute);
  // Middle of the top and bottom row. Whole pixels, otherwise the colour channels shift on odd widths.
  const css = p => `rgb(${d[p * 4]},${d[p * 4 + 1]},${d[p * 4 + 2]})`, middle = w >> 1, topColor = css(middle), bottomColor = css((rows - 1) * w + middle);
  if (themeColor.content !== topColor) themeColor.content = topColor;
  document.documentElement.style.background = bottomColor;
  startWind();
  const m = mod(Math.round(minute));
  const time = String(m / 60 | 0).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  if (clock.dateTime !== time) {
    clock.dateTime = time;
    clock.innerHTML = time.replace(":", "<span>:</span>");
  }
}

// A disc with a soft edge
function fillDisc(ctx, x, y, r, core) {
  const rgb = core.map(c => Math.round(255 * srgb(c))).join(), color = a => `rgba(${rgb},${a})`;
  const v = ctx.createRadialGradient(x, y, 0, x, y, r * 1.14);
  v.addColorStop(0, color(1));
  v.addColorStop(.8, color(1));
  v.addColorStop(.86, color(.8));
  v.addColorStop(.91, color(.34));
  v.addColorStop(.96, color(.1));
  v.addColorStop(1, color(0));
  ctx.fillStyle = v;
  ctx.beginPath(); ctx.arc(x, y, r * 1.14, 0, 7); ctx.fill();
}

function drawDisc(s, core) {
  g.save();
  if (s.isSun) {
    g.globalAlpha = s.opacity;
    fillDisc(g, s.x, s.y, track.r, core);
  } else {
    const r = track.r * .8 * 1.14, picture = moonPicture(core);
    g.globalAlpha = s.opacity * .88;
    g.translate(s.x, s.y); g.rotate(moonTilt(s.p) * RAD);
    g.drawImage(picture, -r, -r, 2 * r, 2 * r);
  }
  g.restore();
}

// The moon in its current phase, only painted again when the phase or the size changes
const moonCanvas = document.createElement("canvas");
let moonPainted = "";
function moonPicture(core) {
  const size = Math.ceil(track.r * .8 * 1.14 * 2 * density), key = size + "/" + moon;
  if (key === moonPainted) return moonCanvas;
  moonPainted = key;
  moonCanvas.width = moonCanvas.height = size;
  const k = moonCanvas.getContext("2d"), c = size / 2, r = c / 1.14;
  fillDisc(k, c, c, r, core);
  // The lunar maria, only hinted at
  k.globalCompositeOperation = "source-atop";
  for (const [mx, my, mr, a] of [[-.3, -.36, .42, .24], [.22, -.34, .3, .2], [.36, .02, .34, .18], [-.5, .08, .36, .16], [.06, .46, .26, .12]]) {
    const x = c + mx * r, y = c + my * r, f = k.createRadialGradient(x, y, 0, x, y, mr * r);
    f.addColorStop(0, `rgba(92,108,140,${a})`);
    f.addColorStop(.55, `rgba(92,108,140,${a * .7})`);
    f.addColorStop(1, "rgba(92,108,140,0)");
    k.fillStyle = f;
    k.fillRect(x - mr * r, y - mr * r, 2 * mr * r, 2 * mr * r);
  }
  // A ball lit from the side: the waxing moon shines on the right. A trace of the dark side stays visible.
  const lightX = Math.sin(moon * RAD), lightZ = -Math.cos(moon * RAD), pixels = k.getImageData(0, 0, size, size), d = pixels.data;
  for (let y = 0, i = 3; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    const nx = (x + .5 - c) / r, ny = (y + .5 - c) / r, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    d[i] *= mix(.07, 1, smoothstep(-.04, .2, nx * lightX + nz * lightZ));
  }
  k.putImageData(pixels, 0, 0);
  return moonCanvas;
}

/* ---------- Clouds and birds ---------- */

const cloudCanvas = document.querySelector(".air"), cloudCtx = cloudCanvas.getContext("2d");
const birdCanvas = document.querySelector(".birds"), birdCtx = birdCanvas.getContext("2d");
let windFrame = 0, windTimeout = 0, windMinute = -1, cloudsDrawnAt = 0, birdsDrawnAt = 0;

// Light on the clouds: hour, upper colour, lower colour, opacity. At night the sky belongs to the stars.
const CLOUD_LIGHT = [
  [4.6, [90, 96, 140], [120, 104, 140], 0],
  [5.2, [128, 112, 156], [190, 130, 150], .45],
  [5.8, [214, 160, 176], [255, 170, 130], .75],
  [6.6, [255, 222, 196], [255, 206, 160], .8],
  [8, [255, 250, 242], [255, 244, 230], .8],
  [12, [255, 255, 255], [255, 255, 255], .8],
  [16.5, [255, 250, 240], [255, 240, 218], .8],
  [18.3, [255, 228, 196], [255, 204, 140], .85],
  [19.3, [250, 178, 150], [255, 150, 96], .85],
  [19.9, [190, 120, 150], [226, 124, 120], .65],
  [20.5, [110, 96, 146], [150, 104, 140], .3],
  [21.1, [80, 84, 130], [100, 90, 130], 0],
];
function cloudLight(h) {
  if (h <= CLOUD_LIGHT[0][0] || h >= CLOUD_LIGHT.at(-1)[0]) return null;
  const i = CLOUD_LIGHT.findIndex(l => l[0] > h), a = CLOUD_LIGHT[i - 1], b = CLOUD_LIGHT[i], u = (h - a[0]) / (b[0] - a[0]);
  const color = k => a[k].map((c, j) => Math.round(mix(c, b[k][j], u))).join();
  return { upper: color(1), lower: color(2), opacity: .86 * mix(a[3], b[3], u) };
}

// A seamlessly repeating strip of veil clouds. Computed in small chunks so nothing stutters.
let cloud = null, cloudSince = 0;
{
  const W = 768, Z = 288, table = Float32Array.from({ length: 4096 }, Math.random);
  const lattice = (x, y) => table[(Math.imul(x, 374761393) + Math.imul(y, 668265263) >>> 13) & 4095];
  const noise = (x, y, period) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), u = smoothstep(0, 1, x - x0), v = smoothstep(0, 1, y - y0);
    const l = mod(x0, period), r = (l + 1) % period;
    return mix(mix(lattice(l, y0), lattice(r, y0), u), mix(lattice(l, y0 + 1), lattice(r, y0 + 1), u), v);
  };
  const layers = (x, y, period, n) => {
    let s = 0, a = .5, total = 0;
    for (let i = 0; i < n; i++) { s += a * noise(x, y + i * 31, period); total += a; x *= 2; y *= 2; period *= 2; a *= .5; }
    return s / total;
  };
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = Z;
  const f = canvas.getContext("2d"), pixels = f.createImageData(W, Z), px = pixels.data;
  let row = 0;
  const step = () => {
    for (const end = Math.min(row + 8, Z); row < end; row++) for (let i = 0; i < W; i++) {
      const u = i / W, v = row / Z;
      const cluster = smoothstep(.49, .77, layers(u * 3, v * 2.4 + 50, 3, 3));
      let opacity = 0;
      if (cluster > 0) {   // no fibres needed outside the cloud groups
        const bend = layers(u * 3, v * 2, 3, 2) - .5;
        opacity = 255 * cluster * smoothstep(.26, .8, layers(u * 5 + bend * 1.6, v * 15 + bend * 7, 5, 4));
      }
      const p = (row * W + i) * 4;
      px[p] = px[p + 1] = px[p + 2] = 255; px[p + 3] = opacity;
    }
    if (row < Z) return setTimeout(step);
    f.putImageData(pixels, 0, 0);
    cloud = canvas; cloudSince = performance.now(); startWind();
  };
  setTimeout(step, 60);
}

function drawClouds(t, l, minute) {
  const fadeIn = reducedMotion.matches ? 1 : smoothstep(0, 1600, t - cloudSince), wind = reducedMotion.matches ? 0 : t * .0026;
  const s = celestialBody(minute);
  for (const [size, speed, weight] of [[1, 1, 1], [1.7, .55, .6]]) {
    const z = textTop * size, w = Math.max(viewW * 1.15, textTop * 2.3) * size;
    cloudCtx.globalAlpha = weight;
    for (let x = ((wind + minute / 60 * viewW * .1) * speed + 300 * size) % w - w; x < viewW; x += w) if (x + w > 0) cloudCtx.drawImage(cloud, x, (textTop - z) * .3, w, z);
  }
  cloudCtx.globalAlpha = 1;
  const fill = (type, style) => { cloudCtx.globalCompositeOperation = type; cloudCtx.fillStyle = style; cloudCtx.fillRect(0, 0, viewW, textTop); };
  const color = cloudCtx.createLinearGradient(0, 0, 0, textTop);
  color.addColorStop(0, `rgba(${l.upper},${l.opacity * fadeIn})`); color.addColorStop(1, `rgba(${l.lower},${l.opacity * fadeIn})`);
  fill("source-in", color);
  // They dissolve towards the text
  const fade = cloudCtx.createLinearGradient(0, 0, 0, textTop);
  fade.addColorStop(0, "rgba(0,0,0,.75)"); fade.addColorStop(.35, "#000"); fade.addColorStop(.62, "rgba(0,0,0,.75)"); fade.addColorStop(1, "rgba(0,0,0,0)");
  fill("destination-in", fade);
  // Only a wisp remains in front of the sun, the clock stays clear
  const hole = (x, y, inner, outer, a) => {
    const v = cloudCtx.createRadialGradient(x, y, inner, x, y, outer);
    v.addColorStop(0, `rgba(0,0,0,${a})`); v.addColorStop(1, "rgba(0,0,0,0)");
    fill("destination-out", v);
  };
  if (s.isSun) hole(s.x, s.y, track.r * .8, track.r * 2.6, .6 * s.opacity);
  if (clockArea.l > 0) hole((clockArea.l + clockArea.r) / 2, (clockArea.t + clockArea.b) / 2, (clockArea.r - clockArea.l) * .56, (clockArea.r - clockArea.l) * 2.3, 1);
  cloudCtx.globalCompositeOperation = "source-over";
}

// Now and then a loose flock passes by, sometimes flapping, sometimes gliding
let flock = null, nextFlock = performance.now() + 5000;
function launchFlock(t) {
  const narrow = viewW < 700, distance = narrow ? 11 : 16, n = 11 + Math.floor(Math.random() * 9), random = w => (Math.random() - .5) * w;
  const birds = Array.from({ length: n }, (_, i) => {
    const slot = i - n * .42;
    return { lag: Math.abs(slot) * distance + random(distance * 1.5), offset: slot * distance * .5 + random(distance * 1.3), phase: Math.random() * 6.3, glide: Math.random() * 6.3, s: (narrow ? 4 : 5.4) * (.85 + Math.random() * .3) };
  });
  flock = { t, birds, speed: narrow ? .036 : .054, direction: Math.random() < .5 ? 1 : -1, y: textTop * (.28 + Math.random() * .25), arc: textTop * (.05 + Math.random() * .12) };
}
function scareBirds() { flock = null; birdCtx.clearRect(0, 0, viewW, textTop); }
function drawBirds(t, h) {
  // Only in the morning (about 6 to 9) and in the evening (about 17 to 20)
  const daytime = fadeWindow(h, 5.5, 6, 8.7, 9.2) + fadeWindow(h, 16.7, 17.2, 19.5, 20);
  if (!daytime) { if (flock) scareBirds(); return; }
  if (!flock) { if (t > nextFlock && daytime > .5) launchFlock(t); else return; }
  const { birds, speed, direction, y, arc } = flock, travelled = (t - flock.t) * speed, fullWay = viewW + 320;
  if (travelled > fullWay) { scareBirds(); nextFlock = t + 35000 + Math.random() * 40000; return; }
  birdCtx.clearRect(0, 0, viewW, textTop);
  birdCtx.strokeStyle = h < 6.75 || h > 18.4 ? "#2a2238" : "#1d3150";   // warmer in twilight
  birdCtx.globalAlpha = daytime * .72; birdCtx.lineWidth = 1.25; birdCtx.lineCap = birdCtx.lineJoin = "round";
  birdCtx.beginPath();
  for (const v of birds) {
    const p = travelled - v.lag - 20, x = direction > 0 ? p : viewW - p;
    if (x < -20 || x > viewW + 20) continue;
    const birdY = y + v.offset - arc * Math.sin(Math.PI * p / fullWay) + 4 * Math.sin(t * .0007 + v.glide);
    const flapping = smoothstep(.3, .6, .5 + .5 * Math.sin(t * .0008 + v.glide * .4));
    const lift = mix(.22, Math.sin(t * .0125 + v.phase) * .75, flapping), span = v.s * (1 - .25 * Math.abs(lift));
    birdCtx.moveTo(x - span, birdY - lift * v.s);
    birdCtx.quadraticCurveTo(x - span * .45, birdY - (lift * .6 + .28) * v.s, x, birdY);
    birdCtx.quadraticCurveTo(x + span * .45, birdY - (lift * .6 + .28) * v.s, x + span, birdY - lift * v.s);
  }
  birdCtx.stroke();
  birdCtx.globalAlpha = 1;
}

// Runs only during the day and only while the page is visible.
// Clouds drift slowly, about ten frames per second are enough. With birds it is thirty.
function airFrame(t) {
  windFrame = 0;
  const h = idealMinute(shown) / 60, l = cloudLight(h), alive = l && !reducedMotion.matches;
  if (!alive || shown !== windMinute || t - cloudsDrawnAt > 80) {
    windMinute = shown; cloudsDrawnAt = t;
    cloudCtx.clearRect(0, 0, viewW, textTop);
    if (l && cloud) drawClouds(t, l, shown);
  }
  if (!alive) { scareBirds(); return; }
  if (t - birdsDrawnAt > 30) { birdsDrawnAt = t; drawBirds(t, h); }
  if (document.hidden) return;
  if (flock) startWind(); else windTimeout = setTimeout(startWind, 90);
}
function startWind() { clearTimeout(windTimeout); windFrame ||= requestAnimationFrame(airFrame); }
document.addEventListener("visibilitychange", () => { if (!document.hidden) { scareBirds(); startWind(); } });

/* ---------- The lines ---------- */

// Each line applies from its time until the next one, in this order. Some follow the clock, some the sun.
// At most about 36 characters, otherwise it wraps on phones.
const LINES = [
  [() => 0, "Alles schläft. Diese Seite auch.", "Everyone’s asleep. So is this site."],
  [() => sun.dawn, "Hier wird es bald hell.", "Dawn is coming."],
  [() => sun.rise + 15, "Hell ist es schon. Fertig noch nicht.", "It’s light already. Just not finished yet."],
  [() => 10 * 60, "Der Tag läuft. Die Seite noch nicht.", "The day is up and running. The site isn’t yet."],
  [() => 12 * 60, "Mittagspause. Danach geht es weiter.", "Lunch break. Back to work after."],
  [() => 14 * 60, "Die Sonne ist schon weiter als ich.", "The sun is further along than I am."],
  [() => mix(sun.noon, sun.set, .67), "Schönes Licht. Die Seite fehlt noch.", "Lovely light. The site is still missing."],
  [() => sun.set + 15, "Für heute ist fast Feierabend.", "Almost done for today."],
  // Only in the darker half of the year
  [() => sun.dusk < 20 * 60 ? sun.dusk : Infinity, "Schon finster. Und noch nicht fertig.", "Dark already. And still not done."],
  [() => 22 * 60, "Gute Nacht. Das hier dauert noch.", "Good night. This will take a while."],
].map(([since, de, en]) => ({ since, de, en }));

let currentLine = null, swapTimeout = 0;
function showLine(minute) {
  const m = mod(Math.round(minute)), next = LINES.findLast(s => s.since() <= m);
  if (next === currentLine) return;
  const apply = () => { lineDe.textContent = next.de; lineEn.textContent = next.en; linesBox.classList.remove("swapping"); };
  const immediately = !currentLine || reducedMotion.matches;
  currentLine = next;
  clearTimeout(swapTimeout);
  if (immediately) return apply();
  linesBox.classList.add("swapping");
  swapTimeout = setTimeout(apply, 180);
}

/* ---------- Time and controls ---------- */

let target = currentMinute(), shown = target, side = textSide(target), followsClock = true, frame = 0, lastTime = 0;
const QUICK = 170, GENTLE = 480;
let inertia = QUICK;

// Sync slider and button with the chosen time
function updateControls() {
  const m = mod(Math.round(target));
  slider.value = m;
  slider.setAttribute("aria-valuetext", `${m / 60 | 0}:${String(m % 60).padStart(2, "0")} Uhr`);
  backButton.classList.toggle("visible", !followsClock);
}

function animate() {
  updateControls();
  if (reducedMotion.matches) shown = target;
  if (!frame) { lastTime = performance.now(); frame = requestAnimationFrame(tick); }
}

function tick(t) {
  const dt = clamp(t - lastTime, 0, 64);
  lastTime = t;
  shown += (target - shown) * (1 - Math.exp(-dt / inertia));
  if (Math.abs(target - shown) < .25) shown = target;
  const wanted = textSide(shown);
  side = reducedMotion.matches ? wanted : side + clamp(wanted - side, -dt / 300, dt / 300);
  draw(shown, side);
  frame = shown === target && side === wanted ? 0 : requestAnimationFrame(tick);
}

// Shortest way around the clock to a time of day
const nearest = m => target + mod(m - target + 720) - 720;
const choose = m => { followsClock = false; inertia = QUICK; target = m; animate(); };

slider.addEventListener("input", () => {
  // The slider always means this one day: first subtract rounds dragged past midnight
  shown -= Math.floor(target / 1440) * 1440;
  choose(+slider.value);
});
slider.addEventListener("keydown", e => {
  const delta = { ArrowRight: 15, ArrowUp: 15, ArrowLeft: -15, ArrowDown: -15, PageUp: 60, PageDown: -60 }[e.key];
  if (!delta || e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  choose(target + delta);
});

// Back to the real time, gently and the shortest way
backButton.addEventListener("click", () => {
  if (backButton.matches(":focus-visible")) slider.focus();   // the button disappears, the focus must not
  followsClock = true; inertia = GENTLE; target = nearest(currentMinute()); animate();
});

// Drag horizontally: sun or moon follow the finger, to the right it gets later
let drag = null;
document.body.addEventListener("pointerdown", e => {
  if (drag || e.button !== 0 || e.target.closest("a, input, button")) return;
  // With a mouse, dragging selects text. On phones a long press selects, so swiping also works over text.
  if (e.pointerType === "mouse" && e.target.closest("h1, p, time")) return;
  getSelection().removeAllRanges();
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, active: false };
});
addEventListener("pointermove", e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!e.buttons) return endDrag();
  if (!drag.active) {
    const dx = Math.abs(e.clientX - drag.x);
    if (dx < 4 || dx < Math.abs(e.clientY - drag.y)) return;
    drag.active = true;
    document.body.setPointerCapture(e.pointerId);
    document.body.classList.add("dragging");
  }
  choose(target + (e.clientX - drag.x) / (track.right - track.left) * orbit(target).span);
  drag.x = e.clientX;
});
function endDrag() { drag = null; document.body.classList.remove("dragging"); }
// Only the dragging finger ends the drag, not a second one
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, e => { if (drag?.id === e.pointerId) endDrag(); });

// As long as nobody has picked a time, the page follows the clock
function followTime() {
  if (!followsClock || document.hidden) return;
  const m = nearest(currentMinute());
  if (m === target) return;
  // One minute ahead is not visible as a glide: a single new frame is enough
  if (shown === target && m - target === 1) shown = m;
  target = m; animate();
}
setInterval(followTime, 5000);
document.addEventListener("visibilitychange", followTime);

function redraw() { measure(); side = textSide(shown); draw(shown, side); }
addEventListener("resize", redraw);
document.fonts.ready.then(redraw);
redraw();
updateControls();
