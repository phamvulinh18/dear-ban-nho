import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import './style.css';
import { BIRTHDAY_CONFIG } from './config.js';
import {
  generateGalaxy,
  generateCake,
  generateMemoryOrbit,
  generateHeartNebula,
  generateTextNebula,
} from './shapes.js';
import { DreamyAudio } from './audio.js';
import bgmUrl from './music.mp3';
import { createPolaroidOrbitGroup, createMemoryArtworkUrl } from './polaroids.js';
import { startIntroCountdown } from './introMatrix.js';
import { createHotAirBalloon, createLetterShower } from './balloon.js';

const PARTICLE_COUNT = window.innerWidth < 768 ? 11000 : 24000;

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uMorph;
  uniform float uPixelRatio;
  uniform float uFlameAlive;
  uniform float uBurst;
  uniform float uGalaxyOrbit;
  uniform vec2 uMouse;
  uniform float uMouseActive;

  attribute vec3 aTarget;
  attribute vec3 aColor;
  attribute vec3 aTargetColor;
  attribute float aFlame;
  attribute float aTargetFlame;
  attribute float aPhase;
  attribute float aScale;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;

  void main() {
    float morph = smoothstep(0.0, 1.0, uMorph);
    vec3 pos = mix(position, aTarget, morph);

    // Gentle swirl ribbon while transitioning between acts
    float swirl = sin(morph * 3.14159265) * 0.85;
    float cs = cos(swirl);
    float sn = sin(swirl);
    pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;

    // Differential galactic orbital rotation when viewing the spiral galaxy (Act 1)
    if (uGalaxyOrbit > 0.001) {
      float r = length(pos.xz);
      float orbitAng = (uTime * 0.16 / (1.0 + r * 0.14)) * uGalaxyOrbit;
      float oc = cos(orbitAng);
      float os = sin(orbitAng);
      pos.xz = mat2(oc, -os, os, oc) * pos.xz;
    }

    float flameWeight = mix(aFlame, aTargetFlame, morph);

    // Subtle organic breathing & vertical stardust wave motion
    pos.y += sin(uTime * 1.15 + aPhase) * 0.055 + sin(pos.x * 0.35 + uTime * 0.9) * 0.06 * uGalaxyOrbit;
    pos.x += cos(uTime * 0.85 + aPhase * 1.3) * 0.03;

    // Candle flame wind sway (base anchored to wick, tip sways organically)
    if (flameWeight > 0.35) {
      float tipFactor = clamp((pos.y - 2.22) / 1.05, 0.0, 1.0);
      float swayX = (sin(uTime * 4.6) * 0.075 + sin(uTime * 11.4 + aPhase * 0.5) * 0.032) * tipFactor;
      float swayZ = (cos(uTime * 3.9) * 0.055 + cos(uTime * 9.8 + aPhase * 0.4) * 0.025) * tipFactor;
      float blowBend = (1.0 - uFlameAlive) * tipFactor * 0.65;
      pos.x += swayX * uFlameAlive + blowBend;
      pos.z += swayZ * uFlameAlive;
      pos.y += sin(uTime * 7.2 + aPhase) * 0.045 * tipFactor * uFlameAlive;
      pos.y += (1.0 - uFlameAlive) * (0.75 + fract(aPhase) * 1.4);
    }

    // Fireworks / wish burst impulse
    if (uBurst > 0.001) {
      vec3 dir = normalize(pos + vec3(0.001, 0.25, 0.001));
      pos += dir * uBurst * (1.2 + fract(aPhase * 7.1) * 2.2);
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    vec4 clipPos = projectionMatrix * mvPosition;

    // Soft cursor stardust ripple
    if (uMouseActive > 0.5 && clipPos.w > 0.1) {
      vec2 ndc = clipPos.xy / clipPos.w;
      vec2 diff = ndc - uMouse;
      float dist = length(diff);
      if (dist < 0.28) {
        float push = (1.0 - dist / 0.28) * 0.32;
        mvPosition.xy += normalize(diff + vec2(0.0001)) * push;
      }
    }

    gl_Position = projectionMatrix * mvPosition;

    float glint = pow(0.5 + 0.5 * sin(uTime * 3.1 + aPhase * 11.0), 8.0);
    vSparkle = glint * (1.0 - flameWeight) * step(0.68, fract(aPhase * 3.7));

    float baseSize = aScale * mix(1.0, 0.66, flameWeight) * (1.0 + uBurst * 0.45 + vSparkle * 0.55);
    gl_PointSize = max(2.2 * uPixelRatio, baseSize * uPixelRatio * (27.0 / max(-mvPosition.z, 1.5)));

    vColor = mix(aColor, aTargetColor, morph);
    if (flameWeight > 0.35) {
      vAlpha = mix(0.06, 0.52, uFlameAlive);
    } else {
      vAlpha = 0.64 + 0.28 * sin(uTime * 2.2 + aPhase * 5.0) + vSparkle * 0.24;
    }
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float glow = exp(-d * d * 14.0) * 0.62;
    float core = smoothstep(0.2, 0.0, d) * 0.44;
    float crossRay =
      (exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 5.5) + exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 5.5)) *
      0.38 *
      vSparkle;
    float alpha = (glow + core + crossRay) * vAlpha;

    gl_FragColor = vec4(vColor + vec3(core * 0.18 + crossRay * 0.25), alpha);
  }
