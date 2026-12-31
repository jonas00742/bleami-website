"use strict";
/* Colours the sky on Impressum and Datenschutz according to the device clock. Colours: sky.js */

const band = document.querySelector(".band"), disc = document.querySelector(".orb");
const rootClasses = document.documentElement.classList;

function recolor() {
  const minute = currentMinute(), stops = skyAt(minute);
  // The band is low: the sky stays dark longer at the top so that "bleami.at" remains readable
  const color = y => fromOklab(colorAt(stops, y ** 1.4));
  const css = y => `rgb(${color(y).map(c => Math.round(255 * srgb(c))).join()})`;
  const steps = Array.from({ length: 21 }, (_, i) => `${css(i / 20)} ${i * 5}%`);
  band.style.background = `linear-gradient(${steps.join()})`;
  document.querySelector("meta[name=theme-color]").content = css(0);
  rootClasses.toggle("night", !textSide(minute));

  // The title gets the colour with the better contrast at its position
  const b = band.getBoundingClientRect(), t = document.querySelector("h1").getBoundingClientRect();
  const behind = [0, .25, .5, .75, 1].map(u => luminance(...color((mix(t.top, t.bottom, u) - b.top) / b.height)));
  const worst = ink => Math.min(...behind.map(lum => contrast(ink, lum)));
  document.documentElement.style.setProperty("--title", worst(1) > worst(.003) ? "#fff" : "#050a14");

  // Sun or moon, half behind the horizon in the morning and evening
  const { isSun, p, elevation } = orbit(minute);
  disc.style.display = "block";
  disc.style.left = mix(innerWidth < 700 ? 82 : 70, 88, p) + "%";
  disc.style.top = mix(100, 36, elevation) + "%";
  disc.style.background = isSun ? `color-mix(in oklab, #fffaf0 ${Math.round(smoothstep(.1, .7, elevation) * 100)}%, #ffcf8c)` : "#cdd5e4";
}
recolor();
addEventListener("resize", recolor);
const recolorIfVisible = () => { if (!document.hidden) recolor(); };
setInterval(recolorIfVisible, 20000);
document.addEventListener("visibilitychange", recolorIfVisible);
