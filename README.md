# Yucheng Lu — AI Systems & Deployment Lab

Personal homepage & interactive AI Systems Lab: deployment-first perception, quantization, and inference engineering.

**Live:** https://yllllllllllll.github.io/

## Preview

```bash
python3 -m http.server 8765
# http://127.0.0.1:8765
```

## Architecture & Performance

Zero external runtime frameworks — pure HTML5, CSS, Canvas 2D, and inline SVG:

- **Chunked on-demand procedural textures (`js/textures.js`)**: No startup pre-warm; visible celestial bodies (`size >= 5 px`) bake lazily in resumable 2–3.5 ms row slices (256×256 resolution, fbm biomes, polar ice, clouds, sunspots, black hole horizon) with zero work under `prefers-reduced-motion`.
- **Optimized space backdrop & Flight Deck (`js/hyperspace.js`)**: Batched starfield strokes, cached camera basis per frame, dirty-checked desktop-only HUD writes, hero label suppression (labels appear on hover, lock, or Clear Sky Flight View), and automatic pause when scrolled past the Hero.
- **Interactive 3D Cinema Studio (`js/cinema.js`, lazy-loaded on demand)**:
  - **01 · Inside Silicon**: Real-time WebGL 3D automotive SoC die (lifting IHS lid, 7×4K OpenCL photonic waveguides, rotating Shared ION Zero-Copy Vault, 70+ animated W4A8 systolic NPU towers + shockwave, 18 ms optical gate) paired with an offline C++ physically-based raytraced `1920×960` 30 FPS HD master (`media/inside-silicon.mp4`, automatic fallback when WebGL is unavailable, `0 B` downloaded on initial page load).
  - **02 · First Light (Director's Cut)**: Articulated 12-blade telescope aperture iris, crinkled gold Kapton MLI thermal shielding, twin unfolding photovoltaic solar wings, ion plasma plume, and Rayleigh-scattered planetary limb.
  - **03 · Event Horizon**: Relativistic Kerr black hole with Doppler-beamed accretion disk, polar jets, and a warped 3D spacetime geodesic curvature funnel.
  - **Animating Worlds-style Inspector**: Live `Render` / `Mesh` (hidden-line 3D wireframe) / `Split Wipe` draggable curtain, mouse-drag 3D camera orbit, 4-Act chapters, timeline scrubber, and procedural Web Audio score.
- **Interactive AI Systems Lab (`js/observatory.js`)**:
  - **Inference Latency Lab**: Interactive 62 ms vs. 18 ms single-pass budget comparison (`50 ms` / `33.3 ms` / `16.7 ms`, highlighting the honest `+1.3 ms` overshoot at 60 Hz).
  - **SoC Zero-Copy Cutaway**: Interactive 2.5D exploded 5-layer hardware schematic (`7× 4K ISP` → `OpenCL` → `Shared ION Pool` → `Hexagon NPU` → `Host CPU`) with Legacy Copy vs. Zero-Copy toggle across Qualcomm `8155 / 8255 / 8295 / 8775`.
  - **Quantization Lab**: Live client-side FP16 / INT8 PTQ / W4A8 (SmoothQuant + GPTQ) / Naive INT4 RTN simulation with adjustable activation outlier spikes, SQNR, L2 error, and 13B memory footprint.
  - **Matrix & Eigen Lab**: Unified single-pass rAF renderer (`<= 1` draw per frame) with draggable basis vectors and eigenvalue scope.
  - **Dyson Swarm Arena**: Canvas 2D orbital defense mini-game with local high-score persistence.

## Millennium Research Feed

The Research section fetches `data/millennium-feed.json` at load time and every six hours. A scheduled GitHub Action (`.github/workflows/refresh-millennium-feed.yml`) refreshes the snapshot from OpenAI News, Clay Institute News, and arXiv.

```bash
python3 scripts/refresh_millennium_feed.py
# Offline arXiv fallback for local UI work:
FEED_SKIP_ARXIV=1 python3 scripts/refresh_millennium_feed.py
```

## Space Flight Controls

| Input | Action |
|-------|--------|
| Hold LMB / Space | Warp boost (flies toward locked target) |
| RMB hold + drag | Free-look camera |
| RMB click | Lock / unlock body under cursor |
| Ctrl | Reverse thrust (flee black hole gravity) |
| Flight button / Esc | Toggle unobstructed Clear Sky Flight View |

## Links

- [GitHub](https://github.com/YLlllllllllll)
- [LinkedIn](https://www.linkedin.com/in/yucheng-lu-431a04233/)