`;

function renderHighlightedWord(el, text, word) {
  el.textContent = '';
  const parts = text.split(word);
  parts.forEach((part, idx) => {
    el.appendChild(document.createTextNode(part));
    if (idx < parts.length - 1) {
      const strong = document.createElement('strong');
      strong.className = 'highlight-name';
      strong.textContent = word;
      el.appendChild(strong);
    }
  });
}

// Hydrate text from config
document.getElementById('hud-date').textContent = BIRTHDAY_CONFIG.dateLabel;
document.getElementById('intro-eyebrow').textContent = `Chúc mừng sinh nhật · Tuổi ${BIRTHDAY_CONFIG.age}`;
const introTitleEl = document.getElementById('intro-title');
introTitleEl.textContent = BIRTHDAY_CONFIG.introTitle || '';
introTitleEl.classList.toggle('hidden', !BIRTHDAY_CONFIG.introTitle);
renderHighlightedWord(
  document.getElementById('intro-subtitle'),
  BIRTHDAY_CONFIG.introSubtitle,
  'Chip',
);
if (BIRTHDAY_CONFIG.introButtonText) {
  document.getElementById('intro-btn-label').textContent = BIRTHDAY_CONFIG.introButtonText;
}
document.getElementById('letter-greeting').textContent = BIRTHDAY_CONFIG.letterGreeting;
document.getElementById('letter-signature').textContent = BIRTHDAY_CONFIG.letterSignature;

// Renderer, Scene, Camera
const canvas = document.getElementById('scene-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#070210');
scene.fog = new THREE.FogExp2('#070210', 0.0045);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 500);
camera.position.set(0, 11.5, 21.5);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;
controls.minDistance = 2.4;
controls.maxDistance = 85;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.34;
controls.addEventListener('start', () => {
  cameraLerpAlpha = 0;
});

// Postprocessing Bloom
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.42,
  0.55,
  0.32,
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Precompute 4-act particle formations
const shapes = {
  1: generateGalaxy(PARTICLE_COUNT, BIRTHDAY_CONFIG.colors),
  2: generateCake(PARTICLE_COUNT, BIRTHDAY_CONFIG.colors),
  3: generateMemoryOrbit(PARTICLE_COUNT, BIRTHDAY_CONFIG.colors),
  4: generateHeartNebula(PARTICLE_COUNT, BIRTHDAY_CONFIG.colors),
};

const particleGeo = new THREE.BufferGeometry();
particleGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(shapes[1].positions), 3));
particleGeo.setAttribute('aTarget', new THREE.BufferAttribute(new Float32Array(shapes[1].positions), 3));
particleGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(shapes[1].colors), 3));
particleGeo.setAttribute('aTargetColor', new THREE.BufferAttribute(new Float32Array(shapes[1].colors), 3));
particleGeo.setAttribute('aFlame', new THREE.BufferAttribute(new Float32Array(shapes[1].flameMask), 1));
particleGeo.setAttribute('aTargetFlame', new THREE.BufferAttribute(new Float32Array(shapes[1].flameMask), 1));

const phases = new Float32Array(PARTICLE_COUNT);
const scales = new Float32Array(PARTICLE_COUNT);
for (let i = 0; i < PARTICLE_COUNT; i++) {
  phases[i] = Math.random() * Math.PI * 2;
  scales[i] = 0.7 + Math.pow(Math.random(), 2.0) * 1.9;
}
particleGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
particleGeo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));

const particleMat = new THREE.ShaderMaterial({
  vertexShader: VERTEX_SHADER,
  fragmentShader: FRAGMENT_SHADER,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: { value: 0 },
    uMorph: { value: 1 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    uFlameAlive: { value: 1 },
    uBurst: { value: 0 },
    uGalaxyOrbit: { value: 1 },
    uMouse: { value: new THREE.Vector2(0, 0) },
    uMouseActive: { value: 0 },
  },
});

const particleSystem = new THREE.Points(particleGeo, particleMat);
scene.add(particleSystem);

// Multi-layered deep universe starfields with GPU twinkle for vast cosmic depth
function createDeepStarLayer(count, minRadius, maxRadius, size, opacity) {
  const pos = new Float32Array(count * 3);
  const cols = new Float32Array(count * 3);
  const starPhases = new Float32Array(count);
  const starPalette = [
    new THREE.Color('#ffd6ea'),
    new THREE.Color('#e2c6ff'),
    new THREE.Color('#fff5fa'),
    new THREE.Color('#ffe6b8'),
  ];

  for (let i = 0; i < count; i++) {
    const r = minRadius + Math.random() * (maxRadius - minRadius);
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi);
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const c = starPalette[i % starPalette.length];
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
    starPhases[i] = Math.random() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: size * Math.min(window.devicePixelRatio, 2) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSize;
      attribute vec3 color;
      attribute float aPhase;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = color;
        float speed = 1.4 + fract(aPhase * 1.7) * 2.4;
        vTwinkle = 0.54 + 0.46 * sin(uTime * speed + aPhase * 3.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.6, uSize * (0.82 + 0.35 * vTwinkle) * (220.0 / max(-mv.z, 10.0)));
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float alpha = exp(-d * d * 17.0) * uOpacity * vTwinkle;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
  });
  return new THREE.Points(geo, mat);
}

// Soft volumetric pink/violet/gold nebula dust clouds across outer cosmos
function createNebulaCloudLayer(count = 56) {
  const pos = new Float32Array(count * 3);
  const cols = new Float32Array(count * 3);
  const cloudPhases = new Float32Array(count);
  const nebulaPalette = [
    new THREE.Color('#a62a68'),
    new THREE.Color('#6c28c8'),
    new THREE.Color('#c85a8f'),
    new THREE.Color('#bf6b52'),
  ];

  for (let i = 0; i < count; i++) {
    const r = 18 + Math.random() * 44;
    const theta = Math.random() * Math.PI * 2;
    const y = (Math.random() - 0.5) * 26;
    pos[i * 3] = Math.cos(theta) * r;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = Math.sin(theta) * r;

    const c = nebulaPalette[i % nebulaPalette.length];
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
    cloudPhases[i] = Math.random() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(cloudPhases, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPixelRatio;
      attribute vec3 color;
      attribute float aPhase;
      varying vec3 vColor;
      varying float vPulse;
      void main() {
        vColor = color;
        vPulse = 0.78 + 0.22 * sin(uTime * 0.65 + aPhase);
        vec3 p = position;
        p.y += sin(uTime * 0.35 + aPhase) * 0.9;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((4600.0 / max(-mv.z, 14.0)) * uPixelRatio, 90.0, 320.0 * uPixelRatio);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vPulse;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float soft = exp(-d * d * 5.2) * smoothstep(0.5, 0.08, d);
        gl_FragColor = vec4(vColor, soft * 0.036 * vPulse);
      }
    `,
  });
  return new THREE.Points(geo, mat);
}

