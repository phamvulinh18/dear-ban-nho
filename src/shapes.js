function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255].map((v) => v / 255);
}

function lerpColor(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function buildPalette(colors) {
  return {
    core: hexToRgb(colors.core),
    pinkLight: hexToRgb(colors.pinkLight),
    pinkVibrant: hexToRgb(colors.pinkVibrant),
    lavender: hexToRgb(colors.lavender),
    champagne: hexToRgb(colors.champagne),
  };
}

function setPoint(positions, colors, idx, x, y, z, rgb) {
  const i3 = idx * 3;
  positions[i3] = x;
  positions[i3 + 1] = y;
  positions[i3 + 2] = z;
  colors[i3] = rgb[0];
  colors[i3 + 1] = rgb[1];
  colors[i3 + 2] = rgb[2];
}

export function generateGalaxy(count, paletteColors, rng = Math.random) {
  const p = buildPalette(paletteColors);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const flameMask = new Float32Array(count);

  const branches = 5;
  const maxRadius = 16.5;
  const spin = 1.15;

  for (let i = 0; i < count; i++) {
    const isHaloDust = i > count * 0.8;

    if (isHaloDust) {
      const r = 4.0 + rng() * 30.0;
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      const x = r * Math.sin(phi) * Math.cos(theta);
      const y = r * Math.cos(phi) * 0.48;
      const z = r * Math.sin(phi) * Math.sin(theta);
      const c = rng() > 0.45 ? p.lavender : p.champagne;
      setPoint(positions, colors, i, x, y, z, c);
      continue;
    }

    const radius = Math.pow(rng(), 1.45) * maxRadius;
    const branchAngle = ((i % branches) / branches) * Math.PI * 2;
    const spinAngle = radius * spin;

    const spread = 0.3 + radius * 0.12;
    const rx = Math.pow(rng(), 2.5) * (rng() < 0.5 ? 1 : -1) * spread * 2.4;
    const ry = Math.pow(rng(), 3.0) * (rng() < 0.5 ? 1 : -1) * (0.45 + radius * 0.06);
    const rz = Math.pow(rng(), 2.5) * (rng() < 0.5 ? 1 : -1) * spread * 2.4;

    const angle = branchAngle + spinAngle;
    const x = Math.cos(angle) * radius + rx;
    const y = ry;
    const z = Math.sin(angle) * radius + rz;

    const t = Math.min(radius / maxRadius, 1);
    let rgb;
    if (rng() < 0.08) {
      rgb = p.champagne;
    } else if (t < 0.28) {
      rgb = lerpColor(p.core, p.pinkLight, t / 0.28);
    } else if (t < 0.7) {
      rgb = lerpColor(p.pinkLight, p.pinkVibrant, (t - 0.28) / 0.42);
    } else {
      rgb = lerpColor(p.pinkVibrant, p.lavender, (t - 0.7) / 0.3);
    }

    setPoint(positions, colors, i, x, y, z, rgb);
  }

  return { positions, colors, flameMask };
}

export function generateCake(count, paletteColors, rng = Math.random) {
  const p = buildPalette(paletteColors);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const flameMask = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const u = i / count;
    let x = 0;
    let y = 0;
    let z = 0;
    let rgb = p.pinkLight;

    if (u < 0.36) {
      // Bottom tier (y: -1.8 -> -0.35, r = 2.75)
      const angle = rng() * Math.PI * 2;
      const isTopCap = rng() < 0.22;
      const r = isTopCap ? Math.sqrt(rng()) * 2.75 : 2.7 + (rng() - 0.5) * 0.1;
      y = isTopCap ? -0.35 + (rng() - 0.5) * 0.04 : -1.8 + rng() * 1.45;
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      const wave = Math.sin(angle * 10) * 0.12;
      rgb = y > -0.58 + wave ? p.core : lerpColor(p.pinkVibrant, p.pinkLight, (y + 1.8) / 1.45);
    } else if (u < 0.62) {
      // Top tier (y: -0.35 -> 0.95, r = 1.75)
      const angle = rng() * Math.PI * 2;
      const isTopCap = rng() < 0.25;
      const r = isTopCap ? Math.sqrt(rng()) * 1.75 : 1.72 + (rng() - 0.5) * 0.08;
      y = isTopCap ? 0.95 + (rng() - 0.5) * 0.04 : -0.35 + rng() * 1.3;
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      const isCreamBead = !isTopCap && y < -0.22;
      rgb = isCreamBead ? p.champagne : lerpColor(p.pinkVibrant, p.core, rng() * 0.55);
    } else if (u < 0.68) {
      // Decorative pearl ring & base plate
      const angle = rng() * Math.PI * 2;
      const r = rng() < 0.55 ? 3.35 + (rng() - 0.5) * 0.14 : 2.78;
      y = r > 3.0 ? -1.88 + (rng() - 0.5) * 0.04 : -1.78;
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      rgb = p.champagne;
    } else if (u < 0.745) {
      // Candle body (y: 0.95 -> 2.08, r = 0.16)
      const angle = rng() * Math.PI * 2;
      const r = 0.15 + (rng() - 0.5) * 0.025;
      y = 0.95 + rng() * 1.13;
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      const stripe = Math.sin(y * 16 + angle * 2) > 0;
      rgb = stripe ? p.core : p.pinkVibrant;
    } else if (u < 0.755) {
      // Candle wick (y: 2.08 -> 2.23)
      const angle = rng() * Math.PI * 2;
      const r = rng() * 0.028;
      y = 2.08 + rng() * 0.15;
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      rgb = [0.28, 0.12, 0.08];
    } else if (u < 0.805) {
      // Realistic multi-zone flame particles (blue cup -> warm gold core -> amber-coral tip)
      const t = rng();
      const profile = Math.sin(Math.pow(t, 0.72) * Math.PI) * (1 - t * 0.55);
      const angle = rng() * Math.PI * 2;
      const radNorm = Math.sqrt(rng());
      const r = radNorm * profile * 0.24;
      y = 2.22 + t * 0.96;
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;

      const blueBase = [0.24, 0.48, 1.0];
      const warmGold = [1.0, 0.86, 0.45];
      const amberOrange = [1.0, 0.46, 0.12];
      const coralTip = [1.0, 0.25, 0.42];

      if (t < 0.16) {
        rgb = lerpColor(blueBase, warmGold, t / 0.16);
      } else if (t < 0.52 && radNorm < 0.5) {
        rgb = lerpColor(warmGold, amberOrange, radNorm * 0.8);
      } else {
        rgb = lerpColor(amberOrange, coralTip, Math.max(0, (t - 0.35) / 0.65));
      }
      flameMask[i] = 1.0;
    } else if (u < 0.82) {
      // Delicate rising warm embers above flame tip
      const t = rng();
      const angle = rng() * Math.PI * 2;
      const r = rng() * (0.08 + t * 0.22);
      y = 3.1 + t * 0.95;
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      rgb = lerpColor([1.0, 0.62, 0.22], p.pinkVibrant, t);
      flameMask[i] = 1.0;
    } else {
      // Wide cosmic stardust halo surrounding the cake
      const angle = rng() * Math.PI * 2;
      const r = 7.2 + rng() * 21.0;
      y = (rng() - 0.5) * 16.0;
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      rgb = rng() < 0.3 ? p.champagne : p.lavender;
    }

    setPoint(positions, colors, i, x, y, z, rgb);
  }

  return { positions, colors, flameMask };
}

