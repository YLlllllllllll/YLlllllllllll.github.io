/* Lazy WebGL2 3D PBR Arcade Loader
   Keeps hero initial transfer untouched; imports WebGL2 PBR + HDR UnrealBloom 3D engine
   only when #arcade approaches viewport or user invokes a game. Falls back to 2D canvas if WebGL2 unavailable. */
(() => {
  const section = document.getElementById("arcade");
  if (!section) return;

  let bootPromise = null;
  let pendingCall = null;

  function loadFallback2D() {
    return new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = "js/arcade.js";
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.body.appendChild(s);
    });
  }

  function boot() {
    if (bootPromise) return bootPromise;
    bootPromise = (async () => {
      try {
        const mod = await import("./arcade3d.js");
        const ok = mod.initCosmicArcade3D();
        if (!ok) {
          await loadFallback2D();
        }
      } catch (err) {
        console.warn("WebGL2 3D Arcade init failed, falling back to 2D:", err);
        await loadFallback2D();
      }
      if (pendingCall && window.CosmicArcade?.selectMode) {
        const { m, autoStart } = pendingCall;
        pendingCall = null;
        window.CosmicArcade.selectMode(m, autoStart);
      }
    })();
    return bootPromise;
  }

  // Queue-capable proxy before 3D engine boots (for Cmd+K or direct clicks)
  window.CosmicArcade = {
    selectMode(m, autoStart = false) {
      pendingCall = { m, autoStart };
      boot();
    },
  };

  // Boot automatically when scrolling near Cosmic Arcade
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          boot();
        }
      },
      { rootMargin: "40px 0px", threshold: 0.01 }
    );
    io.observe(section);
  } else {
    boot();
  }

  // Also boot immediately on any click inside the arcade section
  section.addEventListener("pointerdown", () => boot(), { once: true, capture: true });
})();