const farStarLayer = createDeepStarLayer(3000, 45, 220, 1.85, 0.76);
const midStarLayer = createDeepStarLayer(1050, 22, 95, 2.5, 0.88);
const nebulaCloudLayer = createNebulaCloudLayer(56);
scene.add(farStarLayer, midStarLayer, nebulaCloudLayer);

// Shooting stars pool with glowing heads + fading gradient tails across wide sky
const shootingStars = [];
const _meteorTarget = new THREE.Vector3();
for (let i = 0; i < 7; i++) {
  const accent = new THREE.Color(i % 2 === 0 ? '#ffe6b8' : '#ff8ec8');
  const head = new THREE.Color('#ffffff');
  const tail = new THREE.Color('#000000');
  const mid = accent.clone().multiplyScalar(0.55);

  const geo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -1.6),
    new THREE.Vector3(0, 0, -4.4),
  ]);
  geo.setAttribute(
    'color',
    new THREE.BufferAttribute(
      new Float32Array([
        head.r, head.g, head.b,
        mid.r, mid.g, mid.b,
        tail.r, tail.g, tail.b,
      ]),
      3,
    ),
  );
  const mat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const line = new THREE.Line(geo, mat);
  scene.add(line);
  shootingStars.push({
    line,
    mat,
    active: false,
    timer: 0.6 + i * 1.15,
    vel: new THREE.Vector3(),
  });
}

// Act 2 realistic inner candle flame teardrop (blue base -> golden core -> amber tip)
const flameProfile = [
  new THREE.Vector2(0.0, 0.0),
  new THREE.Vector2(0.11, 0.14),
  new THREE.Vector2(0.16, 0.36),
  new THREE.Vector2(0.11, 0.65),
  new THREE.Vector2(0.04, 0.88),
  new THREE.Vector2(0.0, 1.05),
];
const flameGeo = new THREE.LatheGeometry(flameProfile, 28);
const flameMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: {
    uTime: { value: 0 },
    uAlive: { value: 1 },
  },
  vertexShader: /* glsl */ `
    uniform float uTime;
    uniform float uAlive;
    varying float vH;
    varying vec3 vNormalDir;
    varying vec3 vViewDir;

    void main() {
      vH = clamp(position.y / 1.05, 0.0, 1.0);
      vec3 pos = position;
      float bend = vH * vH;
      pos.x += (sin(uTime * 4.6) * 0.065 + sin(uTime * 11.4) * 0.025) * bend + (1.0 - uAlive) * bend * 0.55;
      pos.z += (cos(uTime * 3.9) * 0.045) * bend;
      pos.y *= (0.94 + 0.08 * sin(uTime * 7.2)) * max(uAlive, 0.05);
      pos.xz *= mix(0.25, 1.0, uAlive);

      vec4 mv = modelViewMatrix * vec4(pos, 1.0);
      vNormalDir = normalize(normalMatrix * normal);
      vViewDir = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uAlive;
    varying float vH;
    varying vec3 vNormalDir;
    varying vec3 vViewDir;

    void main() {
      float fresnel = pow(max(dot(normalize(vNormalDir), normalize(vViewDir)), 0.0), 1.15);
      float flicker = 0.92 + 0.08 * sin(uTime * 14.0 + vH * 6.0);

      vec3 blueCup = vec3(0.22, 0.48, 1.0);
      vec3 innerGold = vec3(1.0, 0.92, 0.58);
      vec3 midAmber = vec3(1.0, 0.52, 0.14);
      vec3 outerCoral = vec3(1.0, 0.28, 0.24);

      vec3 col = mix(blueCup, innerGold, smoothstep(0.04, 0.24, vH));
      col = mix(col, midAmber, smoothstep(0.28, 0.68, vH));
      col = mix(col, outerCoral, smoothstep(0.68, 0.98, vH));
      col = mix(col, vec3(1.0, 0.97, 0.85), fresnel * 0.45 * (1.0 - smoothstep(0.55, 0.95, vH)));

      float alpha = fresnel * smoothstep(0.0, 0.08, vH) * (1.0 - smoothstep(0.82, 1.0, vH) * 0.35);
      gl_FragColor = vec4(col * flicker, alpha * uAlive * 0.92);
    }
  `,
});
const candleFlameMesh = new THREE.Mesh(flameGeo, flameMat);
candleFlameMesh.position.set(0, 2.2, 0);
candleFlameMesh.visible = false;
scene.add(candleFlameMesh);

// Act 3 Polaroids + cosmic photo galaxy
const {
  group: polaroidGroup,
  cards: polaroidCards,
  update: updatePolaroids,
} = createPolaroidOrbitGroup(BIRTHDAY_CONFIG.memories);
scene.add(polaroidGroup);

