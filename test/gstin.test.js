import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkGstin, isValidGstin } from '../src/core/index.js';

test('a correct GSTIN gives its state and PAN', () => {
  const result = checkGstin(' 09aaaaa0000a1z0 ');
  assert.equal(result.valid, true);
  assert.equal(result.state, 'Uttar Pradesh');
  assert.equal(result.pan, 'AAAAA0000A');
});

test('every single-character typing mistake is caught', () => {
  const good = '09AAAAA0000A1Z0';
  for (let i = 0; i < 15; i += 1) {
    for (const c of '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      if (c !== good[i]) assert.equal(isValidGstin(good.slice(0, i) + c + good.slice(i + 1)), false, `${c} at ${i}`);
    }
  }
});

test('the reason says what is wrong', () => {
  assert.match(checkGstin('09AAAAA0000A1Z').reason, /15 characters; this has 14/);
  assert.match(checkGstin('0XAAAAA0000A1Z0').reason, /pattern/);
  assert.match(checkGstin('99AAAAA0000A1Z0').reason, /state code/);
  assert.match(checkGstin('09AAAAA0000A1Z1').reason, /mistyped/);
});
