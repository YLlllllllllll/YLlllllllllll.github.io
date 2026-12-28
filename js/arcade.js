/* Cosmic Arcade — Two deterministic 60 FPS playable mini-games in vanilla Canvas 2D:
   1. Silicon Survivors (inspired by @poteto's tibo.dog survivors-like loop)
      Auto-firing perception probe vs 62ms latency spikes, DRAM copy tanks & outlier bosses,
      with XP shards, orbital INT8 drones, Sparse 4D railgun, and real-time upgrade picks.
   2. Orbital Dock (inspired by SpaceX Crew Dragon ISS Docking Simulator)
      Zero-G Newtonian RCS thrusters, telemetry envelope checks, and rotating station rendezvous. */
(() => {
  const canvas = document.getElementById("arcade-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const modeBtns = Array.from(document.querySelectorAll("[data-arcade-mode]"));
  const startBtn = document.getElementById("arcade-start");
  const resetBtn = document.getElementById("arcade-reset");
  const sfxBtn = document.getElementById("arcade-sfx");
  const overlayEl = document.getElementById("arcade-overlay");
  const overlayKicker = document.getElementById("arcade-ov-kicker");
  const overlayTitle = document.getElementById("arcade-ov-title");
  const overlayCopy = document.getElementById("arcade-ov-copy");
  const upgradeModal = document.getElementById("arcade-upgrades");
  const upgradeCardsEl = document.getElementById("arcade-upgrade-cards");
  const rcsPad = document.getElementById("dock-rcs-pad");

  const stat1K = document.getElementById("arc-k1");
  const stat1V = document.getElementById("arc-v1");
  const stat2K = document.getElementById("arc-k2");
  const stat2V = document.getElementById("arc-v2");
  const stat3K = document.getElementById("arc-k3");
  const stat3V = document.getElementById("arc-v3");
  const stat4K = document.getElementById("arc-k4");
  const stat4V = document.getElementById("arc-v4");

  let mode = "survivors"; // "survivors" | "dock"
  let W = 800;
  let H = 460;
  let dpr = 1;
  let inView = false;
  let raf = 0;
  let lastTs = 0;
  let soundOn = true;
  let audioCtx = null;

  const keys = Object.create(null);
  const pointer = { x: 0, y: 0, active: false, down: false };
  const rcsHold = { up: false, down: false, left: false, right: false, rotL: false, rotR: false, brake: false };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function playTone(freq, dur, type = "sine", gainVal = 0.055, slideTo = null) {
    if (!soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + dur);
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + dur);
    } catch {}
  }

  function setHud(k1, v1, k2, v2, k3, v3, k4, v4) {
    if (stat1K) stat1K.textContent = k1;
    if (stat1V) stat1V.textContent = v1;
    if (stat2K) stat2K.textContent = k2;
    if (stat2V) stat2V.textContent = v2;
    if (stat3K) stat3K.textContent = k3;
    if (stat3V) stat3V.textContent = v3;
    if (stat4K) stat4K.textContent = k4;
    if (stat4V) stat4V.textContent = v4;
  }

  /* =======================================================================
     GAME 1: SILICON SURVIVORS (tibo.dog-inspired deterministic 60 FPS loop)
     ======================================================================= */
  const SURV_BEST_KEY = "yl_silicon_survivors_best_v1";
  let survBest = Number(localStorage.getItem(SURV_BEST_KEY) || 0) || 0;

  const UPGRADE_POOL = [
    {
      id: "onnx",
      tag: "WEAPON",
      title: "ONNX Graph Fuse",
      desc: "+28% fire rate and +1 parallel perception beam.",
      apply(s) { s.fireRate *= 1.28; s.shots = Math.min(5, s.shots + 1); },
    },
    {
      id: "drone",
      tag: "ORBITAL",
      title: "INT8 Defense Drone",
      desc: "Deploy an orbiting satellite that slices nearby spikes.",
      apply(s) { s.drones = Math.min(5, s.drones + 1); },
    },
    {
      id: "railgun",
      tag: "PIERCE",
      title: "Sparse 4D Railgun",
      desc: "Fires a piercing gold beam across the silicon grid.",
      apply(s) { s.railLevel += 1; },
    },
    {
      id: "zerocopy",
      tag: "MOBILITY",
      title: "Zero-Copy Thrusters",
      desc: "+18% move speed and wider XP shard magnet field.",
      apply(s) { s.playerSpeed *= 1.18; s.magnet += 42; },
    },
    {
      id: "repair",
      tag: "SHIELD",
      title: "Hull Repair + EMP",
      desc: "Restore +1 hull point and blast nearby enemies back.",
      apply(s) {
        s.hp = Math.min(s.maxHp, s.hp + 1);
        for (const e of s.enemies) {
          const dx = e.x - s.px, dy = e.y - s.py;
          const d = Math.hypot(dx, dy) || 1;
          if (d < 220) { e.x += (dx / d) * 90; e.y += (dy / d) * 90; e.hp -= 2; }
        }
        s.shake = 9;
      },
    },
  ];

  const surv = {
    state: "ready", // ready | playing | upgrade | over
    t: 0,
    score: 0,
    wave: 1,
    level: 1,
    xp: 0,
    xpNext: 8,
    hp: 4,
    maxHp: 4,
    invuln: 0,
    px: 400,
    py: 230,
    vx: 0,
    vy: 0,
    aimAng: 0,
    playerSpeed: 235,
    fireRate: 3.1,
    fireCd: 0,
    shots: 1,
    drones: 1,
    droneAng: 0,
    railLevel: 0,
    railCd: 2.6,
    magnet: 92,
    spawnCd: 0.4,
    bossSpawnedWave: 0,
    shake: 0,
    bullets: [],
    enemies: [],
    shards: [],
    particles: [],
    floats: [],
    beams: [],
    pendingChoices: [],
  };

  function resetSurvivors(autoStart) {
    surv.state = autoStart ? "playing" : "ready";
    surv.t = 0;
    surv.score = 0;
    surv.wave = 1;
    surv.level = 1;
    surv.xp = 0;
    surv.xpNext = 8;
    surv.hp = 4;
    surv.maxHp = 4;
    surv.invuln = 0;
    surv.px = W * 0.5;
    surv.py = H * 0.5;
    surv.vx = 0;
    surv.vy = 0;
    surv.playerSpeed = 235;
    surv.fireRate = 3.1;
    surv.fireCd = 0.15;
    surv.shots = 1;
    surv.drones = 1;
    surv.droneAng = 0;
    surv.railLevel = 0;
    surv.railCd = 2.4;
    surv.magnet = 92;
    surv.spawnCd = 0.35;
    surv.bossSpawnedWave = 0;
    surv.shake = 0;
    surv.bullets = [];
    surv.enemies = [];
    surv.shards = [];
    surv.particles = [];
    surv.floats = [];
    surv.beams = [];
    surv.pendingChoices = [];
    if (upgradeModal) upgradeModal.hidden = true;
    syncOverlay();
    syncSurvivorsHud();
  }

  function syncSurvivorsHud() {
    const hearts = "● ".repeat(Math.max(0, surv.hp)).trim() || "—";
    setHud(
      "Score", String(Math.floor(surv.score)),
      "Wave", `W${surv.wave} · Lv${surv.level}`,
      "Hull", hearts,
      "Best", String(Math.floor(Math.max(survBest, surv.score)))
    );
  }

  function spawnParticles(x, y, color, count, speed = 130) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.85);
      surv.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.28 + Math.random() * 0.32,
        maxLife: 0.6,
        r: 1.5 + Math.random() * 2.5,
        color,
      });
    }
  }

  function openUpgradeChoices() {
    surv.state = "upgrade";
    const pool = [...UPGRADE_POOL];
    // Shuffle deterministically-ish and pick 3 distinct upgrades
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    surv.pendingChoices = pool.slice(0, 3);
    if (upgradeCardsEl) {
      upgradeCardsEl.textContent = "";
      surv.pendingChoices.forEach((upg, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "upgrade-card";
        btn.innerHTML = `<span class="upg-key">[${idx + 1}] ${upg.tag}</span><strong>${upg.title}</strong><small>${upg.desc}</small>`;
        btn.addEventListener("click", () => pickUpgrade(idx));
        upgradeCardsEl.appendChild(btn);
      });
    }
    if (upgradeModal) upgradeModal.hidden = false;
    playTone(523.25, 0.12, "triangle", 0.06, 784);
  }

  function pickUpgrade(idx) {
    if (surv.state !== "upgrade") return;
    const choice = surv.pendingChoices[idx];
    if (!choice) return;
    choice.apply(surv);
    surv.state = "playing";
    if (upgradeModal) upgradeModal.hidden = true;
    playTone(659.25, 0.14, "sine", 0.06, 987.77);
    syncSurvivorsHud();
  }

  function spawnEnemy(isBoss) {
    const edge = Math.floor(Math.random() * 4);
    let x = 0, y = 0;
    const pad = 26;
    if (edge === 0) { x = Math.random() * W; y = -pad; }
    else if (edge === 1) { x = W + pad; y = Math.random() * H; }
    else if (edge === 2) { x = Math.random() * W; y = H + pad; }
    else { x = -pad; y = Math.random() * H; }

    if (isBoss) {
      surv.enemies.push({
        kind: "boss",
        x, y,
        r: 24,
        hp: 26 + surv.wave * 10,
        maxHp: 26 + surv.wave * 10,
        speed: 44 + surv.wave * 3,
        hitFlash: 0,
        xp: 12,
        pts: 250,
      });
      surv.floats.push({ x: W * 0.5, y: 64, text: `WAVE ${surv.wave} OUTLIER BOSS`, color: "#f0c14b", life: 1.8 });
      playTone(130, 0.35, "sawtooth", 0.06, 75);
      return;
    }

    const roll = Math.random();
    if (roll < 0.26 && surv.wave >= 2) {
      // Heavy DRAM Copy Tank
      surv.enemies.push({
        kind: "tank",
        x, y,
        r: 15,
        hp: 4 + Math.floor(surv.wave * 0.9),
        maxHp: 4 + Math.floor(surv.wave * 0.9),
        speed: 54 + surv.wave * 3,
        hitFlash: 0,
        xp: 3,
        pts: 45,
      });
    } else {
      // Fast 62 ms Latency Spike
      surv.enemies.push({
        kind: "spike",
        x, y,
        r: 10,
        hp: 1 + Math.floor(surv.wave / 3),
        maxHp: 1 + Math.floor(surv.wave / 3),
        speed: 78 + surv.wave * 6 + Math.random() * 24,
        hitFlash: 0,
        xp: 1,
        pts: 20,
      });
    }
  }

  function updateSurvivors(dt) {
    if (surv.state !== "playing") return;
    surv.t += dt;
    surv.wave = 1 + Math.floor(surv.t / 15);
    if (surv.invuln > 0) surv.invuln = Math.max(0, surv.invuln - dt);
    if (surv.shake > 0) surv.shake = Math.max(0, surv.shake - dt * 28);

    // Boss every 3rd wave
    if (surv.wave >= 2 && surv.wave % 2 === 0 && surv.bossSpawnedWave < surv.wave) {
      surv.bossSpawnedWave = surv.wave;
      spawnEnemy(true);
    }

    // Player movement: keyboard OR smooth follow pointer
    let ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    let iy = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (ix === 0 && iy === 0 && pointer.active && pointer.down) {
      const dx = pointer.x - surv.px;
      const dy = pointer.y - surv.py;
      const d = Math.hypot(dx, dy);
      if (d > 10) { ix = dx / d; iy = dy / d; }
    }
    const mag = Math.hypot(ix, iy);
    if (mag > 0.01) {
      ix /= mag; iy /= mag;
      surv.vx = ix * surv.playerSpeed;
      surv.vy = iy * surv.playerSpeed;
    } else {
      surv.vx *= Math.pow(0.001, dt);
      surv.vy *= Math.pow(0.001, dt);
    }
    surv.px = clamp(surv.px + surv.vx * dt, 22, W - 22);
    surv.py = clamp(surv.py + surv.vy * dt, 22, H - 22);

    // Spawn cadence scales cleanly with wave
    surv.spawnCd -= dt;
    if (surv.spawnCd <= 0 && surv.enemies.length < 44) {
      spawnEnemy(false);
      if (surv.wave >= 3 && Math.random() < 0.45) spawnEnemy(false);
      surv.spawnCd = Math.max(0.24, 0.92 - surv.wave * 0.08);
    }

    // Auto-target nearest enemy
    let nearest = null;
    let bestD = 1e9;
    for (const e of surv.enemies) {
      const d = Math.hypot(e.x - surv.px, e.y - surv.py);
      if (d < bestD) { bestD = d; nearest = e; }
    }
    if (nearest) {
      surv.aimAng = Math.atan2(nearest.y - surv.py, nearest.x - surv.px);
    }

    // Auto-fire cyan perception beams
    surv.fireCd -= dt;
    if (surv.fireCd <= 0 && nearest) {
      surv.fireCd = 1 / surv.fireRate;
      const spread = 0.14;
      for (let i = 0; i < surv.shots; i++) {
        const offset = (i - (surv.shots - 1) * 0.5) * spread;
        const a = surv.aimAng + offset;
        surv.bullets.push({
          x: surv.px + Math.cos(a) * 14,
          y: surv.py + Math.sin(a) * 14,
          vx: Math.cos(a) * 520,
          vy: Math.sin(a) * 520,
          life: 1.15,
          dmg: 1,
        });
      }
      playTone(620 + Math.random() * 80, 0.045, "triangle", 0.025, 360);
    }

    // Sparse 4D piercing railgun (unlocked by upgrade)
    if (surv.railLevel > 0) {
      surv.railCd -= dt;
      if (surv.railCd <= 0 && nearest) {
        surv.railCd = Math.max(1.3, 3.0 - surv.railLevel * 0.35);
        const a = surv.aimAng;
        const ex = surv.px + Math.cos(a) * 900;
        const ey = surv.py + Math.sin(a) * 900;
        surv.beams.push({ x0: surv.px, y0: surv.py, x1: ex, y1: ey, life: 0.24 });
        const dmg = 3 + surv.railLevel * 2;
        for (const e of surv.enemies) {
          // Point-to-ray distance
          const dx = e.x - surv.px, dy = e.y - surv.py;
          const proj = dx * Math.cos(a) + dy * Math.sin(a);
          if (proj > 0) {
            const perp = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a));
            if (perp < e.r + 14) {
              e.hp -= dmg;
              e.hitFlash = 0.14;
            }
          }
        }
        surv.shake = Math.max(surv.shake, 4);
        playTone(440, 0.16, "sawtooth", 0.045, 880);
      }
    }

    // Orbiting INT8 defense drones
    surv.droneAng += dt * 3.2;
    const droneR = 46;
    for (let i = 0; i < surv.drones; i++) {
      const a = surv.droneAng + (i * Math.PI * 2) / surv.drones;
      const dx = surv.px + Math.cos(a) * droneR;
      const dy = surv.py + Math.sin(a) * droneR;
      for (const e of surv.enemies) {
        if (Math.hypot(e.x - dx, e.y - dy) < e.r + 9) {
          e.hp -= dt * 9.5;
          e.hitFlash = 0.08;
        }
      }
    }

    // Update bullets
    for (let i = surv.bullets.length - 1; i >= 0; i--) {
      const b = surv.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      let hit = false;
      for (const e of surv.enemies) {
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + 5) {
          e.hp -= b.dmg;
          e.hitFlash = 0.1;
          hit = true;
          spawnParticles(b.x, b.y, "#7ce6d4", 3, 80);
          break;
        }
      }
      if (hit || b.life <= 0 || b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20) {
        surv.bullets.splice(i, 1);
      }
    }

    // Update enemies
    for (let i = surv.enemies.length - 1; i >= 0; i--) {
      const e = surv.enemies[i];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.hp <= 0) {
        surv.score += e.pts;
        if (surv.score > survBest) {
          survBest = Math.floor(surv.score);
          localStorage.setItem(SURV_BEST_KEY, String(survBest));
        }
        spawnParticles(e.x, e.y, e.kind === "boss" ? "#f0c14b" : "#ff826b", e.kind === "boss" ? 22 : 9, e.kind === "boss" ? 210 : 120);
        surv.floats.push({ x: e.x, y: e.y - 6, text: `+${e.pts}`, color: e.kind === "boss" ? "#f0c14b" : "#eef2fa", life: 0.65 });
        const shardN = e.kind === "boss" ? 6 : 1;
        for (let k = 0; k < shardN; k++) {
          surv.shards.push({
            x: e.x + (Math.random() - 0.5) * 18,
            y: e.y + (Math.random() - 0.5) * 18,
            val: e.kind === "boss" ? 2 : e.xp,
          });
        }
        if (e.kind === "boss") {
          surv.shake = 12;
          playTone(180, 0.3, "sawtooth", 0.07, 55);
        } else {
          playTone(260 + Math.random() * 90, 0.06, "square", 0.025, 110);
        }
        surv.enemies.splice(i, 1);
        continue;
      }

      const dx = surv.px - e.x;
      const dy = surv.py - e.y;
      const d = Math.hypot(dx, dy) || 1;
      e.x += (dx / d) * e.speed * dt;
      e.y += (dy / d) * e.speed * dt;

      if (d < e.r + 12 && surv.invuln <= 0) {
        surv.hp -= 1;
        surv.invuln = 1.05;
        surv.shake = 10;
        spawnParticles(surv.px, surv.py, "#ff6b6b", 14, 170);
        playTone(150, 0.22, "sawtooth", 0.07, 65);
        if (surv.hp <= 0) {
          surv.state = "over";
          syncOverlay();
          syncSurvivorsHud();
          return;
        }
      }
    }

    // Update XP shards with magnet pull
    for (let i = surv.shards.length - 1; i >= 0; i--) {
      const sh = surv.shards[i];
      const dx = surv.px - sh.x;
      const dy = surv.py - sh.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < surv.magnet) {
        const pull = (1 - d / surv.magnet) * 420 + 130;
        sh.x += (dx / d) * pull * dt;
        sh.y += (dy / d) * pull * dt;
      }
      if (d < 16) {
        surv.xp += sh.val;
        surv.score += 5;
        playTone(760, 0.05, "sine", 0.024, 1080);
        surv.shards.splice(i, 1);
        if (surv.xp >= surv.xpNext) {
          surv.xp -= surv.xpNext;
          surv.level += 1;
          surv.xpNext = Math.round(surv.xpNext * 1.45 + 4);
          openUpgradeChoices();
          return;
        }
      }
    }

    // Particles, beams, floats
    for (let i = surv.particles.length - 1; i >= 0; i--) {
      const p = surv.particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.life <= 0) surv.particles.splice(i, 1);
    }
    for (let i = surv.beams.length - 1; i >= 0; i--) {
      surv.beams[i].life -= dt;
      if (surv.beams[i].life <= 0) surv.beams.splice(i, 1);
    }
    for (let i = surv.floats.length - 1; i >= 0; i--) {
      const fl = surv.floats[i];
      fl.y -= dt * 28; fl.life -= dt;
      if (fl.life <= 0) surv.floats.splice(i, 1);
    }

    syncSurvivorsHud();
  }

  function drawSurvivors() {
    ctx.save();
    if (surv.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * surv.shake, (Math.random() - 0.5) * surv.shake);
    }

    // Deep silicon space arena grid
    ctx.fillStyle = "#060912";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(124, 230, 212, 0.065)";
    ctx.lineWidth = 1;
    const step = 40;
    const ox = -((surv.px * 0.18) % step);
    const oy = -((surv.py * 0.18) % step);
    ctx.beginPath();
    for (let x = ox; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = oy; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();

    // Subtle magnet ring around probe
    ctx.strokeStyle = "rgba(124, 230, 212, 0.08)";
    ctx.beginPath();
    ctx.arc(surv.px, surv.py, surv.magnet, 0, Math.PI * 2);
    ctx.stroke();

    // XP Shards (golden diamonds)
    for (const sh of surv.shards) {
      ctx.fillStyle = "#f0c14b";
      ctx.beginPath();
      ctx.moveTo(sh.x, sh.y - 5);
      ctx.lineTo(sh.x + 4, sh.y);
      ctx.lineTo(sh.x, sh.y + 5);
      ctx.lineTo(sh.x - 4, sh.y);
      ctx.closePath();
      ctx.fill();
    }

    // Railgun beams
    for (const bm of surv.beams) {
      const a = clamp(bm.life / 0.24, 0, 1);
      ctx.strokeStyle = `rgba(240, 193, 75, ${a * 0.9})`;
      ctx.lineWidth = 6 * a;
      ctx.beginPath();
      ctx.moveTo(bm.x0, bm.y0);
      ctx.lineTo(bm.x1, bm.y1);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 250, 232, ${a})`;
      ctx.lineWidth = 2 * a;
      ctx.stroke();
    }

    // Bullets
    ctx.fillStyle = "#7ce6d4";
    for (const b of surv.bullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemies
    for (const e of surv.enemies) {
      ctx.save();
      ctx.translate(e.x, e.y);
      if (e.kind === "boss") {
        ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : "#e85d4a";
        ctx.strokeStyle = "#f0c14b";
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4 + surv.t * 0.9;
          const r = k % 2 === 0 ? e.r : e.r * 0.78;
          if (k === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
          else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Boss HP bar
        ctx.fillStyle = "rgba(0,0,0,0.65)";
        ctx.fillRect(-26, -e.r - 12, 52, 5);
        ctx.fillStyle = "#f0c14b";
        ctx.fillRect(-26, -e.r - 12, 52 * clamp(e.hp / e.maxHp, 0, 1), 5);
      } else if (e.kind === "tank") {
        ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : "#d97b38";
        ctx.fillRect(-e.r * 0.85, -e.r * 0.85, e.r * 1.7, e.r * 1.7);
        ctx.strokeStyle = "rgba(255,220,170,0.45)";
        ctx.strokeRect(-e.r * 0.85, -e.r * 0.85, e.r * 1.7, e.r * 1.7);
      } else {
        ctx.rotate(Math.atan2(surv.py - e.y, surv.px - e.x));
        ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : "#ff6b6b";
        ctx.beginPath();
        ctx.moveTo(e.r + 2, 0);
        ctx.lineTo(-e.r, -e.r * 0.7);
        ctx.lineTo(-e.r * 0.5, 0);
        ctx.lineTo(-e.r, e.r * 0.7);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Orbiting INT8 drones
    const droneR = 46;
    for (let i = 0; i < surv.drones; i++) {
      const a = surv.droneAng + (i * Math.PI * 2) / surv.drones;
      const dx = surv.px + Math.cos(a) * droneR;
      const dy = surv.py + Math.sin(a) * droneR;
      ctx.fillStyle = "#7ce6d4";
      ctx.beginPath();
      ctx.arc(dx, dy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(124,230,212,0.3)";
      ctx.beginPath();
      ctx.arc(dx, dy, 8.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Player Probe
    if (surv.invuln <= 0 || Math.floor(surv.t * 18) % 2 === 0) {
      ctx.save();
      ctx.translate(surv.px, surv.py);
      ctx.rotate(surv.aimAng);
      ctx.fillStyle = "#eef2fa";
      ctx.strokeStyle = "#7ce6d4";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(-10, -9);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-10, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of surv.particles) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating score pops
    ctx.font = "500 12px ui-monospace, monospace";
    ctx.textAlign = "center";
    for (const fl of surv.floats) {
      ctx.globalAlpha = clamp(fl.life, 0, 1);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
    }
    ctx.globalAlpha = 1;

    // Slim XP progress hairline along bottom edge of canvas
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(0, H - 4, W, 4);
    ctx.fillStyle = "#f0c14b";
    ctx.fillRect(0, H - 4, W * clamp(surv.xp / surv.xpNext, 0, 1), 4);
    ctx.restore();
  }

  /* =======================================================================
     GAME 2: ORBITAL DOCK (SpaceX Crew Dragon ISS Rendezvous Telemetry Sim)
     ======================================================================= */
  const DOCK_BEST_KEY = "yl_orbital_dock_best_v1";
  let dockBest = Number(localStorage.getItem(DOCK_BEST_KEY) || 0) || 0;

  const dock = {
    state: "ready", // ready | playing | docked | crashed
    t: 0,
    sx: 150,
    sy: 230,
    vx: 8,
    vy: 0,
    ang: 0.14,
    angV: 0,
    fuel: 100,
    tx: 640,
    ty: 230,
    tAng: 0,
    plumes: [],
    debris: [],
    grade: "—",
    stars: [],
  };

  function initDockStars() {
    dock.stars = Array.from({ length: 65 }, (_, i) => ({
      x: ((i * 197.3) % 1000) / 1000,
      y: ((i * 311.7) % 1000) / 1000,
      r: 0.7 + (i % 3) * 0.55,
      a: 0.25 + (i % 5) * 0.12,
    }));
  }
  initDockStars();

  function resetDock(autoStart) {
    dock.state = autoStart ? "playing" : "ready";
    dock.t = 0;
    dock.sx = Math.max(90, W * 0.17);
    dock.sy = H * (0.35 + Math.random() * 0.3);
    dock.vx = 10;
    dock.vy = (Math.random() - 0.5) * 10;
    dock.ang = (Math.random() - 0.5) * 0.35;
    dock.angV = 0;
    dock.fuel = 100;
    dock.tx = W * 0.80;
    dock.ty = H * 0.50;
    dock.tAng = 0;
    dock.plumes = [];
    dock.grade = "—";
    dock.debris = [
      { x: W * 0.45, y: H * 0.28, vy: 26, r: 9 },
      { x: W * 0.58, y: H * 0.72, vy: -24, r: 10 },
    ];
    syncOverlay();
    syncDockHud();
  }

  function syncDockHud() {
    const portX = dock.tx - 34;
    const portY = dock.ty;
    const rangeM = Math.max(0, Math.hypot(portX - dock.sx, portY - dock.sy) * 0.18);
    const speedMs = Math.hypot(dock.vx, dock.vy) * 0.08;
    const errDeg = Math.abs((dock.ang * 180) / Math.PI);
    setHud(
      "Range", `${rangeM.toFixed(1)} m`,
      "Rel Vel", `${speedMs.toFixed(2)} m/s`,
      "Attitude", `${errDeg.toFixed(1)}°`,
      "Fuel", `${Math.round(dock.fuel)}%`
    );
  }

  function emitPlume(x, y, vx, vy) {
    dock.plumes.push({ x, y, vx, vy, life: 0.28 });
  }

  function updateDock(dt) {
    if (dock.state !== "playing") return;
    dock.t += dt;
    dock.tx = W * 0.80;
    dock.ty = H * 0.50 + Math.sin(dock.t * 0.55) * 28;

    const thrustFwd = keys.KeyW || keys.ArrowUp || rcsHold.up;
    const thrustBack = keys.KeyS || keys.ArrowDown || rcsHold.down;
    const thrustLeft = keys.KeyA || keys.ArrowLeft || rcsHold.left;
    const thrustRight = keys.KeyD || keys.ArrowRight || rcsHold.right;
    const rotL = keys.KeyQ || rcsHold.rotL;
    const rotR = keys.KeyE || rcsHold.rotR;
    const stab = keys.Space || rcsHold.brake;

    const acc = 58;
    if (dock.fuel > 0) {
      let burned = 0;
      if (thrustRight) { dock.vx += acc * dt; burned += 6 * dt; emitPlume(dock.sx - 16, dock.sy, -65, (Math.random() - 0.5) * 14); }
      if (thrustLeft) { dock.vx -= acc * dt; burned += 6 * dt; emitPlume(dock.sx + 16, dock.sy, 65, (Math.random() - 0.5) * 14); }
      if (thrustFwd) { dock.vy -= acc * dt; burned += 6 * dt; emitPlume(dock.sx, dock.sy + 14, (Math.random() - 0.5) * 14, 65); }
      if (thrustBack) { dock.vy += acc * dt; burned += 6 * dt; emitPlume(dock.sx, dock.sy - 14, (Math.random() - 0.5) * 14, -65); }
      if (rotL) { dock.angV -= 1.8 * dt; burned += 3 * dt; }
      if (rotR) { dock.angV += 1.8 * dt; burned += 3 * dt; }
      if (stab) {
        dock.vx *= Math.pow(0.18, dt);
        dock.vy *= Math.pow(0.18, dt);
        dock.angV *= Math.pow(0.08, dt);
        burned += 8 * dt;
      }
      if (burned > 0) dock.fuel = Math.max(0, dock.fuel - burned);
    }

    dock.sx += dock.vx * dt;
    dock.sy += dock.vy * dt;
    dock.ang += dock.angV * dt;
    // Wrap angle to [-PI, PI]
    while (dock.ang > Math.PI) dock.ang -= Math.PI * 2;
    while (dock.ang < -Math.PI) dock.ang += Math.PI * 2;

    // Gentle orbital boundary bounce
    if (dock.sx < 22) { dock.sx = 22; dock.vx = Math.abs(dock.vx) * 0.4; }
    if (dock.sx > W - 22) { dock.sx = W - 22; dock.vx = -Math.abs(dock.vx) * 0.4; }
    if (dock.sy < 22) { dock.sy = 22; dock.vy = Math.abs(dock.vy) * 0.4; }
    if (dock.sy > H - 22) { dock.sy = H - 22; dock.vy = -Math.abs(dock.vy) * 0.4; }

    // Drifting orbital debris
    for (const db of dock.debris) {
      db.y += db.vy * dt;
      if (db.y < 36 || db.y > H - 36) db.vy *= -1;
      if (Math.hypot(db.x - dock.sx, db.y - dock.sy) < db.r + 14) {
        dock.state = "crashed";
        playTone(110, 0.35, "sawtooth", 0.07, 45);
        syncOverlay();
        syncDockHud();
        return;
      }
    }

    for (let i = dock.plumes.length - 1; i >= 0; i--) {
      const pl = dock.plumes[i];
      pl.x += pl.vx * dt; pl.y += pl.vy * dt; pl.life -= dt;
      if (pl.life <= 0) dock.plumes.splice(i, 1);
    }

    // Check docking ring capture at station port (dock.tx - 34, dock.ty)
    const portX = dock.tx - 34;
    const portY = dock.ty;
    const distPort = Math.hypot(portX - dock.sx, portY - dock.sy);
    const speedMs = Math.hypot(dock.vx, dock.vy) * 0.08;
    const errDeg = Math.abs((dock.ang * 180) / Math.PI);

    if (distPort < 17) {
      if (speedMs <= 2.4 && errDeg <= 10.0) {
        dock.state = "docked";
        const score = Math.round(500 + dock.fuel * 4 - dock.t * 4);
        dock.grade = speedMs < 1.1 && errDeg < 4.5 ? "S · NOMINAL" : "A · CAPTURED";
        if (score > dockBest) {
          dockBest = score;
          localStorage.setItem(DOCK_BEST_KEY, String(dockBest));
        }
        playTone(523.25, 0.14, "sine", 0.06, 784);
        setTimeout(() => playTone(784, 0.22, "sine", 0.06, 1046.5), 110);
      } else {
        dock.state = "crashed";
        playTone(130, 0.3, "sawtooth", 0.07, 50);
      }
      syncOverlay();
    } else if (Math.hypot(dock.tx - dock.sx, dock.ty - dock.sy) < 34) {
      dock.state = "crashed";
      playTone(130, 0.3, "sawtooth", 0.07, 50);
      syncOverlay();
    }

    syncDockHud();
  }

  function drawDock() {
    ctx.fillStyle = "#050811";
    ctx.fillRect(0, 0, W, H);

    // Starfield
    for (const s of dock.stars) {
      ctx.fillStyle = `rgba(220, 232, 250, ${s.a})`;
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const portX = dock.tx - 34;
    const portY = dock.ty;
    const speedMs = Math.hypot(dock.vx, dock.vy) * 0.08;
    const errDeg = Math.abs((dock.ang * 180) / Math.PI);
    const velOk = speedMs <= 2.4;
    const angOk = errDeg <= 10.0;

    // Approach corridor guide beam (SpaceX HUD style)
    ctx.strokeStyle = velOk && angOk ? "rgba(124, 230, 212, 0.24)" : "rgba(240, 193, 75, 0.18)";
    ctx.setLineDash([5, 7]);
    ctx.beginPath();
    ctx.moveTo(40, portY);
    ctx.lineTo(portX, portY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Orbital Station + Docking Port
    ctx.save();
    ctx.translate(dock.tx, dock.ty);
    // Solar arrays
    ctx.fillStyle = "rgba(72, 128, 198, 0.38)";
    ctx.strokeStyle = "rgba(141, 185, 232, 0.55)";
    ctx.lineWidth = 1;
    ctx.fillRect(-10, -110, 20, 74);
    ctx.strokeRect(-10, -110, 20, 74);
    ctx.fillRect(-10, 36, 20, 74);
    ctx.strokeRect(-10, 36, 20, 74);
    // Core hub
    ctx.fillStyle = "#161f33";
    ctx.strokeStyle = "#8db9e8";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Illuminated Docking Ring on -X side
    ctx.strokeStyle = velOk && angOk ? "#7ce6d4" : "#f0c14b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-34, -14);
    ctx.lineTo(-34, 14);
    ctx.stroke();
    ctx.restore();

    // Debris hazards
    for (const db of dock.debris) {
      ctx.fillStyle = "#e86a58";
      ctx.beginPath();
      ctx.arc(db.x, db.y, db.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,150,130,0.4)";
      ctx.beginPath();
      ctx.arc(db.x, db.y, db.r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Cold-gas RCS plumes
    for (const pl of dock.plumes) {
      ctx.fillStyle = `rgba(180, 238, 255, ${clamp(pl.life / 0.28, 0, 1) * 0.7})`;
      ctx.beginPath();
      ctx.arc(pl.x, pl.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crew Capsule
    ctx.save();
    ctx.translate(dock.sx, dock.sy);
    ctx.rotate(dock.ang);
    ctx.fillStyle = "#eef2fa";
    ctx.strokeStyle = velOk && angOk ? "#7ce6d4" : "#f0c14b";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(8, -10);
    ctx.lineTo(-14, -12);
    ctx.lineTo(-14, 12);
    ctx.lineTo(8, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // SpaceX-style Telemetry Envelope Overlay
    ctx.font = "500 11px ui-monospace, monospace";
    ctx.fillStyle = velOk ? "#7ce6d4" : "#ff826b";
    ctx.fillText(`CLOSING <= 2.4 m/s : ${speedMs.toFixed(2)} m/s`, 14, 22);
    ctx.fillStyle = angOk ? "#7ce6d4" : "#f0c14b";
    ctx.fillText(`ATTITUDE <= 10.0°  : ${errDeg.toFixed(1)}°`, 14, 38);
  }

  /* =======================================================================
     MODE SWITCHING, OVERLAY & LIFECYCLE
     ======================================================================= */
  function syncOverlay() {
    if (!overlayEl) return;
    if (mode === "survivors") {
      if (rcsPad) rcsPad.hidden = true;
      if (surv.state === "ready") {
        overlayEl.classList.remove("is-hidden");
        if (overlayKicker) overlayKicker.textContent = "SILICON SURVIVORS · 60 FPS";
        if (overlayTitle) overlayTitle.textContent = "Hold the 18 ms perimeter";
        if (overlayCopy) overlayCopy.textContent = "WASD / Arrows or drag to pilot. Auto-fire cuts down 62 ms spikes & bosses. Collect gold shards to pick ONNX & INT8 upgrades.";
        if (startBtn) startBtn.textContent = "Launch Run";
      } else if (surv.state === "over") {
        overlayEl.classList.remove("is-hidden");
        if (overlayKicker) overlayKicker.textContent = `WAVE ${surv.wave} · LEVEL ${surv.level}`;
        if (overlayTitle) overlayTitle.textContent = `Score ${Math.floor(surv.score)}`;
        if (overlayCopy) overlayCopy.textContent = `Best score: ${survBest}. Click below to deploy another run.`;
        if (startBtn) startBtn.textContent = "Play Again";
      } else {
        overlayEl.classList.add("is-hidden");
      }
    } else {
      if (rcsPad) rcsPad.hidden = false;
      if (dock.state === "ready") {
        overlayEl.classList.remove("is-hidden");
        if (overlayKicker) overlayKicker.textContent = "ORBITAL DOCK · ZERO-G RCS";
        if (overlayTitle) overlayTitle.textContent = "Manual station rendezvous";
        if (overlayCopy) overlayCopy.textContent = "Use WASD / Arrows to translate, Q / E to rotate, Space to stabilize (or use RCS buttons). Dock at <= 2.4 m/s and <= 10° error.";
        if (startBtn) startBtn.textContent = "Begin Approach";
      } else if (dock.state === "docked") {
        overlayEl.classList.remove("is-hidden");
        if (overlayKicker) overlayKicker.textContent = `SOFT CAPTURE · ${dock.grade}`;
        if (overlayTitle) overlayTitle.textContent = `Docked in ${dock.t.toFixed(1)} s`;
        if (overlayCopy) overlayCopy.textContent = `Fuel remaining: ${Math.round(dock.fuel)}%. Best mission rating: ${dockBest}.`;
        if (startBtn) startBtn.textContent = "Fly Again";
      } else if (dock.state === "crashed") {
        overlayEl.classList.remove("is-hidden");
        if (overlayKicker) overlayKicker.textContent = "APPROACH ABORTED";
        if (overlayTitle) overlayTitle.textContent = "Impact detected";
        if (overlayCopy) overlayCopy.textContent = "Reduce closing velocity under 2.4 m/s, align within 10°, and clear drifting debris.";
        if (startBtn) startBtn.textContent = "Retry Approach";
      } else {
        overlayEl.classList.add("is-hidden");
      }
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(300, Math.round(rect.width));
    H = Math.max(240, Math.round(rect.height));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (surv.state === "ready") { surv.px = W * 0.5; surv.py = H * 0.5; }
    if (mode === "survivors") drawSurvivors();
    else drawDock();
  }

  function frame(ts) {
    if (!inView || document.hidden) {
      raf = 0;
      return;
    }
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    if (mode === "survivors") {
      updateSurvivors(dt);
      drawSurvivors();
    } else {
      updateDock(dt);
      drawDock();
    }
    raf = requestAnimationFrame(frame);
  }

  function ensureLoop() {
    if (!inView || document.hidden || raf) return;
    lastTs = 0;
    raf = requestAnimationFrame(frame);
  }

  modeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      mode = btn.dataset.arcadeMode || "survivors";
      modeBtns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-selected", String(on));
      });
      if (upgradeModal) upgradeModal.hidden = true;
      if (mode === "survivors") resetSurvivors(false);
      else resetDock(false);
      ensureLoop();
    });
  });

  startBtn?.addEventListener("click", () => {
    if (mode === "survivors") resetSurvivors(true);
    else resetDock(true);
    canvas.focus({ preventScroll: true });
    ensureLoop();
  });

  resetBtn?.addEventListener("click", () => {
    if (mode === "survivors") resetSurvivors(false);
    else resetDock(false);
  });

  sfxBtn?.addEventListener("click", () => {
    soundOn = !soundOn;
    sfxBtn.textContent = soundOn ? "SFX: On" : "SFX: Off";
    sfxBtn.setAttribute("aria-pressed", String(soundOn));
  });

  // Pointer & touch steering on arcade canvas
  canvas.addEventListener("pointerdown", (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = e.clientX - r.left;
    pointer.y = e.clientY - r.top;
    pointer.active = true;
    pointer.down = true;
  });
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = e.clientX - r.left;
    pointer.y = e.clientY - r.top;
    pointer.active = true;
  });
  window.addEventListener("pointerup", () => { pointer.down = false; });

  // RCS on-screen buttons for mouse/mobile Docking
  document.querySelectorAll("[data-rcs]").forEach((btn) => {
    const dir = btn.dataset.rcs;
    const set = (v) => { if (dir in rcsHold) rcsHold[dir] = v; };
    btn.addEventListener("pointerdown", (e) => { e.preventDefault(); set(true); });
    btn.addEventListener("pointerup", () => set(false));
    btn.addEventListener("pointerleave", () => set(false));
    btn.addEventListener("pointercancel", () => set(false));
  });

  window.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea")) return;
    if (surv.state === "upgrade") {
      if (e.key === "1") { e.preventDefault(); pickUpgrade(0); return; }
      if (e.key === "2") { e.preventDefault(); pickUpgrade(1); return; }
      if (e.key === "3") { e.preventDefault(); pickUpgrade(2); return; }
    }
    const activePlay = (mode === "survivors" && surv.state === "playing") || (mode === "dock" && dock.state === "playing");
    if (activePlay && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    keys[e.code] = true;
  });
  window.addEventListener("keyup", (e) => { keys[e.code] = false; });

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver((entries) => {
    inView = entries.some((e) => e.isIntersecting);
    if (inView) ensureLoop();
    else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }, { threshold: 0.05 }).observe(canvas);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; }
    else ensureLoop();
  });

  resize();
  resetSurvivors(false);
})();