// Act 1 Hot-air balloon entry & falling love letters
const balloon = createHotAirBalloon();
const letterShower = createLetterShower(18);
scene.add(balloon.group, letterShower.group);
let balloonFlight = null;
let heroRevealTimer = null;

const balloonProgressDock = document.getElementById('balloon-progress-dock');
const balloonProgressFill = document.getElementById('balloon-progress-fill');
const balloonProgressPct = document.getElementById('balloon-progress-pct');
const balloonProgressLabel = document.getElementById('balloon-progress-label');

// Audio manager
const audio = new DreamyAudio(bgmUrl);
const audioToggleBtn = document.getElementById('audio-toggle');
const audioLabel = document.getElementById('audio-label');

function updateAudioButton(playing) {
  audioToggleBtn.classList.toggle('is-playing', playing);
  audioLabel.textContent = playing ? 'Nhạc: Bật' : 'Nhạc: Tắt';
}

audioToggleBtn.addEventListener('click', () => {
  const playing = audio.toggleMusic();
  updateAudioButton(playing);
});

// State machine for 4 Acts
let currentAct = 1;
let morphProgress = 1;
let cameraLerpAlpha = 0;
let desiredCamPos = new THREE.Vector3(0, 11.5, 21.5);
let desiredTarget = new THREE.Vector3(0, 0, 0);

let candleLit = true;
let targetFlameAlive = 1;
let burstAmount = 0;
let letterTypedOnce = false;

function getActCameraConfig(act) {
  const isMobile = window.innerWidth <= 760;
  if (act === 1) return { pos: new THREE.Vector3(0, isMobile ? 13.0 : 11.5, isMobile ? 25.0 : 21.5), target: new THREE.Vector3(0, 0, 0), bloom: 0.42 };
  if (act === 2) return { pos: new THREE.Vector3(0, 2.2, isMobile ? 12.8 : 10.6), target: new THREE.Vector3(0, 0.35, 0), bloom: 0.46 };
  if (act === 3) return { pos: new THREE.Vector3(0, 2.6, isMobile ? 17.5 : 15.2), target: new THREE.Vector3(0, 0, 0), bloom: 0.24 };
  return {
    pos: new THREE.Vector3(isMobile ? 0 : 2.6, isMobile ? -1.6 : 0.45, isMobile ? 16.0 : 12.6),
    target: new THREE.Vector3(isMobile ? 0 : 2.7, isMobile ? -2.7 : 0, 0),
    bloom: 0.44,
  };
}

function commitCurrentShapeToSource() {
  const posAttr = particleGeo.getAttribute('position');
  const tgtAttr = particleGeo.getAttribute('aTarget');
  const colAttr = particleGeo.getAttribute('aColor');
  const tgtColAttr = particleGeo.getAttribute('aTargetColor');
  const flmAttr = particleGeo.getAttribute('aFlame');
  const tgtFlmAttr = particleGeo.getAttribute('aTargetFlame');

  const m = THREE.MathUtils.smoothstep(morphProgress, 0, 1);
  for (let i = 0; i < PARTICLE_COUNT * 3; i++) {
    posAttr.array[i] = posAttr.array[i] + (tgtAttr.array[i] - posAttr.array[i]) * m;
    colAttr.array[i] = colAttr.array[i] + (tgtColAttr.array[i] - colAttr.array[i]) * m;
  }
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    flmAttr.array[i] = flmAttr.array[i] + (tgtFlmAttr.array[i] - flmAttr.array[i]) * m;
  }
  posAttr.needsUpdate = true;
  colAttr.needsUpdate = true;
  flmAttr.needsUpdate = true;
}

function morphToShape(next) {
  commitCurrentShapeToSource();
  const tgtAttr = particleGeo.getAttribute('aTarget');
  const tgtColAttr = particleGeo.getAttribute('aTargetColor');
  const tgtFlmAttr = particleGeo.getAttribute('aTargetFlame');

  tgtAttr.array.set(next.positions);
  tgtColAttr.array.set(next.colors);
  tgtFlmAttr.array.set(next.flameMask);

  tgtAttr.needsUpdate = true;
  tgtColAttr.needsUpdate = true;
  tgtFlmAttr.needsUpdate = true;
  morphProgress = 0;
  particleMat.uniforms.uMorph.value = 0;
}

function morphToAct(act) {
  morphToShape(shapes[act]);
}

let act4Cycle = null;
let act4StageIndex = 0;
let act4HoldTimer = 0;

function ensureAct4Cycle() {
  if (act4Cycle) return;
  const phrases = BIRTHDAY_CONFIG.act4Phrases || ['Kiều Phương', 'Chip iu', 'Kip', 'Happy Birthday'];
  act4Cycle = [
    shapes[4],
    ...phrases.map((text) => generateTextNebula(text, PARTICLE_COUNT, BIRTHDAY_CONFIG.colors)),
  ];
}

const panelAct4 = document.getElementById('panel-act-4');
const openEnvelopeBtn = document.getElementById('btn-open-envelope');
const closeEnvelopeBtn = document.getElementById('btn-close-envelope');
const letterSheet = document.getElementById('letter-sheet');
const letterSignatureEl = document.getElementById('letter-signature');
let letterTypeTimer = null;
let envelopeOpenTimer = null;
let envelopeLeaveTimer = null;
let envelopeCloseTimer = null;

function stopLetterTyping() {
  if (letterTypeTimer) {
    clearTimeout(letterTypeTimer);
    letterTypeTimer = null;
  }
}

