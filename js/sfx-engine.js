/* Procedural Web Audio Arcade SFX Engine (Brotato-Inspired Tactile Sound Design)
   Zero external audio files — synthesizes layered oscillators, filtered noise bursts,
   pentatonic coin-streak plinks, cash-register shop clinks, electric crackles & sub-bass booms. */

export function createSfxEngine() {
  let ctx = null;
  let noiseBuf = null;
  let enabled = true;
  let coinStreak = 0;
  let lastCoinTime = 0;
  let lastShotTime = 0;
  let initTimer = 0;
  let pendingPlay = null;

  const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  function ensureCtx() {
    if (!enabled) return null;
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === "suspended") ctx.resume();
      if (!noiseBuf && ctx) {
        const len = Math.floor(ctx.sampleRate * 0.18);
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      return ctx;
    } catch {
      return null;
    }
  }

  function oscTone(c, t, freq0, freq1, dur, type = "sine", gainVal = 0.05, delay = 0) {
    const start = t + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(28, freq0), start);
    if (freq1 && freq1 !== freq0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(28, freq1), start + dur);
    }
    g.gain.setValueAtTime(0.0005, start);
    g.gain.linearRampToValueAtTime(gainVal, start + Math.min(0.012, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0005, start + dur);
    osc.connect(g).connect(c.destination);
    osc.start(start);
    osc.stop(start + dur + 0.01);
  }

  function noiseBurst(c, t, dur, filterType, freq0, freq1, gainVal = 0.05, q = 1.2, delay = 0) {
    if (!noiseBuf) return;
    const start = t + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filt = c.createBiquadFilter();
    filt.type = filterType;
    filt.Q.value = q;
    filt.frequency.setValueAtTime(Math.max(60, freq0), start);
    if (freq1 && freq1 !== freq0) {
      filt.frequency.exponentialRampToValueAtTime(Math.max(60, freq1), start + dur);
    }
    const g = c.createGain();
    g.gain.setValueAtTime(gainVal, start);
    g.gain.exponentialRampToValueAtTime(0.0005, start + dur);
    src.connect(filt).connect(g).connect(c.destination);
    src.start(start);
    src.stop(start + dur + 0.01);
  }

  function play(name, extra = 0) {
    if (!enabled) return;
    // On cold start, wait briefly after the click burst settles before booting Web Audio so clicks paint in <16ms
    if (!ctx) {
      pendingPlay = [name, extra];
      if (initTimer) clearTimeout(initTimer);
      initTimer = setTimeout(() => {
        initTimer = 0;
        const job = pendingPlay;
        pendingPlay = null;
        if (enabled && job && ensureCtx()) play(job[0], job[1]);
      }, 180);
      return;
    }
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime;

    switch (name) {
      case "shootRailgun": {
        if (t - lastShotTime < 0.045) return;
        lastShotTime = t;
        const j = 0.94 + Math.random() * 0.14;
        oscTone(c, t, 880 * j, 340 * j, 0.065, "triangle", 0.032);
        noiseBurst(c, t, 0.03, "highpass", 2800, 1400, 0.016, 1.0);
        break;
      }
      case "shootScatter": {
        if (t - lastShotTime < 0.06) return;
        lastShotTime = t;
        oscTone(c, t, 175, 48, 0.13, "sine", 0.075);
        noiseBurst(c, t, 0.11, "bandpass", 1400, 380, 0.055, 0.9);
        break;
      }
      case "shootLaser": {
        oscTone(c, t, 420, 1180, 0.22, "sawtooth", 0.038);
        oscTone(c, t, 840, 2100, 0.2, "sine", 0.03, 0.015);
        noiseBurst(c, t, 0.18, "bandpass", 2400, 900, 0.025, 2.2);
        break;
      }
      case "shootChain": {
        oscTone(c, t, 1420, 620, 0.07, "square", 0.024);
        oscTone(c, t, 1850, 920, 0.06, "sawtooth", 0.02, 0.035);
        noiseBurst(c, t, 0.09, "highpass", 3600, 1800, 0.028, 1.8);
        break;
      }
      case "shootMissile": {
        oscTone(c, t, 280, 560, 0.14, "triangle", 0.03);
        noiseBurst(c, t, 0.16, "bandpass", 900, 2400, 0.038, 1.4);
        break;
      }
      case "shootFlamer": {
        if (t - lastShotTime < 0.055) return;
        lastShotTime = t;
        noiseBurst(c, t, 0.1, "bandpass", 620, 1550, 0.032, 0.9);
        oscTone(c, t, 220, 140, 0.08, "sawtooth", 0.014);
        break;
      }
      case "shootBoomerang": {
        oscTone(c, t, 480, 760, 0.11, "triangle", 0.034);
        oscTone(c, t, 760, 420, 0.11, "sine", 0.024, 0.06);
        noiseBurst(c, t, 0.09, "bandpass", 1800, 2900, 0.02, 2.2);
        break;
      }
      case "keystonePick": {
        [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          oscTone(c, t, f, f * 1.03, 0.28, "triangle", 0.052, idx * 0.055);
        });
        break;
      }
      case "enemyShot": {
        oscTone(c, t, 640, 320, 0.085, "sawtooth", 0.024);
        break;
      }
      case "novaPulse": {
        oscTone(c, t, 190, 42, 0.28, "sine", 0.085);
        oscTone(c, t, 540, 270, 0.22, "triangle", 0.042);
        noiseBurst(c, t, 0.18, "lowpass", 900, 180, 0.04, 1.0);
        break;
      }
      case "vortexDrop": {
        oscTone(c, t, 310, 88, 0.3, "sine", 0.055);
        oscTone(c, t, 155, 240, 0.28, "triangle", 0.035, 0.04);
        break;
      }
      case "hitCrit": {
        oscTone(c, t, 1280, 1920, 0.085, "triangle", 0.042);
        oscTone(c, t, 2100, 1480, 0.06, "sine", 0.025, 0.02);
        break;
      }
      case "enemyShatter": {
        const j = 0.88 + Math.random() * 0.24;
        oscTone(c, t, 460 * j, 165 * j, 0.095, "triangle", 0.036);
        noiseBurst(c, t, 0.07, "bandpass", 2200 * j, 800, 0.028, 1.5);
        break;
      }
      case "explosion": {
        oscTone(c, t, 130, 34, 0.26, "sine", 0.085);
        noiseBurst(c, t, 0.24, "lowpass", 1100, 140, 0.065, 0.8);
        break;
      }
      case "pickupCredit": {
        // Brotato dopamine pentatonic climb on rapid credit pickups!
        if (t - lastCoinTime < 0.42) coinStreak = Math.min(PENTATONIC.length - 1, coinStreak + 1);
        else coinStreak = 0;
        lastCoinTime = t;
        const f = PENTATONIC[coinStreak];
        oscTone(c, t, f, f * 1.25, 0.07, "sine", 0.036);
        oscTone(c, t, f * 2, f * 2.2, 0.045, "triangle", 0.015, 0.015);
        break;
      }
      case "pickupMedkit": {
        oscTone(c, t, 523.25, 523.25, 0.09, "triangle", 0.048, 0);
        oscTone(c, t, 659.25, 659.25, 0.1, "triangle", 0.048, 0.06);
        oscTone(c, t, 783.99, 1046.5, 0.16, "sine", 0.052, 0.12);
        break;
      }
      case "pickupCrate": {
        [587.33, 739.99, 880, 1174.66].forEach((f, idx) => {
          oscTone(c, t, f, f * 1.06, 0.14, "triangle", 0.05, idx * 0.055);
        });
        break;
      }
      case "dash": {
        noiseBurst(c, t, 0.14, "bandpass", 420, 2600, 0.05, 1.6);
        oscTone(c, t, 360, 740, 0.1, "sine", 0.032);
        break;
      }
      case "dodge": {
        oscTone(c, t, 740, 1240, 0.09, "sine", 0.038);
        noiseBurst(c, t, 0.07, "highpass", 2400, 4200, 0.02, 1.2);
        break;
      }
      case "shieldBlock": {
        oscTone(c, t, 680, 310, 0.16, "triangle", 0.058);
        oscTone(c, t, 1120, 840, 0.14, "sine", 0.035);
        break;
      }
      case "playerHit": {
        oscTone(c, t, 155, 52, 0.24, "sawtooth", 0.072);
        noiseBurst(c, t, 0.16, "lowpass", 640, 150, 0.055, 1.0);
        break;
      }
      case "levelUp": {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          oscTone(c, t, f, f, 0.16, "triangle", 0.048, idx * 0.05);
        });
        break;
      }
      case "waveStart": {
        oscTone(c, t, 293.66, 440, 0.16, "triangle", 0.05, 0);
        oscTone(c, t, 440, 587.33, 0.24, "triangle", 0.058, 0.12);
        break;
      }
      case "waveClear": {
        [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, idx) => {
          oscTone(c, t, f, f * 1.02, 0.24, "triangle", 0.055, idx * 0.065);
        });
        break;
      }
      case "interestPayout": {
        // Rapid cascading golden coin clinks for Piggy Bank interest!
        const count = Math.min(6, Math.max(2, extra || 4));
        for (let i = 0; i < count; i++) {
          const f = PENTATONIC[(i + 2) % PENTATONIC.length];
          oscTone(c, t, f, f * 1.18, 0.08, "sine", 0.04, i * 0.055);
        }
        break;
      }
      case "shopBuy": {
        oscTone(c, t, 987.77, 987.77, 0.06, "triangle", 0.045, 0);
        oscTone(c, t, 1318.51, 1480, 0.14, "sine", 0.052, 0.055);
        break;
      }
      case "shopSell": {
        oscTone(c, t, 783.99, 1046.5, 0.1, "sine", 0.042, 0);
        oscTone(c, t, 1046.5, 1174.66, 0.12, "triangle", 0.036, 0.06);
        break;
      }
      case "shopMerge": {
        [523.25, 783.99, 1046.5, 1567.98].forEach((f, idx) => {
          oscTone(c, t, f, f * 1.04, 0.18, "triangle", 0.052, idx * 0.05);
        });
        break;
      }
      case "shopReroll": {
        noiseBurst(c, t, 0.07, "bandpass", 1200, 2600, 0.032, 2.0);
        oscTone(c, t, 460, 680, 0.09, "sine", 0.036);
        break;
      }
      case "shopLock": {
        oscTone(c, t, extra ? 620 : 420, extra ? 740 : 340, 0.065, "square", 0.025);
        break;
      }
      default: {
        oscTone(c, t, 520, 660, 0.09, "sine", 0.04);
      }
    }
  }

  return {
    play,
    playTone(freq, dur, type = "sine", gainVal = 0.05, slideTo = null) {
      const c = ensureCtx();
      if (!c) return;
      oscTone(c, c.currentTime, freq, slideTo || freq, dur, type, gainVal);
    },
    setEnabled(v) { enabled = Boolean(v); },
    isEnabled() { return enabled; },
  };
}
