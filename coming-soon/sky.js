"use strict";
/* Sky colours by time of day and season in Austria. Shared by all pages. */

// Height of the colour stops, 0 = zenith, 1 = bottom edge
const STOP_HEIGHTS = [0, .2, .4, .58, .73, .87, 1];

// Time and colours from top to bottom. This is an ideal day with the sun from 06:00 to 19:30,
// idealMinute() stretches it to the real day.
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

/* ---------- The real day ---------- */

// Everything follows the time in Austria, wherever the visitor is. All minutes count from midnight there.
const VIENNA = new Intl.DateTimeFormat("en", { timeZone: "Europe/Vienna", hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
const viennaTime = date => Object.fromEntries(VIENNA.formatToParts(date).map(p => [p.type, +p.value]));

const RAD = Math.PI / 180;

// When the sun passes certain heights in Upper Austria. NOAA approximation, good to a few minutes.
const LATITUDE = 48, LONGITUDE = 14.5;
function sunTimes({ year, month, day }) {
  const midday = Date.UTC(year, month - 1, day, 12);
  const g = 2 * Math.PI * ((midday - Date.UTC(year, 0, 1, 12)) / 864e5) / 365;   // position in the year
  const equationOfTime = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
  const declination = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g);
  const summerTime = viennaTime(midday).hour - 12;   // hours ahead of UTC, 1 or 2
  const noon = 720 - 4 * LONGITUDE - equationOfTime + 60 * summerTime;
  // Minutes between noon and the sun being this many degrees above the horizon
  const until = height => 4 / RAD * Math.acos((Math.sin(height * RAD) - Math.sin(LATITUDE * RAD) * Math.sin(declination)) / (Math.cos(LATITUDE * RAD) * Math.cos(declination)));
  const halfDay = until(-.833), twilight = until(-12), dark = until(-16);   // here the sun gets below -16 degrees all year
  return { nightEnd: noon - dark, dawn: noon - twilight, rise: noon - halfDay, noon, set: noon + halfDay, dusk: noon + twilight, night: noon + dark };
}

// Angle between sun and moon in degrees: 0 = new moon, 90 = first quarter, 180 = full moon. Main terms after Meeus.
function moonElongation(time) {
  const d = (time - Date.UTC(2000, 0, 1, 12)) / 864e5;
  const D = (297.8502 + 12.19074912 * d) * RAD, sunAnomaly = (357.5291 + .98560028 * d) * RAD, moonAnomaly = (134.9634 + 13.06499295 * d) * RAD;
  return mod(D / RAD + 6.289 * Math.sin(moonAnomaly) - 2.1 * Math.sin(sunAnomaly) + 1.274 * Math.sin(2 * D - moonAnomaly) + .658 * Math.sin(2 * D), 360);
}

// Sun and moon of the current day, renewed by currentMinute()
let sun, moon, sunDate;
function currentMinute() {
  const now = new Date(), v = viennaTime(now), date = `${v.year}-${v.month}-${v.day}`;
  if (date !== sunDate) { sunDate = date; sun = sunTimes(v); moon = moonElongation(+now); }
  return v.hour * 60 + v.minute;
}
currentMinute();

// The same moments on the ideal day: 03:00, 04:20, 06:00, 12:45, 19:30, 21:00, 22:30
const IDEAL = { nightEnd: 180, dawn: 260, rise: 360, noon: 765, set: 1170, dusk: 1260, night: 1350 };
function idealMinute(minute) {
  const m = mod(minute), names = Object.keys(IDEAL);
  let i = names.findLastIndex(n => sun[n] <= m);
  const next = (i + 1) % names.length, wrapped = i < 0 || next === 0;   // the night reaches over midnight
  if (i < 0) i = names.length - 1;
  const from = sun[names[i]], to = sun[names[next]] + (wrapped ? 1440 : 0);
  const idealFrom = IDEAL[names[i]], idealTo = IDEAL[names[next]] + (wrapped ? 1440 : 0);
  return mod(mix(idealFrom, idealTo, mod(m - from) / (to - from)));
}

// The seven colour stops (OKLab) for any minute
function skyAt(minute) {
  const t = idealMinute(minute);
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

/* ---------- Sun and moon ---------- */

// Where on its track is the sun or moon? p: 0 = left, 1 = right, span: minutes it takes for the whole way.
// The sun starts 15 minutes before sunrise. The moon is up all night: only its shape is real, not its times.
function orbit(minute) {
  const m = mod(minute), isSun = m > sun.rise - 30 && m < sun.set + 30;
  const start = isSun ? sun.rise - 15 : mix(sun.set, sun.dusk, .78), end = isSun ? sun.set + 15 : mix(sun.dawn, sun.rise, .56) + 1440;
  const p = clamp(((isSun || m > 720 ? m : m + 1440) - start) / (end - start));
  return { isSun, p, elevation: Math.sin(Math.PI * p), span: end - start };
}

// How much of the moon is lit, and how far it leans: climbing on the left, sinking on the right
const moonLight = () => (1 - Math.cos(moon * RAD)) / 2;
const moonTilt = p => (2 * p - 1) * 40;