function runLetterTypewriter() {
  if (letterTypedOnce) return;
  stopLetterTyping();

  const container = document.getElementById('letter-body');
  container.textContent = '';
  letterSignatureEl.classList.remove('is-shown');

  const paragraphs = BIRTHDAY_CONFIG.letterParagraphs;
  const cursor = document.createElement('span');
  cursor.className = 'typing-cursor';

  let pIdx = 0;
  let charIdx = 0;
  let currentP = document.createElement('p');
  let textNode = document.createTextNode('');
  currentP.appendChild(textNode);
  currentP.appendChild(cursor);
  container.appendChild(currentP);

  function step() {
    const line = paragraphs[pIdx];
    if (charIdx < line.length) {
      charIdx = Math.min(line.length, charIdx + 2);
      textNode.textContent = line.slice(0, charIdx);
      letterTypeTimer = setTimeout(step, 14);
      return;
    }

    pIdx += 1;
    if (pIdx < paragraphs.length) {
      charIdx = 0;
      currentP = document.createElement('p');
      textNode = document.createTextNode('');
      currentP.appendChild(textNode);
      currentP.appendChild(cursor);
      container.appendChild(currentP);
      letterTypeTimer = setTimeout(step, 180);
    } else {
      cursor.remove();
      letterTypedOnce = true;
      letterSignatureEl.classList.add('is-shown');
      letterTypeTimer = null;
    }
  }

  letterTypeTimer = setTimeout(step, 220);
}

function resetAct4EnvelopeState() {
  if (envelopeOpenTimer) {
    clearTimeout(envelopeOpenTimer);
    envelopeOpenTimer = null;
  }
  if (envelopeLeaveTimer) {
    clearTimeout(envelopeLeaveTimer);
    envelopeLeaveTimer = null;
  }
  if (envelopeCloseTimer) {
    clearTimeout(envelopeCloseTimer);
    envelopeCloseTimer = null;
  }
  stopLetterTyping();
  panelAct4.classList.remove('is-letter-open');
  letterSheet.classList.add('hidden');
  letterSheet.classList.remove('is-closing');
  letterSheet.setAttribute('aria-hidden', 'true');
  openEnvelopeBtn.classList.remove('is-opening', 'is-leaving', 'hidden');
}

function foldLetterSmoothly() {
  if (envelopeCloseTimer || letterSheet.classList.contains('hidden')) return;
  if (envelopeOpenTimer) {
    clearTimeout(envelopeOpenTimer);
    envelopeOpenTimer = null;
  }
  if (envelopeLeaveTimer) {
    clearTimeout(envelopeLeaveTimer);
    envelopeLeaveTimer = null;
  }
  stopLetterTyping();
  letterSheet.classList.add('is-closing');

  envelopeCloseTimer = setTimeout(() => {
    envelopeCloseTimer = null;
    letterSheet.classList.add('hidden');
    letterSheet.classList.remove('is-closing');
    letterSheet.setAttribute('aria-hidden', 'true');
    panelAct4.classList.remove('is-letter-open');

    openEnvelopeBtn.classList.add('is-opening');
    openEnvelopeBtn.classList.remove('is-leaving', 'hidden');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        openEnvelopeBtn.classList.remove('is-opening');
      });
    });
  }, 340);
}

openEnvelopeBtn.addEventListener('click', () => {
  if (openEnvelopeBtn.classList.contains('is-opening') || envelopeCloseTimer || letterSheet.classList.contains('is-closing')) return;
  openEnvelopeBtn.classList.add('is-opening');
  audio.playSparkleChime();
  burstAmount = 0.55;

  envelopeOpenTimer = setTimeout(() => {
    envelopeOpenTimer = null;
    openEnvelopeBtn.classList.add('is-leaving');
  }, 460);

  envelopeLeaveTimer = setTimeout(() => {
    envelopeLeaveTimer = null;
    openEnvelopeBtn.classList.add('hidden');
    openEnvelopeBtn.classList.remove('is-opening', 'is-leaving');
    panelAct4.classList.add('is-letter-open');
    letterSheet.classList.remove('hidden', 'is-closing');
    letterSheet.setAttribute('aria-hidden', 'false');
    runLetterTypewriter();
  }, 680);
});

closeEnvelopeBtn.addEventListener('click', foldLetterSmoothly);

function setAct(act) {
  if (act < 1 || act > 4) return;
  if (currentAct === 2 && act !== 2) {
    audio.stopMicBlowDetector();
    resetMicButton();
    cancelHoldBlow();
    hideBlowWishModal();
  }
  if (currentAct === 4 && act !== 4) {
    resetAct4EnvelopeState();
  }
  currentAct = act;
  act4StageIndex = 0;
  act4HoldTimer = 0;
  if (act === 4) ensureAct4Cycle();
  morphToAct(act);

  const camCfg = getActCameraConfig(act);
  desiredCamPos.copy(camCfg.pos);
  desiredTarget.copy(camCfg.target);
  cameraLerpAlpha = 1;
  bloomPass.strength = camCfg.bloom;

  polaroidGroup.visible = act === 3;
  if (act !== 1) {
    balloon.group.visible = false;
    balloonFlight = null;
    letterShower.clear();
    balloonProgressDock.classList.add('hidden');
    balloonProgressDock.classList.remove('is-fading');
    if (heroRevealTimer) {
      clearTimeout(heroRevealTimer);
      heroRevealTimer = null;
    }
  } else {
    balloon.group.visible = true;
  }
  controls.autoRotateSpeed = act === 4 ? 0.16 : act === 3 ? 0.22 : act === 2 ? 0.28 : 0.42;

  document.querySelectorAll('.act-pill').forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.act) === act);
  });
  document.querySelectorAll('.stage-panel').forEach((panel, idx) => {
    panel.classList.toggle('is-visible', idx + 1 === act);
  });
}

