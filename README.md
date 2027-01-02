# bleami-website

Source of https://bleami.at. `coming-soon/` is the current placeholder page: plain HTML, CSS and JavaScript,
no build step and no external resources.

- `index.html`, `start.css`, `start.js`: start page
- `impressum.html`, `datenschutz.html`, `404.html` with `pages.css`, `pages.js`, `night.js`: the other pages
- `sky.js`: sky colours by time of day and season in Austria, sun times and moon phase, shared by all pages
- `preview.jpg`: picture shown when the link is shared (1200 × 630)
- `apple-touch-icon.png`: `favicon.svg` as a 180 × 180 PNG without rounded corners, for phone home screens

The font in `coming-soon/fonts/` is under its own license, included next to it.

## Preview locally

```bash
python3 -m http.server -d coming-soon 8000
```

Then open http://localhost:8000. This server does not send the security headers and does not show the 404 page.
