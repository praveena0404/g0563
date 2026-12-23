(() => {
  const canvas = document.getElementById("raceCanvas");
  const ctx = canvas.getContext("2d");

  const speedEl = document.getElementById("speedValue");
  const surfaceEl = document.getElementById("surfaceBadge");
  const lapEl = document.getElementById("lapValue");
  const energyEl = document.getElementById("energyValue");
  const checkpointEl = document.getElementById("checkpointValue");
  const levelEl = document.getElementById("levelValue");
  const scoreEl = document.getElementById("scoreValue");
  const timeEl = document.getElementById("timeValue");
  const bestEl = document.getElementById("bestValue");
  const hitsEl = document.getElementById("hitsValue");
  const progressFillEl = document.getElementById("progressFill");
  const progressPctEl = document.getElementById("progressPct");
  const tipBannerEl = document.getElementById("tipBanner");
  const endOverlayEl = document.getElementById("endOverlay");
  const endBadgeEl = document.getElementById("endBadge");
  const endTitleEl = document.getElementById("endTitle");
  const endReasonEl = document.getElementById("endReason");
  const endScoreEl = document.getElementById("endScore");
  const endLevelEl = document.getElementById("endLevel");
  const restartBtn = document.getElementById("restartBtn");
  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const pauseOverlayEl = document.getElementById("pauseOverlay");
  const resumeBtn = document.getElementById("resumeBtn");
  const pauseRestartBtn = document.getElementById("pauseRestartBtn");
  const nitroFillEl = document.getElementById("nitroFill");
  const nitroPctEl = document.getElementById("nitroPct");
  const heatFillEl = document.getElementById("heatFill");
  const heatPctEl = document.getElementById("heatPct");

  // Resize canvas to match device pixel ratio for crisp rendering
  let viewWidth = window.innerWidth;
  let viewHeight = window.innerHeight;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewWidth = window.innerWidth;
    viewHeight = window.innerHeight;
    canvas.width = Math.floor(viewWidth * dpr);
    canvas.height = Math.floor(viewHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  // --- Track Definition (Closed Catmull-Rom Spline with sharp turns) ---
  const controlPoints = [
    { x: 0, y: -620 },
    { x: 680, y: -620 },
    { x: 1180, y: -380 },
    { x: 980, y: 40 },
    { x: 1260, y: 360 },
    { x: 820, y: 690 },
    { x: 250, y: 480 },
    { x: -160, y: 820 },
    { x: -860, y: 680 },
    { x: -1160, y: 180 },
    { x: -880, y: -220 },
    { x: -1080, y: -480 },
    { x: -520, y: -620 },
  ];

  const ROAD_WIDTH = 155;
  const CURB_WIDTH = 14;

  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return {
      x:
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
      y:
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    };
  }

  // Sample dense track points with normals
  const trackPoints = [];
  const SEGMENTS_PER_CP = 36;
  const n = controlPoints.length;
  for (let i = 0; i < n; i++) {
    const p0 = controlPoints[(i - 1 + n) % n];
    const p1 = controlPoints[i];
    const p2 = controlPoints[(i + 1) % n];
    const p3 = controlPoints[(i + 2) % n];
    for (let s = 0; s < SEGMENTS_PER_CP; s++) {
      const t = s / SEGMENTS_PER_CP;
      trackPoints.push(catmullRom(p0, p1, p2, p3, t));
    }
  }

  // Compute tangents & normals for each track point
  for (let i = 0; i < trackPoints.length; i++) {
    const prev = trackPoints[(i - 1 + trackPoints.length) % trackPoints.length];
    const next = trackPoints[(i + 1) % trackPoints.length];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    trackPoints[i].tx = dx / len;
    trackPoints[i].ty = dy / len;
    trackPoints[i].nx = -dy / len;
    trackPoints[i].ny = dx / len;
  }

  // Helper: distance from point to nearest track centerline
  function getTrackInfo(x, y) {
    let minDistSq = Infinity;
    let nearestIdx = 0;
    for (let i = 0; i < trackPoints.length; i++) {
      const pt = trackPoints[i];
      const dx = x - pt.x;
      const dy = y - pt.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        nearestIdx = i;
      }
    }
    return {
      dist: Math.sqrt(minDistSq),
      index: nearestIdx,
      point: trackPoints[nearestIdx],
    };
  }

  // --- Scenery Generation (Trees, Grandstands, Tire Barriers) ---
  const trees = [];
  const seededRandom = (seed) => {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  };
  const rand = seededRandom(4207);

  for (let i = 0; i < 240; i++) {
    const tx = (rand() - 0.5) * 3400;
    const ty = (rand() - 0.5) * 2400;
    const info = getTrackInfo(tx, ty);
    if (info.dist > ROAD_WIDTH * 0.5 + CURB_WIDTH + 65) {
      trees.push({
        x: tx,
        y: ty,
        radius: 18 + rand() * 22,
        hue: 105 + rand() * 28,
        light: 24 + rand() * 14,
      });
    }
  }

  // Grandstands near start/finish straight
  const grandstands = [
    { x: 260, y: -810, w: 340, h: 64, angle: 0 },
    { x: -220, y: -810, w: 280, h: 64, angle: 0 },
  ];

  // Static road obstacles (traffic cones / barriers placed along the track)
  const roadObstacles = [];
  const obstaclePlacements = [
    { idx: 35, offset: -36 },
    { idx: 42, offset: 38 },
    { idx: 78, offset: -34 },
    { idx: 110, offset: 36 },
    { idx: 145, offset: -35 },
    { idx: 175, offset: 35 },
    { idx: 215, offset: -38 },
    { idx: 245, offset: 0 },
    { idx: 295, offset: -36 },
    { idx: 335, offset: 36 },
    { idx: 385, offset: -34 },
    { idx: 420, offset: 34 },
  ];
  for (const op of obstaclePlacements) {
    const pt = trackPoints[op.idx % trackPoints.length];
    roadObstacles.push({
      x: pt.x + pt.nx * op.offset,
      y: pt.y + pt.ny * op.offset,
      radius: 13,
    });
  }

  // Moving obstacles (oscillating hazard drones across the track)
  const movingObstacles = [
    { idx: 68, amp: 52, speed: 2.2, phase: 0, radius: 15, x: 0, y: 0 },
    { idx: 165, amp: 54, speed: 2.5, phase: 1.5, radius: 15, x: 0, y: 0 },
    { idx: 265, amp: 52, speed: 2.1, phase: 3.1, radius: 15, x: 0, y: 0 },
    { idx: 360, amp: 50, speed: 2.4, phase: 0.8, radius: 15, x: 0, y: 0 },
  ];

  // Limited cooling zones (blue mist pads that accelerate cooling)
  const coolingZones = [125, 290].map((idx) => {
    const pt = trackPoints[idx % trackPoints.length];
    return { x: pt.x, y: pt.y, radius: 55 };
  });

  // Moving barriers (sliding gates across the track)
  const movingBarriers = [
    { idx: 105, amp: 48, speed: 1.6, phase: 0, width: 54, x: 0, y: 0, angle: 0 },
    { idx: 325, amp: 48, speed: 1.8, phase: 2.1, width: 54, x: 0, y: 0, angle: 0 },
  ];

  // Rotating road hazards (spinning blade hazards)
  const rotatingHazards = [
    { idx: 140, angle: 0, speed: 2.4, radius: 26 },
    { idx: 280, angle: 1.0, speed: -2.6, radius: 26 },
  ].map((rh) => {
    const pt = trackPoints[rh.idx % trackPoints.length];
    return { ...rh, x: pt.x, y: pt.y };
  });

  // Rival vehicles following the track
  const rivals = [
    { progress: 0.06, speed: 290, offset: -26, color: "#ef4444", x: 0, y: 0, angle: 0 },
    { progress: 0.14, speed: 265, offset: 26, color: "#10b981", x: 0, y: 0, angle: 0 },
  ];

  // Changing track conditions
  const trackConditions = [
    { name: "DRY", gripMult: 1.0, dragMult: 1.0 },
    { name: "WET", gripMult: 0.65, dragMult: 0.992 },
    { name: "ICY", gripMult: 0.38, dragMult: 0.998 },
  ];

  // Objective 1: Energy Targets
  const energyIndices = [25, 65, 115, 160, 210, 260, 315, 365];
  const energyTargets = energyIndices.map((idx, i) => {
    const pt = trackPoints[idx % trackPoints.length];
    const offset = (i % 2 === 0 ? 1 : -1) * 42;
    return {
      x: pt.x + pt.nx * offset,
      y: pt.y + pt.ny * offset,
      radius: 14,
      collected: false,
    };
  });
  let energyCollected = 0;

  // Objective 2: Sequential Checkpoints
  const checkpointIndices = [90, 185, 280, 360];
  const checkpoints = checkpointIndices.map((idx) => {
    const pt = trackPoints[idx % trackPoints.length];
    return {
      x: pt.x,
      y: pt.y,
      angle: Math.atan2(pt.ty, pt.tx),
      reached: false,
    };
  });
  let currentCheckpoint = 0;

  // --- Input Handling ---
  const keys = {};
  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    initAudio();
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
    }
  });
  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
  });

  // --- Procedural Web Audio Synthesizer ---
  let audioCtx = null;
  let engineOsc = null;
  let engineGain = null;

  function initAudio() {
    if (audioCtx) {
      if (audioCtx.state === "suspended") audioCtx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    audioCtx = new AudioCtx();

    engineOsc = audioCtx.createOscillator();
    engineOsc.type = "sawtooth";
    engineOsc.frequency.value = 55;

    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 320;

    engineGain = audioCtx.createGain();
    engineGain.gain.value = 0.03;

    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(audioCtx.destination);
    engineOsc.start();
  }

  function playTone(freqStart, freqEnd, duration, type = "sine", vol = 0.12) {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, freqEnd),
      audioCtx.currentTime + duration
    );
    gain.gain.setValueAtTime(vol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  }

  function playNitroSound() {
    playTone(180, 520, 0.25, "sawtooth", 0.09);
  }

  function playOverheatWarning() {
    playTone(680, 440, 0.18, "square", 0.1);
  }

  function playCollisionSound() {
    playTone(130, 38, 0.16, "triangle", 0.18);
  }

  function playLevelCompleteSound() {
    if (!audioCtx) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      setTimeout(() => playTone(freq, freq * 1.02, 0.22, "triangle", 0.1), i * 80);
    });
  }

  // --- Car State ---
  const startPt = trackPoints[0];
  const car = {
    x: startPt.x,
    y: startPt.y,
    angle: Math.atan2(startPt.ty, startPt.tx),
    vx: 0,
    vy: 0,
    speed: 0,
    steerAngle: 0,
    width: 24,
    height: 46,
  };

  // Skid marks & particles
  const skidMarks = [];
  const particles = [];

  // Nitro boost & engine heat state
  const nitro = {
    charge: 100,
    active: false,
    wasActive: false,
    heat: 0,
    overheated: false,
  };

  // Lap, level, countdown timer & score
  let lap = 1;
  let level = 1;
  let score = 0;
  let championshipMode = false;
  let cleanDrivingTime = 0;
  let peakHeatWithoutOverheat = 0;
  let lapStartTime = performance.now();
  let timeRemaining = 60;
  let bestLapMs = null;
  let passedHalfway = false;
  const MAX_COLLISIONS = 8;
  let collisions = 0;
  let hitCooldown = 0;
  let unlockedLevel = Number(localStorage.getItem("apexUnlockedLevel") || 1);
  let gameState = "playing"; // "playing" | "paused" | "level_complete" | "victory" | "failed"

  function triggerEndState(state, title, reason) {
    gameState = state;
    endOverlayEl.classList.remove("hidden");
    endBadgeEl.textContent =
      state === "victory"
        ? "VICTORY"
        : state === "level_complete"
        ? "LEVEL COMPLETE"
        : "RACE FAILED";
    endBadgeEl.classList.toggle("fail", state === "failed");
    endTitleEl.textContent = title;
    endReasonEl.textContent = reason;
    endScoreEl.textContent = String(Math.floor(score));
    endLevelEl.textContent = String(level);
    nextLevelBtn.classList.toggle("hidden", state !== "level_complete");
  }

  function startNextLevel() {
    if (gameState !== "level_complete") return;
    endOverlayEl.classList.add("hidden");
    gameState = "playing";
    lap += 1;
    level = Math.min(5, level + 1);
    unlockedLevel = Math.max(unlockedLevel, level);
    localStorage.setItem("apexUnlockedLevel", String(unlockedLevel));
    if (level >= 3) championshipMode = true;
    lapEl.textContent = String(lap);
    levelEl.textContent = championshipMode ? `${level} ★` : String(level);
    timeRemaining = Math.max(35, 60 - (level - 1) * 5);
    lapStartTime = performance.now();
    passedHalfway = false;
    car.x = startPt.x;
    car.y = startPt.y;
    car.vx = 0;
    car.vy = 0;
    car.angle = Math.atan2(startPt.ty, startPt.tx);
    currentCheckpoint = 0;
    checkpoints.forEach((cp) => (cp.reached = false));
    checkpointEl.textContent = `0 / ${checkpoints.length}`;
    energyCollected = 0;
    energyTargets.forEach((et) => (et.collected = false));
    energyEl.textContent = `0 / ${energyTargets.length}`;
  }

  function togglePause() {
    if (gameState === "playing") {
      gameState = "paused";
      pauseOverlayEl.classList.remove("hidden");
    } else if (gameState === "paused") {
      gameState = "playing";
      pauseOverlayEl.classList.add("hidden");
      lastTime = performance.now();
    }
  }

  function resetGame() {
    gameState = "playing";
    endOverlayEl.classList.add("hidden");
    lap = 1;
    level = 1;
    score = 0;
    championshipMode = false;
    collisions = 0;
    hitCooldown = 0;
    timeRemaining = 60;
    passedHalfway = false;
    lapStartTime = performance.now();
    nitro.charge = 100;
    nitro.heat = 0;
    nitro.overheated = false;
    car.x = startPt.x;
    car.y = startPt.y;
    car.vx = 0;
    car.vy = 0;
    car.angle = Math.atan2(startPt.ty, startPt.tx);
    currentCheckpoint = 0;
    checkpoints.forEach((cp) => (cp.reached = false));
    energyCollected = 0;
    energyTargets.forEach((et) => (et.collected = false));
    lapEl.textContent = "1";
    levelEl.textContent = "1";
    hitsEl.textContent = `0 / ${MAX_COLLISIONS}`;
    checkpointEl.textContent = `0 / ${checkpoints.length}`;
    energyEl.textContent = `0 / ${energyTargets.length}`;
  }

  restartBtn.addEventListener("click", resetGame);
  nextLevelBtn.addEventListener("click", startNextLevel);
  resumeBtn.addEventListener("click", togglePause);
  pauseRestartBtn.addEventListener("click", () => {
    pauseOverlayEl.classList.add("hidden");
    resetGame();
  });
  window.addEventListener("keydown", (e) => {
    if (e.code === "KeyP" || e.code === "Escape") togglePause();
    if (e.code === "KeyR") {
      pauseOverlayEl.classList.add("hidden");
      resetGame();
    }
    if (e.code === "KeyN" && gameState === "level_complete") startNextLevel();
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "KeyC") {
      championshipMode = !championshipMode;
      level = championshipMode ? Math.max(3, level) : 1;
      levelEl.textContent = championshipMode ? `${level} ★` : String(level);
    }
  });

  // Camera state
  const camera = {
    x: car.x,
    y: car.y,
    shake: 0,
  };

  function carOverlapsCircle(cx, cy, r) {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const rx = -fy;
    const ry = fx;
    const dx = cx - car.x;
    const dy = cy - car.y;
    const localForward = dx * fx + dy * fy;
    const localRight = dx * rx + dy * ry;
    const halfH = car.height / 2;
    const halfW = car.width / 2;
    const clampedF = Math.max(-halfH, Math.min(halfH, localForward));
    const clampedR = Math.max(-halfW, Math.min(halfW, localRight));
    const distF = localForward - clampedF;
    const distR = localRight - clampedR;
    return distF * distF + distR * distR < r * r;
  }

  function resolveCircleCollision(cx, cy, r) {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const rx = -fy;
    const ry = fx;
    const dx = cx - car.x;
    const dy = cy - car.y;
    const localForward = dx * fx + dy * fy;
    const localRight = dx * rx + dy * ry;
    const halfH = car.height / 2;
    const halfW = car.width / 2;
    const clampedF = Math.max(-halfH, Math.min(halfH, localForward));
    const clampedR = Math.max(-halfW, Math.min(halfW, localRight));
    const closestX = car.x + fx * clampedF + rx * clampedR;
    const closestY = car.y + fy * clampedF + ry * clampedR;

    const sepX = closestX - cx;
    const sepY = closestY - cy;
    const dist = Math.hypot(sepX, sepY);
    if (dist < r && dist > 0.0001) {
      const nx = sepX / dist;
      const ny = sepY / dist;
      const overlap = r - dist;
      car.x += nx * overlap;
      car.y += ny * overlap;

      const vn = car.vx * nx + car.vy * ny;
      if (vn < 0) {
        car.vx -= 1.45 * vn * nx;
        car.vy -= 1.45 * vn * ny;
        car.vx *= 0.72;
        car.vy *= 0.72;
        camera.shake = Math.min(12, Math.abs(vn) * 0.025);
        cleanDrivingTime = 0;
        playCollisionSound();
        if (hitCooldown <= 0 && gameState === "playing") {
          collisions += 1;
          hitCooldown = 0.45;
          hitsEl.textContent = `${collisions} / ${MAX_COLLISIONS}`;
          if (collisions >= MAX_COLLISIONS) {
            triggerEndState(
              "failed",
              "Vehicle Wrecked!",
              `You exceeded the ${MAX_COLLISIONS}-collision limit.`
            );
          }
        }
      }
    }
  }

  function resolveRectCollision(rx, ry, rw, rh) {
    const carRadius = 18;
    const halfW = rw / 2;
    const halfH = rh / 2;
    const closestX = Math.max(rx - halfW, Math.min(car.x, rx + halfW));
    const closestY = Math.max(ry - halfH, Math.min(car.y, ry + halfH));
    const dx = car.x - closestX;
    const dy = car.y - closestY;
    const dist = Math.hypot(dx, dy);
    if (dist < carRadius && dist > 0.0001) {
      const nx = dx / dist;
      const ny = dy / dist;
      car.x += nx * (carRadius - dist);
      car.y += ny * (carRadius - dist);

      const vn = car.vx * nx + car.vy * ny;
      if (vn < 0) {
        car.vx -= 1.4 * vn * nx;
        car.vy -= 1.4 * vn * ny;
        car.vx *= 0.7;
        car.vy *= 0.7;
        camera.shake = Math.min(12, Math.abs(vn) * 0.025);
      }
    }
  }

  function formatTime(ms) {
    const totalSec = ms / 1000;
    const mins = Math.floor(totalSec / 60);
    const secs = Math.floor(totalSec % 60);
    const tenths = Math.floor((ms % 1000) / 100);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
  }

  // --- Update Loop ---
  let lastTime = performance.now();
  function update(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    if (gameState !== "playing") return;
    hitCooldown = Math.max(0, hitCooldown - dt);

    const accelInput =
      (keys["KeyW"] || keys["ArrowUp"] ? 1 : 0) -
      (keys["KeyS"] || keys["ArrowDown"] ? 1 : 0);
    const steerInput =
      (keys["KeyD"] || keys["ArrowRight"] ? 1 : 0) -
      (keys["KeyA"] || keys["ArrowLeft"] ? 1 : 0);
    const drifting = Boolean(keys["Space"]);
    const boostPressed = Boolean(keys["ShiftLeft"] || keys["ShiftRight"]);

    const trackInfo = getTrackInfo(car.x, car.y);
    const lvl = Math.min(5, level);
    const speedScale = 1 + (lvl - 1) * 0.12;
    const rivalScale = 1 + (lvl - 1) * 0.15;
    const heatScale = 1 + (lvl - 1) * 0.18;
    const obstacleSpeedScale = 1 + (lvl - 1) * 0.15;
    const activeRoadWidth = championshipMode ? 130 : ROAD_WIDTH;
    const onRoad = trackInfo.dist <= activeRoadWidth * 0.5 + CURB_WIDTH * 0.5;

    // Nitro boost activation, recharge & cooling system
    nitro.active =
      boostPressed && !nitro.overheated && nitro.charge > 0 && accelInput >= 0;
    if (nitro.active) {
      if (!nitro.wasActive) {
        nitro.heat = Math.min(100, nitro.heat + 12 * heatScale);
        playNitroSound();
      }
      nitro.charge = Math.max(0, nitro.charge - 35 * dt);
      nitro.heat = Math.min(100, nitro.heat + 22 * heatScale * dt);
      if (nitro.heat >= 100) {
        nitro.overheated = true;
        playOverheatWarning();
      }
    } else {
      const activeCoolingZones = championshipMode
        ? coolingZones.slice(0, 1)
        : coolingZones;
      const inCoolingZone = activeCoolingZones.some(
        (cz) => Math.hypot(car.x - cz.x, car.y - cz.y) < cz.radius
      );
      const passiveCool = championshipMode ? 5 : 8;
      const coolRate = inCoolingZone ? 28 : passiveCool;
      nitro.charge = Math.min(100, nitro.charge + 12 * dt);
      nitro.heat = Math.max(0, nitro.heat - coolRate * dt);
      if (nitro.overheated && nitro.heat <= 40) {
        nitro.overheated = false;
      }
      // Cooling animation particles when in a cooling zone
      if (inCoolingZone && Math.random() < 0.55) {
        particles.push({
          x: car.x + (Math.random() - 0.5) * 28,
          y: car.y + (Math.random() - 0.5) * 28,
          vx: (Math.random() - 0.5) * 25,
          vy: -20 - Math.random() * 25,
          life: 0.4,
          maxLife: 0.4,
          size: 4 + Math.random() * 4,
          color: "rgba(125, 211, 252,",
        });
      }
    }
    nitro.wasActive = nitro.active;

    // Overheat steam particles
    if (nitro.overheated && Math.random() < 0.45) {
      particles.push({
        x: car.x + (Math.random() - 0.5) * 14,
        y: car.y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 20,
        vy: -25 - Math.random() * 20,
        life: 0.45,
        maxLife: 0.45,
        size: 5 + Math.random() * 5,
        color: "rgba(248, 113, 113,",
      });
    }

    // Update engine sound pitch & volume
    if (engineOsc && engineGain && audioCtx) {
      const targetFreq = 50 + car.speed * 0.22 + (nitro.active ? 45 : 0);
      engineOsc.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.05);
      const targetGain = 0.025 + Math.min(0.06, car.speed * 0.00008);
      engineGain.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.05);
    }

    // Changing track condition (cycles every 20 seconds)
    const condIdx = Math.floor((now * 0.001) / 20) % trackConditions.length;
    const condition = trackConditions[condIdx];

    // Physics parameters
    const boostMult = nitro.active ? 1.75 : 1;
    const maxBoostMult = nitro.active ? 1.45 : 1;
    const overheatMult = nitro.overheated ? 0.55 : 1;
    const engineForce =
      (onRoad ? 540 : 320) * speedScale * boostMult * (nitro.overheated ? 0.6 : 1);
    const maxSpeed = (onRoad ? 620 : 310) * speedScale * maxBoostMult * overheatMult;
    const drag = (onRoad ? (drifting ? 0.985 : 0.982) : 0.945) * condition.dragMult;
    const grip = (drifting ? 3.2 : onRoad ? 8.5 : 5.0) * condition.gripMult;

    // Forward and lateral unit vectors
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const rx = -fy;
    const ry = fx;

    // Decompose velocity into forward & lateral
    let forwardVel = car.vx * fx + car.vy * fy;
    let lateralVel = car.vx * rx + car.vy * ry;

    // Apply acceleration / braking / reverse
    if (accelInput > 0) {
      forwardVel += engineForce * dt;
    } else if (accelInput < 0) {
      if (forwardVel > 20) {
        // Strong braking when moving forward
        forwardVel = Math.max(0, forwardVel - 780 * dt);
      } else {
        // Reverse
        forwardVel -= engineForce * 0.75 * dt;
      }
    }

    // Clamp forward speed
    forwardVel = Math.max(-maxSpeed * 0.4, Math.min(maxSpeed, forwardVel));

    // Steering (stronger when moving, smooth wheel angle)
    const speedFactor = Math.min(Math.abs(forwardVel) / 140, 1);
    const reverseSign = forwardVel >= -10 ? 1 : -1;
    const turnRate = (drifting ? 3.3 : 2.6) * speedFactor * reverseSign;
    car.angle += steerInput * turnRate * dt;
    const targetSteer = steerInput * 0.42;
    car.steerAngle += (targetSteer - car.steerAngle) * (1 - Math.exp(-14 * dt));

    // Dampen lateral velocity (tire grip)
    lateralVel *= Math.exp(-grip * dt);

    // Reconstruct world velocity
    const nfx = Math.cos(car.angle);
    const nfy = Math.sin(car.angle);
    const nrx = -nfy;
    const nry = nfx;

    car.vx = (nfx * forwardVel + nrx * lateralVel) * Math.pow(drag, dt * 60);
    car.vy = (nfy * forwardVel + nry * lateralVel) * Math.pow(drag, dt * 60);

    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.speed = Math.hypot(car.vx, car.vy);

    // World boundary soft containment
    const WORLD_LIMIT_X = 1650;
    const WORLD_LIMIT_Y = 1150;
    if (car.x < -WORLD_LIMIT_X) {
      car.x = -WORLD_LIMIT_X;
      car.vx *= -0.4;
    } else if (car.x > WORLD_LIMIT_X) {
      car.x = WORLD_LIMIT_X;
      car.vx *= -0.4;
    }
    if (car.y < -WORLD_LIMIT_Y) {
      car.y = -WORLD_LIMIT_Y;
      car.vy *= -0.4;
    } else if (car.y > WORLD_LIMIT_Y) {
      car.y = WORLD_LIMIT_Y;
      car.vy *= -0.4;
    }

    // Obstacle collision detection (trees, grandstands & static road obstacles)
    for (const t of trees) {
      resolveCircleCollision(t.x, t.y, t.radius * 0.65);
    }
    for (const g of grandstands) {
      resolveRectCollision(g.x, g.y, g.w, g.h);
    }
    for (const obs of roadObstacles) {
      resolveCircleCollision(obs.x, obs.y, obs.radius);
    }

    // Update & collide with moving obstacles
    const tSec = now * 0.001;
    for (const mo of movingObstacles) {
      const pt = trackPoints[mo.idx % trackPoints.length];
      const offset = Math.sin(tSec * mo.speed * obstacleSpeedScale + mo.phase) * mo.amp;
      mo.x = pt.x + pt.nx * offset;
      mo.y = pt.y + pt.ny * offset;
      const prevVx = car.vx;
      const prevVy = car.vy;
      resolveCircleCollision(mo.x, mo.y, mo.radius);
      if (car.vx !== prevVx || car.vy !== prevVy) {
        score = Math.max(0, score - 50);
      }
    }

    // Update & collide with moving barriers
    for (const mb of movingBarriers) {
      const pt = trackPoints[mb.idx % trackPoints.length];
      const offset = Math.sin(tSec * mb.speed * obstacleSpeedScale + mb.phase) * mb.amp;
      mb.x = pt.x + pt.nx * offset;
      mb.y = pt.y + pt.ny * offset;
      mb.angle = Math.atan2(pt.ty, pt.tx);
      resolveCircleCollision(mb.x, mb.y, mb.width * 0.42);
    }

    // Update & collide with rotating road hazards
    for (const rh of rotatingHazards) {
      rh.angle += rh.speed * obstacleSpeedScale * dt;
      resolveCircleCollision(rh.x, rh.y, rh.radius * 0.8);
    }

    // Update & collide with rival vehicles
    for (const rv of rivals) {
      rv.progress =
        (rv.progress + (rv.speed * rivalScale * dt) / (trackPoints.length * 14)) % 1;
      const idx = Math.floor(rv.progress * trackPoints.length) % trackPoints.length;
      const pt = trackPoints[idx];
      rv.x = pt.x + pt.nx * rv.offset;
      rv.y = pt.y + pt.ny * rv.offset;
      rv.angle = Math.atan2(pt.ty, pt.tx);
      resolveCircleCollision(rv.x, rv.y, 18);
    }

    // Objective 1: Collect energy targets (accurate sprite OBB overlap)
    for (const et of energyTargets) {
      if (!et.collected && carOverlapsCircle(et.x, et.y, et.radius)) {
        et.collected = true;
        energyCollected += 1;
        score += 150;
        nitro.charge = Math.min(100, nitro.charge + 25);
        energyEl.textContent = `${energyCollected} / ${energyTargets.length}`;
      }
    }

    // Objective 2: Reach sequential checkpoints
    if (currentCheckpoint < checkpoints.length) {
      const cp = checkpoints[currentCheckpoint];
      if (Math.hypot(car.x - cp.x, car.y - cp.y) < ROAD_WIDTH * 0.55) {
        cp.reached = true;
        currentCheckpoint += 1;
        score += 250;
        checkpointEl.textContent = `${currentCheckpoint} / ${checkpoints.length}`;
      }
    }
    car.speed = Math.hypot(car.vx, car.vy);
    camera.shake = Math.max(0, camera.shake - 30 * dt);

    // Skid marks & dust particles
    if ((drifting && car.speed > 130) || (!onRoad && car.speed > 120)) {
      const rearOffset = -car.height * 0.36;
      const wheelSpread = car.width * 0.38;
      for (const side of [-1, 1]) {
        skidMarks.push({
          x: car.x + nfx * rearOffset + nrx * wheelSpread * side,
          y: car.y + nfy * rearOffset + nry * wheelSpread * side,
          alpha: onRoad ? 0.38 : 0.25,
          color: onRoad ? "#0f172a" : "#78350f",
        });
      }
      if (skidMarks.length > 500) skidMarks.splice(0, 2);

      particles.push({
        x: car.x + nfx * rearOffset + (Math.random() - 0.5) * 14,
        y: car.y + nfy * rearOffset + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 35,
        vy: (Math.random() - 0.5) * 35,
        life: 0.45,
        maxLife: 0.45,
        size: 5 + Math.random() * 6,
        color: onRoad ? "rgba(226, 232, 240," : "rgba(180, 130, 70,",
      });
    }

    // Nitro flame exhaust particles
    if (nitro.active) {
      const rearOffset = -car.height * 0.52;
      for (let i = 0; i < 2; i++) {
        particles.push({
          x: car.x + nfx * rearOffset + (Math.random() - 0.5) * 8,
          y: car.y + nfy * rearOffset + (Math.random() - 0.5) * 8,
          vx: -nfx * (140 + Math.random() * 80) + (Math.random() - 0.5) * 30,
          vy: -nfy * (140 + Math.random() * 80) + (Math.random() - 0.5) * 30,
          life: 0.22,
          maxLife: 0.22,
          size: 4 + Math.random() * 5,
          color: Math.random() > 0.4 ? "rgba(56, 189, 248," : "rgba(249, 115, 22,",
        });
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Score accumulation, clean driving & efficient heat-management bonuses
    if (car.speed > 20) {
      score += car.speed * dt * (onRoad ? 0.12 : 0.04);
      cleanDrivingTime += dt;
      if (cleanDrivingTime >= 10) {
        cleanDrivingTime = 0;
        score += 100;
      }
    }

    if (!nitro.overheated) {
      peakHeatWithoutOverheat = Math.max(peakHeatWithoutOverheat, nitro.heat);
      if (peakHeatWithoutOverheat >= 50 && nitro.heat <= 25) {
        score += 75;
        peakHeatWithoutOverheat = 0;
      }
    } else {
      peakHeatWithoutOverheat = 0;
    }

    // Countdown timer
    timeRemaining = Math.max(0, timeRemaining - dt);
    if (timeRemaining <= 0) {
      triggerEndState(
        "failed",
        "Time Expired!",
        "You ran out of time before reaching the finish line."
      );
      return;
    }

    // Finish-line detection, level completion & time-based bonus
    const progress = trackInfo.index / trackPoints.length;
    if (progress > 0.45 && progress < 0.65) {
      passedHalfway = true;
    }
    if (passedHalfway && progress < 0.08) {
      passedHalfway = false;
      const lapTime = now - lapStartTime;
      if (bestLapMs === null || lapTime < bestLapMs) {
        bestLapMs = lapTime;
        bestEl.textContent = formatTime(bestLapMs);
      }
      const timeBonus = Math.round(timeRemaining * 15);
      score += 500 + timeBonus;
      playLevelCompleteSound();
      for (let i = 0; i < 24; i++) {
        const ang = (Math.PI * 2 * i) / 24;
        const spd = 80 + Math.random() * 120;
        particles.push({
          x: car.x,
          y: car.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.7,
          maxLife: 0.7,
          size: 4 + Math.random() * 4,
          color: i % 2 === 0 ? "rgba(52, 211, 153," : "rgba(250, 204, 21,",
        });
      }
      if (level >= 5) {
        triggerEndState(
          "victory",
          "Championship Victory!",
          "You completed all 5 levels with skill and thermal control!"
        );
        return;
      }
      triggerEndState(
        "level_complete",
        `Level ${level} Complete!`,
        `Time Bonus: +${timeBonus} pts. Ready for Level ${level + 1}?`
      );
      return;
    }

    // Smooth camera follow with velocity look-ahead
    const targetCamX = car.x + car.vx * 0.22;
    const targetCamY = car.y + car.vy * 0.22;
    camera.x += (targetCamX - camera.x) * (1 - Math.exp(-7 * dt));
    camera.y += (targetCamY - camera.y) * (1 - Math.exp(-7 * dt));

    // Update HUD
    speedEl.textContent = String(Math.round(car.speed * 0.36));
    scoreEl.textContent = String(Math.floor(score));
    timeEl.textContent = formatTime(timeRemaining * 1000);
    timeEl.style.color = timeRemaining <= 10 ? "#ef4444" : "#f8fafc";
    const progressPct = Math.round(progress * 100);
    progressFillEl.style.width = `${progressPct}%`;
    progressPctEl.textContent = `${progressPct}%`;
    nitroFillEl.style.width = `${Math.round(nitro.charge)}%`;
    nitroPctEl.textContent = `${Math.round(nitro.charge)}%`;
    nitroFillEl.classList.toggle("active", nitro.active);
    const heatRounded = Math.round(nitro.heat);
    heatFillEl.style.width = `${heatRounded}%`;
    heatPctEl.textContent = nitro.overheated
      ? `COOLING ${heatRounded}%`
      : `${heatRounded}%`;
    heatPctEl.classList.toggle("overheated", nitro.overheated);
    heatFillEl.classList.toggle("hot", heatRounded >= 80 || nitro.overheated);

    // Coaching tip: teach alternating between boosting and cooling
    tipBannerEl.classList.remove("warn", "danger");
    if (nitro.overheated) {
      tipBannerEl.textContent = "OVERHEATED! Speed reduced — release SHIFT to cool down.";
      tipBannerEl.classList.add("danger");
    } else if (heatRounded >= 65) {
      tipBannerEl.textContent = "Engine getting hot! Ease off SHIFT to cool before overheating.";
      tipBannerEl.classList.add("warn");
    } else if (nitro.active) {
      tipBannerEl.textContent = "Nitro Boosting! Watch your HEAT meter and dodge road cones.";
    } else if (championshipMode) {
      tipBannerEl.textContent = "CHAMPIONSHIP STAGE: Narrow road, faster rivals & extreme heat!";
      tipBannerEl.classList.add("warn");
    } else {
      tipBannerEl.textContent = "Hold W / ↑ to accelerate. Alternate SHIFT (Boost) & cooling!";
    }
    if (onRoad) {
      surfaceEl.textContent = `ASPHALT • ${condition.name}`;
      surfaceEl.classList.remove("offroad");
    } else {
      surfaceEl.textContent = `OFF-ROAD • ${condition.name}`;
      surfaceEl.classList.add("offroad");
    }
  }

  // --- Rendering ---
  function drawBackgroundGrass() {
    const grad = ctx.createLinearGradient(0, 0, 0, viewHeight);
    grad.addColorStop(0, "#1d4d2b");
    grad.addColorStop(1, "#163d22");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    // Subtle mowed-grass grid pattern in world space
    ctx.save();
    const shakeX = camera.shake > 0 ? (Math.random() - 0.5) * camera.shake : 0;
    const shakeY = camera.shake > 0 ? (Math.random() - 0.5) * camera.shake : 0;
    ctx.translate(viewWidth / 2 - camera.x + shakeX, viewHeight / 2 - camera.y + shakeY);
    const step = 120;
    const startX = Math.floor((camera.x - viewWidth / 2) / step) * step;
    const endX = camera.x + viewWidth / 2 + step;
    const startY = Math.floor((camera.y - viewHeight / 2) / step) * step;
    const endY = camera.y + viewHeight / 2 + step;

    ctx.fillStyle = "rgba(255, 255, 255, 0.025)";
    for (let gx = startX; gx < endX; gx += step * 2) {
      ctx.fillRect(gx, startY, step, endY - startY);
    }
    ctx.restore();
  }

  function traceTrackPath() {
    ctx.beginPath();
    ctx.moveTo(trackPoints[0].x, trackPoints[0].y);
    for (let i = 1; i < trackPoints.length; i++) {
      ctx.lineTo(trackPoints[i].x, trackPoints[i].y);
    }
    ctx.closePath();
  }

  function drawTrack() {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Outer gravel/shoulder
    traceTrackPath();
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = ROAD_WIDTH + CURB_WIDTH * 2 + 18;
    ctx.stroke();

    // Red & white racing curbs
    traceTrackPath();
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = ROAD_WIDTH + CURB_WIDTH * 2;
    ctx.stroke();

    traceTrackPath();
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = ROAD_WIDTH + CURB_WIDTH * 2;
    ctx.setLineDash([28, 28]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Main asphalt road
    const activeRoadWidth = championshipMode ? 130 : ROAD_WIDTH;
    traceTrackPath();
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = activeRoadWidth;
    ctx.stroke();

    // Inner asphalt racing groove
    traceTrackPath();
    ctx.strokeStyle = "#263347";
    ctx.lineWidth = activeRoadWidth * 0.65;
    ctx.stroke();

    // Dashed center line
    traceTrackPath();
    ctx.strokeStyle = "rgba(248, 250, 252, 0.45)";
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 28]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Start/Finish checkered line
    const p0 = trackPoints[0];
    ctx.save();
    ctx.translate(p0.x, p0.y);
    ctx.rotate(Math.atan2(p0.ty, p0.tx));
    const rows = 2;
    const cols = 12;
    const cellW = 12;
    const cellH = ROAD_WIDTH / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? "#f8fafc" : "#0f172a";
        ctx.fillRect(
          (r - rows / 2) * cellW,
          -ROAD_WIDTH / 2 + c * cellH,
          cellW,
          cellH
        );
      }
    }
    ctx.restore();
  }

  function drawScenery() {
    // Grandstands
    for (const g of grandstands) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.angle);
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.fillRect(-g.w / 2 + 6, -g.h / 2 + 8, g.w, g.h);
      ctx.fillStyle = "#475569";
      ctx.fillRect(-g.w / 2, -g.h / 2, g.w, g.h);
      // Bleacher rows
      for (let r = 0; r < 4; r++) {
        ctx.fillStyle = r % 2 === 0 ? "#64748b" : "#94a3b8";
        ctx.fillRect(-g.w / 2 + 8, -g.h / 2 + 8 + r * 13, g.w - 16, 7);
      }
      ctx.restore();
    }

    // Trees
    for (const t of trees) {
      // Shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
      ctx.beginPath();
      ctx.arc(t.x + 6, t.y + 8, t.radius, 0, Math.PI * 2);
      ctx.fill();

      // Foliage
      ctx.fillStyle = `hsl(${t.hue}, 48%, ${t.light}%)`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
      ctx.fill();

      // Highlight
      ctx.fillStyle = `hsl(${t.hue}, 52%, ${t.light + 10}%)`;
      ctx.beginPath();
      ctx.arc(t.x - t.radius * 0.25, t.y - t.radius * 0.25, t.radius * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCar() {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle + Math.PI / 2);

    const w = car.width;
    const h = car.height;

    // Car shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 4, -h / 2 + 5, w, h, 7);
    ctx.fill();

    // Wheels (front wheels steer)
    const wheelW = 5;
    const wheelH = 11;
    const wheelPositions = [
      { x: -w / 2 - 2, y: -h * 0.28, front: true },
      { x: w / 2 - 3, y: -h * 0.28, front: true },
      { x: -w / 2 - 2, y: h * 0.25, front: false },
      { x: w / 2 - 3, y: h * 0.25, front: false },
    ];
    for (const wp of wheelPositions) {
      ctx.save();
      ctx.translate(wp.x + wheelW / 2, wp.y);
      if (wp.front) ctx.rotate(car.steerAngle);
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(-wheelW / 2, -wheelH / 2, wheelW, wheelH);
      ctx.restore();
    }

    // Main aerodynamic body
    const bodyGrad = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    bodyGrad.addColorStop(0, "#0284c7");
    bodyGrad.addColorStop(0.5, "#38bdf8");
    bodyGrad.addColorStop(1, "#0284c7");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 7);
    ctx.fill();

    // Racing stripe
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(-2.5, -h / 2 + 2, 5, h - 4);

    // Cockpit / windshield
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.roundRect(-w * 0.34, -h * 0.16, w * 0.68, h * 0.34, 4);
    ctx.fill();

    // Rear spoiler
    ctx.fillStyle = "#0369a1";
    ctx.fillRect(-w / 2 - 1, h / 2 - 6, w + 2, 5);

    // Headlights
    ctx.fillStyle = "#fef08a";
    ctx.fillRect(-w * 0.36, -h / 2 + 1, 5, 3);
    ctx.fillRect(w * 0.36 - 5, -h / 2 + 1, 5, 3);

    // Taillights
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(-w * 0.36, h / 2 - 3, 5, 2.5);
    ctx.fillRect(w * 0.36 - 5, h / 2 - 3, 5, 2.5);

    ctx.restore();
  }

  function drawMinimap() {
    const mapSize = 150;
    const pad = 18;
    const mx = viewWidth - mapSize - pad;
    const my = viewHeight - mapSize - pad;

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(mx, my, mapSize, mapSize, 12);
    ctx.fill();
    ctx.stroke();

    const scale = 0.048;
    const cx = mx + mapSize / 2;
    const cy = my + mapSize / 2;

    ctx.beginPath();
    for (let i = 0; i < trackPoints.length; i++) {
      const px = cx + trackPoints[i].x * scale;
      const py = cy + trackPoints[i].y * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 6;
    ctx.stroke();

    // Car dot
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(cx + car.x * scale, cy + car.y * scale, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function render() {
    drawBackgroundGrass();

    ctx.save();
    const shakeX = camera.shake > 0 ? (Math.random() - 0.5) * camera.shake : 0;
    const shakeY = camera.shake > 0 ? (Math.random() - 0.5) * camera.shake : 0;
    ctx.translate(viewWidth / 2 - camera.x + shakeX, viewHeight / 2 - camera.y + shakeY);

    drawTrack();

    // Cooling zones (blue mist pads)
    const activeCoolingZones = championshipMode
      ? coolingZones.slice(0, 1)
      : coolingZones;
    for (const cz of activeCoolingZones) {
      ctx.fillStyle = "rgba(56, 189, 248, 0.16)";
      ctx.beginPath();
      ctx.arc(cz.x, cz.y, cz.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(125, 211, 252, 0.55)";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Static road obstacles (traffic cones)
    for (const obs of roadObstacles) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.beginPath();
      ctx.arc(obs.x + 3, obs.y + 4, obs.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(obs.x, obs.y, obs.radius * 0.52, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ea580c";
      ctx.beginPath();
      ctx.arc(obs.x, obs.y, obs.radius * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Checkpoints
    checkpoints.forEach((cp, idx) => {
      ctx.save();
      ctx.translate(cp.x, cp.y);
      ctx.rotate(cp.angle);
      const isNext = idx === currentCheckpoint;
      ctx.strokeStyle = cp.reached
        ? "rgba(52, 211, 153, 0.35)"
        : isNext
        ? "#34d399"
        : "rgba(148, 163, 184, 0.35)";
      ctx.lineWidth = isNext ? 6 : 3;
      ctx.beginPath();
      ctx.moveTo(0, -ROAD_WIDTH * 0.48);
      ctx.lineTo(0, ROAD_WIDTH * 0.48);
      ctx.stroke();
      ctx.restore();
    });

    // Energy targets
    for (const et of energyTargets) {
      if (et.collected) continue;
      ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
      ctx.beginPath();
      ctx.arc(et.x, et.y, et.radius + 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc(et.x, et.y, et.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(et.x, et.y, et.radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    // Moving obstacles (hazard drones)
    for (const mo of movingObstacles) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
      ctx.beginPath();
      ctx.arc(mo.x + 4, mo.y + 5, mo.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.arc(mo.x, mo.y, mo.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(mo.x, mo.y, mo.radius * 0.65, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Moving barriers
    for (const mb of movingBarriers) {
      ctx.save();
      ctx.translate(mb.x, mb.y);
      ctx.rotate(mb.angle);
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(-7, -mb.width / 2, 14, mb.width);
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(-7, -mb.width / 4, 14, mb.width / 2);
      ctx.restore();
    }

    // Rotating road hazards
    for (const rh of rotatingHazards) {
      ctx.save();
      ctx.translate(rh.x, rh.y);
      ctx.rotate(rh.angle);
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-rh.radius, 0);
      ctx.lineTo(rh.radius, 0);
      ctx.moveTo(0, -rh.radius);
      ctx.lineTo(0, rh.radius);
      ctx.stroke();
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Rival vehicles
    for (const rv of rivals) {
      ctx.save();
      ctx.translate(rv.x, rv.y);
      ctx.rotate(rv.angle + Math.PI / 2);
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.beginPath();
      ctx.roundRect(-10, -19, 24, 44, 6);
      ctx.fill();
      ctx.fillStyle = rv.color;
      ctx.beginPath();
      ctx.roundRect(-12, -22, 24, 44, 6);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.roundRect(-8, -7, 16, 15, 3);
      ctx.fill();
      ctx.restore();
    }

    // Skid marks
    for (const s of skidMarks) {
      ctx.fillStyle = s.color;
      ctx.globalAlpha = s.alpha;
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // Particles
    for (const p of particles) {
      const alpha = (p.life / p.maxLife) * 0.5;
      ctx.fillStyle = `${p.color} ${alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    drawCar();
    drawScenery();

    ctx.restore();

    drawMinimap();
  }

  function loop(now) {
    update(now);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