// Header pills
document.querySelectorAll('.act-pill').forEach((btn) => {
  btn.addEventListener('click', () => setAct(Number(btn.dataset.act)));
});

// Act 1 -> Act 2
document.getElementById('btn-open-gift').addEventListener('click', () => {
  audio.startMusic();
  audio.playSparkleChime();
  updateAudioButton(true);
  setAct(2);
});

// Act 2 Minimal Candle Blowing (button hold, canvas hold on cake, or mic)
const holdBtn = document.getElementById('btn-hold-blow');
const holdFill = document.getElementById('hold-fill');
const holdLabel = document.getElementById('hold-label');
const micBtn = document.getElementById('btn-mic-blow');
const candleControls = document.getElementById('candle-controls');
const postBlowActions = document.getElementById('post-blow-actions');
const micStatus = document.getElementById('mic-status');

let holdRaf = null;
let holdStart = 0;
let canvasHoldDelay = null;
let blowWishTimer = null;

const blowWishModal = document.getElementById('blow-wish-modal');

function hideBlowWishModal() {
  if (blowWishTimer) {
    clearTimeout(blowWishTimer);
    blowWishTimer = null;
  }
  blowWishModal.classList.add('hidden');
}

document.getElementById('blow-wish-close').addEventListener('click', hideBlowWishModal);
document.getElementById('blow-wish-ok').addEventListener('click', hideBlowWishModal);
blowWishModal.addEventListener('click', (e) => {
  if (e.target === blowWishModal) hideBlowWishModal();
});

function setMicStatus(msg) {
  micStatus.textContent = msg || '';
  micStatus.classList.toggle('hidden', !msg);
}

function resetMicButton() {
  micBtn.classList.remove('is-listening');
  micBtn.style.background = '';
  micBtn.textContent = '🎙️ Thổi bằng Mic';
}

function extinguishCandle() {
  if (!candleLit) return;
  candleLit = false;
  targetFlameAlive = 0;
  burstAmount = 1.0;
  audio.playSparkleChime();
  audio.stopMicBlowDetector();

  candleControls.classList.add('hidden');
  postBlowActions.classList.remove('hidden');
  resetMicButton();
  setMicStatus('Điều ước đã bay lên ngân hà ✨');
  holdFill.style.width = '0%';

  if (blowWishTimer) clearTimeout(blowWishTimer);
  blowWishTimer = setTimeout(() => {
    blowWishTimer = null;
    if (currentAct === 2 && !candleLit) {
      blowWishModal.classList.remove('hidden');
    }
  }, 480);
}

function relightCandle() {
  hideBlowWishModal();
  candleLit = true;
  targetFlameAlive = 1;
  candleControls.classList.remove('hidden');
  postBlowActions.classList.add('hidden');
  setMicStatus('');
  holdLabel.textContent = 'Chạm giữ thổi nến';
}

function startHoldBlow(e) {
  if (!candleLit || holdRaf) return;
  if (e?.currentTarget === holdBtn) {
    e.preventDefault();
    if (e.pointerId != null) {
      try { holdBtn.setPointerCapture(e.pointerId); } catch {}
    }
  }
  holdStart = performance.now();
  holdLabel.textContent = 'Đang thổi...';

  const step = (now) => {
    const pct = Math.min((now - holdStart) / 600, 1);
    holdFill.style.width = `${pct * 100}%`;
    targetFlameAlive = 1 - pct * 0.55;
    if (pct >= 1) {
      holdRaf = null;
      extinguishCandle();
      return;
    }
    holdRaf = requestAnimationFrame(step);
  };
  holdRaf = requestAnimationFrame(step);
}

function cancelHoldBlow() {
  if (canvasHoldDelay) {
    clearTimeout(canvasHoldDelay);
    canvasHoldDelay = null;
  }
  if (holdRaf) {
    cancelAnimationFrame(holdRaf);
    holdRaf = null;
  }
  if (candleLit) {
    holdFill.style.width = '0%';
    holdLabel.textContent = 'Chạm giữ thổi nến';
    targetFlameAlive = 1;
  }
}

holdBtn.addEventListener('pointerdown', startHoldBlow);
holdBtn.addEventListener('pointerup', cancelHoldBlow);
holdBtn.addEventListener('pointercancel', cancelHoldBlow);
holdBtn.addEventListener('contextmenu', (e) => e.preventDefault());

micBtn.addEventListener('click', () => {
  if (micBtn.classList.contains('is-listening')) {
    audio.stopMicBlowDetector();
    resetMicButton();
    setMicStatus('');
    if (candleLit) targetFlameAlive = 1;
    return;
  }
  setMicStatus('');
  micBtn.classList.add('is-listening');
  micBtn.textContent = 'Đang nghe... thổi vào mic';
  audio.startMicBlowDetector(
    () => extinguishCandle(),
    (msg) => {
      resetMicButton();
      setMicStatus(msg);
    },
    (level) => {
      if (!candleLit) return;
      const pct = Math.round(level * 100);
      micBtn.style.background =
        pct > 0
          ? `linear-gradient(90deg, rgba(255, 105, 180, 0.72) ${pct}%, rgba(255, 255, 255, 0.08) ${pct}%)`
          : '';
      targetFlameAlive = 1 - level * 0.45;
    },
  );
});

document.getElementById('btn-relight').addEventListener('click', relightCandle);
document.getElementById('btn-to-act-3').addEventListener('click', () => setAct(3));

// Act 3 Polaroid Modal & Raycasting
const modal = document.getElementById('polaroid-modal');
const modalImage = document.getElementById('modal-image');

function openPolaroidModal(memory, index) {
  modalImage.src = createMemoryArtworkUrl(memory, index);
  modal.classList.remove('hidden');
}

