# Yucheng Lu

Personal homepage at [yllllllllllll.github.io](https://yllllllllllll.github.io/).

## Structure

- [index.html](index.html) — Editorial single-page layout (`Work`, `Films`, `Play`, `About`).
- [css/site.css](css/site.css) — Warm paper typography (`#f5f2eb`) paired with a dark widescreen cinema frame (`#0a0a09`).
- [js/site.js](js/site.js) — Minimalist 4-control video player, interactive 44 ms highway speed-to-distance scale, expandable work notes, lazy reading feed, and on-demand playground overlay.
- [media/44-milliseconds.mp4](media/44-milliseconds.mp4) — 22-second offline-rendered short film (`1920×960`, 30 fps) about cutting lane-detector inference from 62 ms to 18 ms.
- [js/textures.js](js/textures.js), [js/hyperspace.js](js/hyperspace.js), [js/observatory.js](js/observatory.js) — Interactive canvas experiments (`Space flight`, `Matrix transform`, `Dyson arena`), loaded only when opened from `Play`.
- [data/millennium-feed.json](data/millennium-feed.json) — arXiv watchlist refreshed every 6 hours by [.github/workflows/refresh-millennium-feed.yml](.github/workflows/refresh-millennium-feed.yml), fetched only when `Reading notes` is expanded.

## Local Preview

```bash
python3 -m http.server 8000
```
