const RAIN_PALETTE = [
  '#ff4da6',
  '#ff77bc',
  '#ffa6d6',
  '#df94ff',
  '#ff66b2',
];

const PARTICLE_PALETTE = [
  '#ff2a85',
  '#ff5ca8',
  '#ff85c0',
  '#d966ff',
  '#ffb3d9',
];

function sampleDigitTargets(digit, width, height) {
  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const ctx = off.getContext('2d');

  const fontSize = Math.round(Math.min(width * 0.42, height * 0.58));
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${fontSize}px "Quicksand", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(digit), width / 2, height * 0.5);

  const img = ctx.getImageData(0, 0, width, height).data;
  const targets = [];
  const step = Math.max(3, Math.round(Math.min(width, height) / 135));

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const alpha = img[(y * width + x) * 4 + 3];
      if (alpha > 110) {
        targets.push({ x, y });
      }
    }
  }
  return targets;
}

export function startIntroCountdown({
  canvas,
  overlay,
  rotateBanner,
  config,
  onLeaving,
  onComplete,
}) {
  const ctx = canvas.getContext('2d');
  const rainPhrases = config.introRainPhrases || [
    'KIỀU PHƯƠNG ♥ ',
    'HAPPY BIRTHDAY ✦ ',
  ];
  const totalSeconds = config.introCountdownSeconds || 5;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let fontSize = 15;
  let streams = [];

  const PARTICLE_TOTAL = 2000;
  const particles = Array.from({ length: PARTICLE_TOTAL }, (_, i) => ({
    x: 0,
    y: 0,
    tx: 0,
    ty: 0,
    vx: 0,
    vy: 0,
    size: 0.95 + (i % 4) * 0.32,
    color: PARTICLE_PALETTE[i % PARTICLE_PALETTE.length],
    isFlake: i % 5 === 0,
    phase: Math.random() * Math.PI * 2,
  }));

  let isPortrait = false;
  let countdownStartMs = null;
  let currentDigit = totalSeconds;
  let digitTargets = [];
  let dispersingOut = false;
  let finished = false;
  let rafId = null;

  function assignTargetsForDigit(digit, scatter = true) {
    digitTargets = sampleDigitTargets(digit, width, height);
    if (digitTargets.length === 0) return;

    const flakeSpread = Math.max(10, Math.round(Math.min(width, height) * 0.032));
    for (let i = 0; i < PARTICLE_TOTAL; i++) {
      const p = particles[i];
      const t = digitTargets[i % digitTargets.length];
      const jitter = p.isFlake ? flakeSpread : 2.5;
      p.tx = t.x + (Math.random() - 0.5) * jitter;
      p.ty = t.y + (Math.random() - 0.5) * jitter;

      if (scatter) {
        p.vx += (Math.random() - 0.5) * 16;
        p.vy += (Math.random() - 0.5) * 16;
      }
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Denser columns so sequential "KIỀU PHƯƠNG" / "HAPPY BIRTHDAY" streams fill the sky
    fontSize = Math.max(12, Math.min(16, Math.floor(width / 78)));
    const cols = Math.ceil(width / fontSize);
    const maxRows = Math.ceil(height / fontSize);
    streams = [];

    for (let c = 0; c < cols; c++) {
      const phrase = rainPhrases[c % rainPhrases.length];
      const color = RAIN_PALETTE[c % RAIN_PALETTE.length];
      // Two staggered waves per column for richer falling letter density
      for (let wave = 0; wave < 2; wave++) {
        const startRow = Math.random() * maxRows + (wave === 1 ? -maxRows * 0.55 : 0);
        streams.push({
          x: c * fontSize + fontSize * 0.5,
          row: startRow,
          lastIntRow: Math.floor(startRow) - 1,
          speed: 0.34 + Math.random() * 0.42,
          phrase,
          charOffset: Math.floor(Math.random() * phrase.length),
          color,
        });
      }
    }

    isPortrait = height > width;
    rotateBanner.classList.toggle('is-portrait', isPortrait);

    if (isPortrait) {
      if (!dispersingOut) {
        countdownStartMs = null;
        currentDigit = totalSeconds;
      }
    } else {
      if (countdownStartMs === null) {
        countdownStartMs = performance.now();
        currentDigit = totalSeconds;
      }
      assignTargetsForDigit(currentDigit, false);
      for (const p of particles) {
        if (p.x === 0 && p.y === 0) {
          p.x = p.tx + (Math.random() - 0.5) * 90;
          p.y = p.ty + (Math.random() - 0.5) * 90;
        }
      }
    }
  }

  resize();
  window.addEventListener('resize', resize);

  function render(now) {
    if (finished) return;
    rafId = requestAnimationFrame(render);

    // Gentle fade keeps long vertical letter tails readable
    ctx.fillStyle = 'rgba(7, 2, 14, 0.09)';
    ctx.fillRect(0, 0, width, height);

    ctx.font = `700 ${fontSize}px "Quicksand", "Consolas", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    const maxRows = Math.ceil(height / fontSize);
    for (const s of streams) {
      const intRow = Math.floor(s.row);
      if (intRow !== s.lastIntRow && intRow >= 0 && intRow <= maxRows) {
        s.lastIntRow = intRow;
        const idx = (intRow + s.charOffset) % s.phrase.length;
        const ch = s.phrase[idx];
        if (ch !== ' ') {
          ctx.fillStyle = Math.random() > 0.22 ? s.color : '#fff0f8';
          ctx.fillText(ch, s.x, intRow * fontSize);
        }
      }

      s.row += s.speed;
      if (s.row > maxRows + 2 && Math.random() > 0.92) {
        s.row = -Math.random() * 6;
        s.lastIntRow = Math.floor(s.row) - 1;
        s.charOffset = Math.floor(Math.random() * s.phrase.length);
      }
    }

    // Hold countdown until rotated horizontally (landscape)
    if (isPortrait || countdownStartMs === null) {
      return;
    }

    const elapsedSec = Math.max(0, (now - countdownStartMs) / 1000);
    const remaining = Math.ceil(totalSeconds - elapsedSec);

    if (remaining >= 1 && remaining !== currentDigit) {
      currentDigit = remaining;
      assignTargetsForDigit(currentDigit, true);
    }

    if (elapsedSec >= totalSeconds && !dispersingOut) {
      dispersingOut = true;
      for (const p of particles) {
        const ang = Math.atan2(p.y - height * 0.5, p.x - width / 2);
        const spd = 8 + Math.random() * 20;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd;
      }
      overlay.classList.add('is-leaving');
      onLeaving?.();
      setTimeout(() => {
        finished = true;
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
        overlay.classList.add('hidden');
        onComplete?.();
      }, 650);
    }

    // Clear soft dark aura behind center digit so falling trails don't clutter inside it
    ctx.save();
    ctx.globalAlpha = dispersingOut ? 0.68 : 0.88;
    for (const p of particles) {
      if (dispersingOut) {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.97;
        p.vy *= 0.97;
      } else {
        const spring = p.isFlake ? 0.08 : 0.16;
        p.vx = (p.vx + (p.tx - p.x) * spring) * 0.78;
        p.vy = (p.vy + (p.ty - p.y) * spring) * 0.78;
        p.x += p.vx + Math.sin(elapsedSec * 4 + p.phase) * (p.isFlake ? 1.35 : 0.28);
        p.y += p.vy + Math.cos(elapsedSec * 3.5 + p.phase) * (p.isFlake ? 1.35 : 0.28);
      }

      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  rafId = requestAnimationFrame(render);
}
