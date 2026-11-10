import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateGalaxy,
  generateCake,
  generateMemoryOrbit,
  generateHeartNebula,
} from '../src/shapes.js';
import { BIRTHDAY_CONFIG } from '../src/config.js';

const COUNT = 1200;

function assertValidShape(shape, name) {
  assert.equal(shape.positions.length, COUNT * 3, `${name}: positions length`);
  assert.equal(shape.colors.length, COUNT * 3, `${name}: colors length`);
  assert.equal(shape.flameMask.length, COUNT, `${name}: flameMask length`);

  for (let i = 0; i < shape.positions.length; i++) {
    assert.ok(Number.isFinite(shape.positions[i]), `${name}: position[${i}] finite`);
    assert.ok(Number.isFinite(shape.colors[i]), `${name}: color[${i}] finite`);
    assert.ok(shape.colors[i] >= 0 && shape.colors[i] <= 1, `${name}: color[${i}] in [0,1]`);
  }
}

test('all 4 act particle shapes generate valid finite geometry and colors', () => {
  const galaxy = generateGalaxy(COUNT, BIRTHDAY_CONFIG.colors);
  const cake = generateCake(COUNT, BIRTHDAY_CONFIG.colors);
  const orbit = generateMemoryOrbit(COUNT, BIRTHDAY_CONFIG.colors);
  const heart = generateHeartNebula(COUNT, BIRTHDAY_CONFIG.colors);

  assertValidShape(galaxy, 'galaxy');
  assertValidShape(cake, 'cake');
  assertValidShape(orbit, 'orbit');
  assertValidShape(heart, 'heart');

  const flameCount = cake.flameMask.reduce((acc, v) => acc + (v > 0.5 ? 1 : 0), 0);
  assert.ok(flameCount > 20, 'cake must contain flame particles for blowing out candle');
});

