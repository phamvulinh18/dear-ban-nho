import * as THREE from 'three';

function createBalloonStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const stripes = ['#ff7eb6', '#fff0f7', '#ffb3d9', '#d8a6ff', '#ff8cc6', '#fff5fa'];
  const stripeW = canvas.width / 12;

  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = stripes[i % stripes.length];
    ctx.fillRect(i * stripeW, 0, stripeW + 1, canvas.height);
  }

  // Soft vertical shading & golden trim band near the waist
  const shade = ctx.createLinearGradient(0, 0, 0, canvas.height);
  shade.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
  shade.addColorStop(0.55, 'rgba(255, 190, 225, 0.08)');
  shade.addColorStop(1, 'rgba(130, 30, 90, 0.35)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(255, 230, 184, 0.85)';
  ctx.fillRect(0, canvas.height * 0.52, canvas.width, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function createHotAirBalloon() {
  const group = new THREE.Group();

  // Classic hot-air balloon lathe profile (bottom neck y = 0.55 -> top dome y = 3.35)
  const profile = [
    new THREE.Vector2(0.01, 3.35),
    new THREE.Vector2(0.75, 3.22),
    new THREE.Vector2(1.22, 2.82),
    new THREE.Vector2(1.36, 2.25),
    new THREE.Vector2(1.18, 1.62),
    new THREE.Vector2(0.74, 1.05),
    new THREE.Vector2(0.42, 0.62),
    new THREE.Vector2(0.36, 0.55),
  ];

  const envelopeGeo = new THREE.LatheGeometry(profile, 36);
  const envelopeMat = new THREE.MeshStandardMaterial({
    map: createBalloonStripeTexture(),
    emissive: new THREE.Color('#ff5ca8'),
    emissiveIntensity: 0.32,
    roughness: 0.45,
    metalness: 0.08,
    transparent: true,
    opacity: 0.94,
  });
  const envelope = new THREE.Mesh(envelopeGeo, envelopeMat);
  group.add(envelope);

  // Shimmering stardust particles tracing balloon ribs
  const ribPositions = [];
  const ribCount = 12;
  for (let r = 0; r < ribCount; r++) {
    const angle = (r / ribCount) * Math.PI * 2;
    for (let s = 0; s < profile.length - 1; s++) {
      const a = profile[s];
      const b = profile[s + 1];
      for (let k = 0; k < 5; k++) {
        const t = k / 5;
        const rad = THREE.MathUtils.lerp(a.x, b.x, t) * 1.025;
        const y = THREE.MathUtils.lerp(a.y, b.y, t);
        ribPositions.push(Math.cos(angle) * rad, y, Math.sin(angle) * rad);
      }
    }
  }
  const ribGeo = new THREE.BufferGeometry();
  ribGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribPositions, 3));
  const ribStars = new THREE.Points(
    ribGeo,
    new THREE.PointsMaterial({
      color: '#ffe6f2',
      size: 0.065,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  group.add(ribStars);

  // Warm burner glow under throat
  const burnerMat = new THREE.MeshBasicMaterial({ color: '#ffe6b8' });
  const burner = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), burnerMat);
  burner.position.y = 0.44;
  group.add(burner);

  const glowLight = new THREE.PointLight('#ff9ed2', 2.4, 9);
  glowLight.position.set(0, 0.5, 0);
  group.add(glowLight);

  // Four suspension cables down to basket
  const ropePts = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    ropePts.push(
      Math.cos(a) * 0.34, 0.55, Math.sin(a) * 0.34,
      Math.cos(a) * 0.22, 0.02, Math.sin(a) * 0.22,
    );
  }
  const ropeGeo = new THREE.BufferGeometry();
  ropeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ropePts, 3));
  group.add(
    new THREE.LineSegments(
      ropeGeo,
      new THREE.LineBasicMaterial({ color: '#ffe6b8', transparent: true, opacity: 0.75 }),
    ),
  );

  // Basket
  const basket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.2, 0.32, 16),
    new THREE.MeshStandardMaterial({
      color: '#f7c59f',
      emissive: new THREE.Color('#7a2b56'),
      emissiveIntensity: 0.25,
      roughness: 0.7,
    }),
  );
  basket.position.y = -0.14;
  group.add(basket);

  // Tiny glowing pink heart charm on basket front
  const charm = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 12, 12),
    new THREE.MeshBasicMaterial({ color: '#ff70b8' }),
  );
  charm.position.set(0, -0.14, 0.24);
  group.add(charm);

  // Soft ambient light so balloon stripes look luminous from any angle
  const fillLight = new THREE.HemisphereLight('#ffd6ec', '#4a154b', 1.15);
  group.add(fillLight);

  // Center pivot vertically near balloon core
  group.position.set(-16, -2.5, 5);
  group.scale.setScalar(0.95);
  group.visible = false;

  return { group, burner, envelope };
}

function createEnvelopeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');

  // Cream-pink stationery card
  const bg = ctx.createLinearGradient(0, 0, 256, 180);
  bg.addColorStop(0, '#fff7fb');
  bg.addColorStop(1, '#ffe3f1');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 180);

  // Soft rose border & flap lines
  ctx.strokeStyle = '#ff7eb6';
  ctx.lineWidth = 5;
  ctx.strokeRect(5, 5, 246, 170);

  ctx.beginPath();
  ctx.moveTo(8, 8);
  ctx.lineTo(128, 102);
  ctx.lineTo(248, 8);
  ctx.strokeStyle = 'rgba(255, 110, 175, 0.72)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Pink heart wax seal at center
  ctx.fillStyle = '#ff3f96';
  ctx.beginPath();
  const hx = 128;
  const hy = 98;
  ctx.moveTo(hx, hy + 16);
  ctx.bezierCurveTo(hx - 24, hy - 2, hx - 20, hy - 22, hx, hy - 8);
  ctx.bezierCurveTo(hx + 20, hy - 22, hx + 24, hy - 2, hx, hy + 16);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLetterShower(count = 18) {
  const group = new THREE.Group();
  const texture = createEnvelopeTexture();
  const geometry = new THREE.PlaneGeometry(0.68, 0.48);

  const items = Array.from({ length: count }, () => {
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      color: new THREE.Color('#f7dce9'),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    group.add(mesh);

    return {
      mesh,
      active: false,
      age: 0,
      life: 3.2,
      vx: 0,
      vy: 0,
      vz: 0,
      swayAmp: 0,
      swayFreq: 0,
      phase: 0,
    };
  });

  function spawn(origin) {
    const slot = items.find((item) => !item.active) || items[0];
    slot.active = true;
    slot.age = 0;
    slot.life = 2.6 + Math.random() * 1.4;
    slot.vx = (Math.random() - 0.5) * 1.8;
    slot.vy = -(1.15 + Math.random() * 1.0);
    slot.vz = (Math.random() - 0.5) * 1.4;
    slot.swayAmp = 0.65 + Math.random() * 0.85;
    slot.swayFreq = 2.0 + Math.random() * 1.8;
    slot.phase = Math.random() * Math.PI * 2;

    slot.mesh.position.set(
      origin.x + (Math.random() - 0.5) * 0.35,
      origin.y - 0.25,
      origin.z + (Math.random() - 0.5) * 0.35,
    );
    slot.mesh.rotation.set(
      (Math.random() - 0.5) * 0.6,
      (Math.random() - 0.5) * 0.8,
      (Math.random() - 0.5) * 0.5,
    );
    slot.mesh.material.opacity = 0;
    slot.mesh.visible = true;
  }

  function update(dt) {
    for (const item of items) {
      if (!item.active) continue;
      item.age += dt;
      const t = item.age / item.life;
      if (t >= 1) {
        item.active = false;
        item.mesh.visible = false;
        continue;
      }

      item.mesh.position.x += (item.vx + Math.sin(item.age * item.swayFreq + item.phase) * item.swayAmp) * dt;
      item.mesh.position.y += item.vy * dt;
      item.mesh.position.z += item.vz * dt;
      item.mesh.rotation.x += dt * 0.95;
      item.mesh.rotation.y += dt * 1.15;
      item.mesh.rotation.z = Math.sin(item.age * 2.4 + item.phase) * 0.38;

      const fadeIn = Math.min(1, item.age / 0.22);
      const fadeOut = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      item.mesh.material.opacity = fadeIn * fadeOut * 0.96;
    }
  }

  function clear() {
    for (const item of items) {
      item.active = false;
      item.mesh.visible = false;
      item.mesh.material.opacity = 0;
    }
  }

  return { group, spawn, update, clear };
}