document.getElementById('modal-close').addEventListener('click', () => modal.classList.add('hidden'));
modal.addEventListener('click', (e) => {
  if (e.target === modal) modal.classList.add('hidden');
});

// Pointer interaction (cursor ripple + Polaroid click)
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const activePointers = new Set();
let downPos = { x: 0, y: 0 };

canvas.addEventListener('pointermove', (e) => {
  pointerNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointerNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
  particleMat.uniforms.uMouse.value.copy(pointerNdc);
  particleMat.uniforms.uMouseActive.value = 1;

  if (currentAct === 2 && (canvasHoldDelay || holdRaf)) {
    if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 10) {
      cancelHoldBlow();
    }
  }

  if (currentAct === 3) {
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(polaroidCards);
    canvas.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    polaroidCards.forEach((c) => {
      if (c.userData.isHero) c.userData.hovered = hits.length > 0 && hits[0].object === c;
    });
  } else {
    canvas.style.cursor = 'grab';
  }
});

canvas.addEventListener('pointerleave', () => {
  particleMat.uniforms.uMouseActive.value = 0;
  cancelHoldBlow();
});

canvas.addEventListener('pointerdown', (e) => {
  activePointers.add(e.pointerId);
  if (activePointers.size > 1) {
    cancelHoldBlow();
    return;
  }
  downPos = { x: e.clientX, y: e.clientY };
  if (currentAct === 2 && candleLit) {
    canvasHoldDelay = setTimeout(() => {
      canvasHoldDelay = null;
      startHoldBlow();
    }, 150);
  }
});

canvas.addEventListener('pointercancel', (e) => {
  activePointers.delete(e.pointerId);
  if (currentAct === 2) cancelHoldBlow();
});

canvas.addEventListener('pointerup', (e) => {
  activePointers.delete(e.pointerId);
  if (currentAct === 2) cancelHoldBlow();
  if (currentAct !== 3) return;
  const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  if (moved > 8) return;

  pointerNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointerNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObjects(polaroidCards);
  if (hits.length > 0) {
    const { memory, index } = hits[0].object.userData;
    openPolaroidModal(memory, index);
  }
});

// Resize handler
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio, 2);

  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  renderer.setPixelRatio(dpr);
  composer.setSize(w, h);
  particleMat.uniforms.uPixelRatio.value = dpr;
  nebulaCloudLayer.material.uniforms.uPixelRatio.value = dpr;
});

// Animation Loop
const clock = new THREE.Clock();
let introBlockingRender = true;
let warmupRendered = false;

