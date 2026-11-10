import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlowTracker } from '../src/audio.js';

test('blow detector ignores startup tap and room noise, triggers quickly on sustained blow', () => {
  const push = createBlowTracker();

  for (let i = 0; i < 3; i++) {
    assert.equal(push(190, 0.4).triggered, false);
  }
  for (let i = 0; i < 40; i++) {
    assert.equal(push(42, 0.015).triggered, false);
  }

  let triggeredAt = -1;
  for (let i = 0; i < 8; i++) {
    if (push(88, 0.045).triggered) {
      triggeredAt = i;
      break;
    }
  }
  assert.ok(triggeredAt >= 0 && triggeredAt <= 6, `expected quick blow trigger, got frame ${triggeredAt}`);
});

