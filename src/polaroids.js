import * as THREE from 'three';

function drawDreamyArtwork(ctx, x, y, w, h, memory, index) {
  const [c1, c2, c3] = memory.palette || ['#ff9a9e', '#fecfef', '#fbc2eb'];
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, c1);
  grad.addColorStop(0.55, c2);
  grad.addColorStop(1, c3);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Soft glowing moon / nebula orb
  const orbX = x + w * (0.28 + (index % 3) * 0.22);
  const orbY = y + h * (0.34 + (index % 2) * 0.16);
  const radial = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, w * 0.34);
  radial.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  radial.addColorStop(0.35, 'rgba(255, 224, 240, 0.45)');
  radial.addColorStop(1, 'rgba(255, 224, 240, 0)');
  ctx.fillStyle = radial;
  ctx.beginPath();
  ctx.arc(orbX, orbY, w * 0.34, 0, Math.PI * 2);
  ctx.fill();

  // Scattered dreamy stars
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (let s = 0; s < 22; s++) {
    const sx = x + ((Math.sin((index + 1) * 17.3 + s * 31.7) * 0.5 + 0.5) * w);
    const sy = y + ((Math.cos((index + 2) * 11.9 + s * 23.1) * 0.5 + 0.5) * h);
    const sr = 1 + (s % 3) * 0.9;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rolling dreamy cloud silhouettes at bottom
  ctx.fillStyle = 'rgba(255, 244, 250, 0.32)';
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  for (let px = 0; px <= w; px += 14) {
    const py = y + h * 0.78 + Math.sin(px * 0.03 + index) * 14;
    ctx.lineTo(x + px, py);
  }
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
}

export function createMemoryArtworkUrl(memory, index) {
  if (memory.image) return memory.image;
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  drawDreamyArtwork(ctx, 0, 0, canvas.width, canvas.height, memory, index);
  return canvas.toDataURL('image/png');
}

function drawCoverImage(ctx, img, x, y, w, h) {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = sh * boxRatio;
    sx = (img.naturalWidth - sw) * 0.5;
  } else {
    sh = sw / boxRatio;
    sy = (img.naturalHeight - sh) * 0.3;
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function buildPolaroidTexture(memory, index) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');

  // Cream-pink slim glowing photo frame (no text)
  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, '#fffafc');
  bg.addColorStop(1, '#ffeaf4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(255, 140, 196, 0.48)';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);

  const pad = 16;
  const artW = canvas.width - pad * 2;
  const artH = canvas.height - pad * 2;
  drawDreamyArtwork(ctx, pad, pad, artW, artH, memory, index);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  if (memory.image) {
    const img = new Image();
    img.onload = () => {
      drawCoverImage(ctx, img, pad, pad, artW, artH);
      texture.needsUpdate = true;
    };
    img.src = memory.image;
  }

  return texture;
}

export function createPolaroidOrbitGroup(memories) {
  const group = new THREE.Group();
  const cards = [];
  const heroCards = [];
  const galaxyBatches = [];
  const geometry = new THREE.PlaneGeometry(2.05, 2.4);
  const heroRadius = 7.0;
  const dummy = new THREE.Object3D();

  memories.forEach((memory, index) => {
    const texture = buildPolaroidTexture(memory, index);

    // 1. Hero ring photo card (large, foreground orbit)
    const heroMat = new THREE.MeshBasicMaterial({
      map: texture,
      color: new THREE.Color('#e6d5e0'),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    const heroMesh = new THREE.Mesh(geometry, heroMat);
    const angle = (index / memories.length) * Math.PI * 2;
    heroMesh.position.set(
      Math.cos(angle) * heroRadius,
      Math.sin(angle * 2) * 0.65,
      Math.sin(angle) * heroRadius,
    );
    heroMesh.userData = {
      isHero: true,
      memory,
      index,
      baseAngle: angle,
      radius: heroRadius,
      bobPhase: index * 1.1,
    };
    group.add(heroMesh);
    heroCards.push(heroMesh);
    cards.push(heroMesh);

    // 2. Cosmic galaxy photo particles (repeated across the entire 3D universe)
    const perPhotoCount = 34;
    const cosmicMat = new THREE.MeshBasicMaterial({
      map: texture,
      color: new THREE.Color('#e0cee0'),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    const inst = new THREE.InstancedMesh(geometry, cosmicMat, perPhotoCount);
    inst.frustumCulled = false;
    inst.userData = { memory, index };

    const items = [];
    for (let j = 0; j < perPhotoCount; j++) {
      const inSpiralBand = j < 22;
      const arm = (j + index) % 5;
      const radius = inSpiralBand ? 5.6 + Math.pow(Math.random(), 1.1) * 28.0 : 14.0 + Math.random() * 40.0;
      const baseAngle = inSpiralBand
        ? (arm / 5) * Math.PI * 2 + radius * 0.24 + (Math.random() - 0.5) * 0.9
        : Math.random() * Math.PI * 2;
      const baseY = inSpiralBand
        ? (Math.random() - 0.5) * (3.5 + radius * 0.18)
        : (Math.random() - 0.5) * 42.0;

      items.push({
        baseAngle,
        radius,
        baseY,
        scale: inSpiralBand ? 0.24 + Math.random() * 0.36 : 0.22 + Math.random() * 0.42,
        speed: 0.035 + 0.14 / (1 + radius * 0.12),
        bobPhase: Math.random() * Math.PI * 2,
        tilt: (Math.random() - 0.5) * 0.36,
      });
    }

    group.add(inst);
    galaxyBatches.push({ mesh: inst, material: cosmicMat, items });
    cards.push(inst);
  });

  function update(elapsed, dt, camera) {
    if (!group.visible) {
      heroCards.forEach((c) => {
        c.material.opacity = 0;
      });
      galaxyBatches.forEach((b) => {
        b.material.opacity = 0;
      });
      return;
    }

    heroCards.forEach((card) => {
      const { baseAngle, radius, bobPhase, hovered } = card.userData;
      const a = baseAngle + elapsed * 0.12;
      card.position.x = Math.cos(a) * radius;
      card.position.z = Math.sin(a) * radius;
      card.position.y = Math.sin(elapsed * 1.1 + bobPhase) * 0.35 + Math.sin(a * 2) * 0.45;
      card.lookAt(camera.position);

      card.material.opacity = THREE.MathUtils.lerp(card.material.opacity, 0.96, dt * 4);
      const targetScale = hovered ? 1.12 : 1.0;
      card.scale.setScalar(THREE.MathUtils.lerp(card.scale.x, targetScale, dt * 8));
    });

    galaxyBatches.forEach((batch) => {
      batch.material.opacity = THREE.MathUtils.lerp(batch.material.opacity, 0.84, dt * 3.2);
      const { mesh, items } = batch;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const a = it.baseAngle + elapsed * it.speed;
        dummy.position.set(
          Math.cos(a) * it.radius,
          it.baseY + Math.sin(elapsed * 0.8 + it.bobPhase) * 0.48,
          Math.sin(a) * it.radius,
        );
        dummy.quaternion.copy(camera.quaternion);
        dummy.rotateZ(it.tilt + Math.sin(elapsed * 0.65 + it.bobPhase) * 0.05);
        dummy.scale.setScalar(it.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  group.visible = false;
  return { group, cards, update };
}