function animate() {
  requestAnimationFrame(animate);
  if (introBlockingRender) {
    if (!warmupRendered) {
      warmupRendered = true;
      composer.render();
    }
    return;
  }
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  particleMat.uniforms.uTime.value = elapsed;
  particleMat.uniforms.uGalaxyOrbit.value = THREE.MathUtils.lerp(
    particleMat.uniforms.uGalaxyOrbit.value,
    currentAct === 1 ? 1.0 : 0.0,
    dt * 2.6,
  );

  if (morphProgress < 1) {
    morphProgress = Math.min(1, morphProgress + dt * 0.72);
    particleMat.uniforms.uMorph.value = morphProgress;
  } else if (currentAct === 4 && act4Cycle && act4Cycle.length > 1) {
    act4HoldTimer += dt;
    if (act4HoldTimer >= 2.2) {
      act4HoldTimer = 0;
      act4StageIndex = (act4StageIndex + 1) % act4Cycle.length;
      morphToShape(act4Cycle[act4StageIndex]);
    }
  }

  particleMat.uniforms.uFlameAlive.value = THREE.MathUtils.lerp(
    particleMat.uniforms.uFlameAlive.value,
    targetFlameAlive,
    dt * 6.5,
  );
  const flameAlive = particleMat.uniforms.uFlameAlive.value;
  flameMat.uniforms.uTime.value = elapsed;
  flameMat.uniforms.uAlive.value = flameAlive;
  candleFlameMesh.visible = currentAct === 2 && morphProgress > 0.72 && flameAlive > 0.03;

  if (burstAmount > 0.001) {
    burstAmount = Math.max(0, burstAmount - dt * 1.15);
    particleMat.uniforms.uBurst.value = burstAmount;
  }

  // Smooth camera transition after switching acts (cancelled immediately if user drags/zooms)
  if (cameraLerpAlpha > 0.01) {
    cameraLerpAlpha = Math.max(0, cameraLerpAlpha - dt * 0.72);
    camera.position.lerp(desiredCamPos, dt * 3.6);
    controls.target.lerp(desiredTarget, dt * 3.8);
    if (camera.position.distanceTo(desiredCamPos) < 0.05) {
      cameraLerpAlpha = 0;
    }
  }
  controls.autoRotate = currentAct !== 4 && cameraLerpAlpha <= 0.01;

  // Polaroid orbit + galaxy photo cloud
  updatePolaroids(elapsed, dt, camera);

  farStarLayer.material.uniforms.uTime.value = elapsed;
  midStarLayer.material.uniforms.uTime.value = elapsed;
  nebulaCloudLayer.material.uniforms.uTime.value = elapsed;

  farStarLayer.rotation.y = elapsed * 0.012;
  farStarLayer.rotation.z = Math.sin(elapsed * 0.05) * 0.035;
  midStarLayer.rotation.y = -elapsed * 0.022;
  nebulaCloudLayer.rotation.y = elapsed * 0.011;

  // Shooting stars across the outer cosmos
  shootingStars.forEach((s) => {
    if (!s.active) {
      s.timer -= dt;
      if (s.timer <= 0) {
        s.active = true;
        const az = Math.random() * Math.PI * 2;
        const r = 24 + Math.random() * 18;
        s.line.position.set(Math.cos(az) * r, 10 + Math.random() * 14, Math.sin(az) * r);
        const tangentX = -Math.sin(az) + (Math.random() - 0.5) * 0.5;
        const tangentZ = Math.cos(az) + (Math.random() - 0.5) * 0.5;
        const speed = 26 + Math.random() * 12;
        s.vel.set(tangentX, -0.35 - Math.random() * 0.25, tangentZ).normalize().multiplyScalar(speed);
        _meteorTarget.copy(s.line.position).add(s.vel);
        s.line.lookAt(_meteorTarget);
        s.mat.opacity = 0.95;
      }
    } else {
      s.line.position.addScaledVector(s.vel, dt);
      s.mat.opacity -= dt * 0.52;
      if (s.mat.opacity <= 0) {
        s.active = false;
        s.mat.opacity = 0;
        s.timer = 1.1 + Math.random() * 2.8;
      }
    }
  });

  // Always animate any active falling love letters
  letterShower.update(dt);

  // Act 1 hot-air balloon glide to center -> drop letters with % progress -> reveal hero
  if (balloon.group.visible) {
    balloon.burner.scale.setScalar(0.88 + Math.sin(elapsed * 14) * 0.14);
    balloon.group.rotation.y = Math.sin(elapsed * 0.6) * 0.35;

    if (balloonFlight) {
      balloonFlight.progress = Math.min(1, balloonFlight.progress + dt * 0.24);
      const p = balloonFlight.progress;
      const pct = Math.round(p * 100);
      balloonProgressFill.style.width = `${pct}%`;
      balloonProgressPct.textContent = `${pct}%`;

      if (p < 0.45) {
        const flyT = p / 0.45;
        const ease = 1 - Math.pow(1 - flyT, 3);
        balloon.group.position.set(
          THREE.MathUtils.lerp(-13.5, 0, ease),
          THREE.MathUtils.lerp(-1.2, 1.35, ease) + Math.sin(flyT * Math.PI) * 1.25,
          THREE.MathUtils.lerp(6.5, 4.8, ease),
        );
        balloon.group.rotation.z = -0.16 * (1 - ease);
        balloon.group.scale.setScalar(THREE.MathUtils.lerp(0.55, 1.05, ease));
      } else {
        // Hover at center while releasing love letters
        balloon.group.position.set(0, 1.35 + Math.sin(elapsed * 2.0) * 0.14, 4.8);
        balloon.group.rotation.z = Math.sin(elapsed * 1.6) * 0.04;
        balloon.group.scale.setScalar(1.05);

        if (p < 1) {
          balloonProgressLabel.textContent = 'Đang thả những tâm thư vào ngân hà...';
          balloonFlight.dropTimer -= dt;
          if (balloonFlight.dropTimer <= 0) {
            balloonFlight.dropTimer = 0.14;
            letterShower.spawn(balloon.group.position);
          }
        }
      }

      if (p >= 1 && !balloonFlight.completed) {
        balloonFlight.completed = true;
        balloonProgressLabel.textContent = 'Tâm thư đã sẵn sàng ✦';
        burstAmount = 0.55;

        heroRevealTimer = setTimeout(() => {
          heroRevealTimer = null;
          balloonFlight = null;
          balloonProgressDock.classList.add('is-fading');
          setTimeout(() => {
            balloonProgressDock.classList.add('hidden');
            balloonProgressDock.classList.remove('is-fading');
          }, 450);

          if (currentAct === 1) {
            document.getElementById('panel-act-1').classList.add('is-visible');
          }
        }, 360);
      }
    } else {
      // Gentle hover completely above hero panel once revealed
      balloon.group.position.x = THREE.MathUtils.lerp(balloon.group.position.x, 0, dt * 2.5);
      balloon.group.position.y = THREE.MathUtils.lerp(
        balloon.group.position.y,
        5.35 + Math.sin(elapsed * 1.3) * 0.2,
        dt * 2.5,
      );
      balloon.group.position.z = THREE.MathUtils.lerp(balloon.group.position.z, 2.8, dt * 2.5);
      balloon.group.scale.setScalar(THREE.MathUtils.lerp(balloon.group.scale.x, 0.72, dt * 2.5));
      balloon.group.rotation.z = THREE.MathUtils.lerp(balloon.group.rotation.z, 0, dt * 3);
    }
  }

  controls.update();
  composer.render();
}

// Start 5s pink matrix falling letters + particle countdown intro
camera.position.set(0, 26, 44);
startIntroCountdown({
  canvas: document.getElementById('matrix-canvas'),
  overlay: document.getElementById('intro-countdown-overlay'),
  rotateBanner: document.getElementById('rotate-reminder'),
  config: BIRTHDAY_CONFIG,
  onLeaving: () => {
    introBlockingRender = false;
    desiredCamPos.copy(getActCameraConfig(1).pos);
    desiredTarget.copy(getActCameraConfig(1).target);
    cameraLerpAlpha = 1;
    balloon.group.visible = true;
    balloon.group.position.set(-13.5, -1.2, 6.5);
    balloonFlight = { progress: 0, dropTimer: 0, completed: false };
    balloonProgressFill.style.width = '0%';
    balloonProgressPct.textContent = '0%';
    balloonProgressLabel.textContent = 'Khinh khí cầu đang mang tâm thư tới...';
  },
  onComplete: () => {
    document.body.classList.remove('is-intro');
    if (balloonFlight) {
      balloonProgressDock.classList.remove('hidden');
    }
  },
});

animate();

