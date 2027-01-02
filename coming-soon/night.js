"use strict";
/* Impressum, Datenschutz and 404: picks the dark or light ground before the page is painted, so nothing flashes */
document.documentElement.classList.toggle("night", !textSide(currentMinute()));
