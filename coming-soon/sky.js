"use strict";
/* Sky colours by time of day. Shared by the start page, Impressum and Datenschutz. */

// Height of the colour stops, 0 = zenith, 1 = bottom edge
const STOP_HEIGHTS = [0, .2, .4, .58, .73, .87, 1];

// Time and colours from top to bottom. The day is a fixed ideal day (sun from about 06:00 to 19:30).
const DAY = [
  ["00:00", "040813 060c1b 091226 0d1930 122039 172842 1e3048"],
  ["03:00", "040814 060c1c 091228 0d1a32 12213c 182a45 20334b"],
  ["04:20", "070e26 0c1735 122248 1c305a 2b4068 3f4e70 565a70"],
  ["05:05", "0d1b42 162b5b 254275 3d5c8a 647092 8e7688 a8747a"],
  ["05:45", "1d3566 2f4d82 50709f 8694ac bda7a0 e2a17c e5855c"],
  ["06:30", "32589a 436ea6 7ea3c6 b0c2cc dbd2bc f3cc98 f0ac72"],
  ["08:00", "2e5f98 3c73b1 73a3d3 97bcdd b7d0e2 d2dee2 e5e3d8"],
  ["10:00", "275ea4 3371b5 5c99d2 82b2de a4c8e5 c2daea d8e6ec"],
  ["12:30", "1f599f 2f72b8 4b8ccb 71a7d9 97c0e3 bad6ea d3e4ec"],
  ["15:30", "295e9b 3973ad 5d92c4 85abd0 a9c2d8 c8d4da dedfd5"],
  ["17:15", "335c94 4a74a4 6c8fb4 98acbd c2c2b7 e1cda4 ebcb94"],
  ["18:30", "32558c 4a6e9f 7190ae a6b2b2 d8c299 f2b96a e7974a"],
  ["19:25", "233e70 355589 58749c 909ba4 cda487 ea8c55 c96549"],
  ["20:10", "132650 1d366a 2e4d80 4b668e 737289 94686c 87504f"],
  ["21:00", "09163a 0f2352 18356b 234883 2d5890 3a679a 476e9b"],
  ["22:30", "060c20 0a142e 0f1d3e 15284c 1c3156 253a5b 2e425e"],
];

const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// Fade in from a to b, fade out again from c to d
const fadeWindow = (v, a, b, c, d) => smoothstep(a, b, v) * (1 - smoothstep(c, d, v));
const mod = (m, n = 1440) => ((m % n) + n) % n;

const linear = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
const srgb = c => c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055;   // inverse of linear
const hexToLinear = h => [0, 2, 4].map(i => linear(parseInt(h.slice(i, i + 2), 16) / 255));
const toOklab = ([r, g, b]) => {
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s,
          1.9779984951 * l - 2.428592205 * m + .4505937099 * s,
          .0259040371 * l + .7827717662 * m - .808675766 * s];
};
const fromOklab = ([L, a, b]) => {
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3;
  const m = (L - .1055613458 * a - .0638541728 * b) ** 3;
  const s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return [clamp(4.0767416621 * l - 3.3077115913 * m + .2309699292 * s),
          clamp(-1.2684380046 * l + 2.6097574011 * m - .3413193965 * s),
          clamp(-.0041960863 * l - .7034186147 * m + 1.707614701 * s)];
};
const luminance = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;
const contrast = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);   // from two luminances

const toMinutes = s => +s.slice(0, 2) * 60 + +s.slice(3);
const KEYFRAMES = DAY.map(([time, colors]) => ({ t: toMinutes(time), f: colors.split(" ").map(h => toOklab(hexToLinear(h))) }));
KEYFRAMES.push({ t: 1440, f: KEYFRAMES[0].f });

// The seven colour stops (OKLab) for any minute
function skyAt(minute) {
  const t = mod(minute);
  let i = 0;
  while (KEYFRAMES[i + 1].t < t) i++;
  const a = KEYFRAMES[i], b = KEYFRAMES[i + 1], u = (t - a.t) / (b.t - a.t);
  return a.f.map((c, k) => c.map((v, j) => mix(v, b.f[k][j], u)));
}

// Smooth gradient through the stops (without visible kinks)
function colorAt(stops, y) {
  let i = 0;
  while (i < STOP_HEIGHTS.length - 2 && y > STOP_HEIGHTS[i + 1]) i++;
  const x0 = STOP_HEIGHTS[i], x1 = STOP_HEIGHTS[i + 1], h = x1 - x0, u = clamp((y - x0) / h), u2 = u * u, u3 = u2 * u;
  const p = Math.max(i - 1, 0), n = Math.min(i + 2, STOP_HEIGHTS.length - 1);
  return [0, 1, 2].map(j => {
    const v0 = stops[i][j], v1 = stops[i + 1][j];
    const m0 = (v1 - stops[p][j]) / (x1 - STOP_HEIGHTS[p]) * h;
    const m1 = (stops[n][j] - v0) / (STOP_HEIGHTS[n] - x0) * h;
    return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * m1;
  });
}

/* ---------- Readability ---------- */

// Light text needs at most this luminance behind it, dark text at least that one (both above 4.5:1)
const MAX_BEHIND_LIGHT = .165, MIN_BEHIND_DARK = .205;

// How bright is the sky behind the text by itself? Above the threshold the text turns dark.
const THRESHOLD = .25;
const lowerLuminance = stops => (luminance(...fromOklab(colorAt(stops, .66))) + luminance(...fromOklab(colorAt(stops, .76)))) / 2;
const textSide = minute => lowerLuminance(skyAt(minute)) > THRESHOLD ? 1 : 0;   // 0 = light text, 1 = dark

const currentMinute = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

/* ---------- Sun and moon ---------- */

// Hours the sun takes from left to right (starting 05:45)
const DAY_ARC_HOURS = 14;

// Where on its track is the sun or moon? p: 0 = left, 1 = right. The moon rises on the left at 20:40 and waits there until then.
function orbit(minute) {
  const m = mod(minute), h = m / 60;
  const isSun = h > 5.5 && h < 20;
  const p = clamp(isSun ? (h - 5.75) / DAY_ARC_HOURS : (m < 720 ? m + 200 : m - 1240) / 516);
  return { isSun, p, elevation: Math.sin(Math.PI * p) };
}