export function generateMemoryOrbit(count, paletteColors, rng = Math.random) {
  const p = buildPalette(paletteColors);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const flameMask = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const u = i / count;
    if (u < 0.18) {
      // Soft glowing central nebula heart-orb
      const r = Math.pow(rng(), 1.8) * 2.4;
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      const x = r * Math.sin(phi) * Math.cos(theta);
      const y = r * Math.cos(phi);
      const z = r * Math.sin(phi) * Math.sin(theta);
      setPoint(positions, colors, i, x, y, z, lerpColor(p.core, p.pinkLight, r / 2.4));
    } else {
      // Vast tilted cosmic memory rings
      const ringChoice = i % 2 === 0 ? 1 : -1;
      const angle = rng() * Math.PI * 2;
      const r = 7.4 + rng() * 14.5;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const y = Math.sin(angle * 2) * 0.9 * ringChoice + (rng() - 0.5) * 1.4;
      const rgb = rng() < 0.14 ? p.champagne : lerpColor(p.pinkVibrant, p.lavender, rng());
      setPoint(positions, colors, i, x, y, z, rgb);
    }
  }

  return { positions, colors, flameMask };
}

export function generateHeartNebula(count, paletteColors, rng = Math.random) {
  const p = buildPalette(paletteColors);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const flameMask = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    if (i > count * 0.72) {
      // Expansive outer stardust cosmos around the heart
      const angle = rng() * Math.PI * 2;
      const r = 6.8 + rng() * 20.0;
      const x = Math.cos(angle) * r;
      const y = (rng() - 0.5) * 15.0;
      const z = Math.sin(angle) * r;
      setPoint(positions, colors, i, x, y, z, rng() < 0.35 ? p.champagne : p.lavender);
      continue;
    }

    const t = rng() * Math.PI * 2;
    const fill = Math.pow(rng(), 0.28);
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy =
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t);

    const scale = 0.21 * fill;
    const depth = (1 - fill * 0.6) * (rng() - 0.5) * 1.8;

    const x = hx * scale + (rng() - 0.5) * 0.16;
    const y = hy * scale + 0.35 + (rng() - 0.5) * 0.16;
    const z = depth;

    const rgb =
      fill < 0.45
        ? lerpColor(p.core, p.pinkLight, fill / 0.45)
        : lerpColor(p.pinkLight, p.pinkVibrant, (fill - 0.45) / 0.55);

    setPoint(positions, colors, i, x, y, z, rgb);
  }

  return { positions, colors, flameMask };
}

