import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amountInWords, formatINR, formatUnitPrice, mulDivRound, numberInWords, parseScaled, toPaise, toPlain } from '../src/core/index.js';

test('decimals are read exactly', () => {
  assert.equal(toPaise('0.29'), 29);
  assert.equal(toPaise(1250.5), 125050);
  assert.equal(toPaise('1,250.50'), 125050);
  assert.equal(toPaise('.5'), 50);
  assert.equal(toPaise('5.'), 500);
  assert.equal(parseScaled('1.2500', 3), 1250);
});

test('anything that is not a plain amount is refused', () => {
  for (const bad of ['', ' ', '.', '-5', '1e3', 'abc', '1.234', '99999999999999999', null, undefined, NaN, Infinity]) {
    assert.equal(toPaise(bad), null, String(bad));
  }
});

test('rounding goes half away from zero and survives large products', () => {
  assert.equal(mulDivRound(5, 1, 10), 1);
  assert.equal(mulDivRound(4, 1, 10), 0);
  assert.equal(mulDivRound(-5, 1, 10), -1);
  assert.equal(mulDivRound(9_000_000_000_000, 40_000, 100_000), 3_600_000_000_000);
});

test('amounts use Indian digit grouping', () => {
  assert.equal(formatINR(0), '₹0.00');
  assert.equal(formatINR(99999), '₹999.99');
  assert.equal(formatINR(100000), '₹1,000.00');
  assert.equal(formatINR(12345678), '₹1,23,456.78');
  assert.equal(formatINR(123456789012), '₹1,23,45,67,890.12');
  assert.equal(formatINR(-40), '-₹0.40');
  assert.equal(toPlain(-40), '-0.40');
  assert.equal(formatUnitPrice('42'), '42.00');
  assert.equal(formatUnitPrice('123456.785'), '1,23,456.785');
  assert.equal(formatUnitPrice(''), '');
});

test('amounts in words use lakh and crore', () => {
  assert.equal(numberInWords(0), 'Zero');
  assert.equal(numberInWords(100), 'One Hundred');
  assert.equal(numberInWords(1_00_00_00_000), 'One Hundred Crore');
  assert.equal(numberInWords(12_34_56_789), 'Twelve Crore Thirty Four Lakh Fifty Six Thousand Seven Hundred Eighty Nine');
  assert.equal(amountInWords(12345650), 'Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six and Fifty Paise Only');
  assert.equal(amountInWords(100), 'Rupees One Only');
});