function splitPhraseLines(text) {
  if (text.includes('\n')) return text.split('\n');
  const words = text.trim().split(/\s+/);
  if (words.length === 2 && text.length >= 9) return words;
  return [text];
}

export function generateTextNebula(text, count, paletteColors, rng = Math.random) {
  const p = buildPalette(paletteColors);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const flameMask = new Float32Array(count);

  const w = 960;
  const h = 420;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');

  const lines = splitPhraseLines(text);
  let fontSize = lines.length > 1 ? 128 : 168;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  while (fontSize > 48) {
    ctx.font = `700 ${fontSize}px "Quicksand", system-ui, sans-serif`;
    const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (maxLineW <= w * 0.86) break;
    fontSize -= 6;
  }

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff';
  const lineH = fontSize * 1.18;
  const startY = h / 2 - ((lines.length - 1) * lineH) / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, w / 2, startY + idx * lineH);
  });

  const data = ctx.getImageData(0, 0, w, h).data;
  const pts = [];
  const step = 3;
  let minX = w;
  let maxX = 0;
  let minY = h;
  let maxY = 0;

  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      if (data[(y * w + x) * 4 + 3] > 96) {
        pts.push([x, y]);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Shuffle sample points so morph streams look organic instead of row scans
  for (let i = pts.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pts[i], pts[j]] = [pts[j], pts[i]];
  }

  const spanX = Math.max(maxX - minX, 1);
  const spanY = Math.max(maxY - minY, 1);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const worldScale = Math.min(7.2 / spanX, 3.6 / spanY);
  const coreLimit = Math.floor(count * 0.72);

  for (let i = 0; i < count; i++) {
    if (i > coreLimit || pts.length === 0) {
      const angle = rng() * Math.PI * 2;
      const r = 6.8 + rng() * 20.0;
      const x = Math.cos(angle) * r;
      const y = (rng() - 0.5) * 15.0;
      const z = Math.sin(angle) * r;
      setPoint(positions, colors, i, x, y, z, rng() < 0.35 ? p.champagne : p.lavender);
      continue;
    }

    const [px, py] = pts[i % pts.length];
    const x = (px - cx) * worldScale + (rng() - 0.5) * 0.045;
    const y = (cy - py) * worldScale + 0.35 + (rng() - 0.5) * 0.045;
    const z = (rng() - 0.5) * 0.38;

    const normY = Math.min(Math.max((py - minY) / spanY, 0), 1);
    const rgb =
      rng() < 0.08
        ? p.champagne
        : normY < 0.5
          ? lerpColor(p.core, p.pinkLight, normY * 2)
          : lerpColor(p.pinkLight, p.pinkVibrant, (normY - 0.5) * 2);

    setPoint(positions, colors, i, x, y, z, rgb);
  }

  return { positions, colors, flameMask };
}

