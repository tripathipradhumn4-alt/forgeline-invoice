import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeInvoice, financialYear, isIsoDate, isValidInvoiceNumber, nextInvoiceNumber } from '../src/core/index.js';
import { invoice, line } from './fixtures.js';

test('a sale inside the state is split into CGST and SGST', () => {
  const { interState, totals } = computeInvoice(invoice());
  assert.equal(interState, false);
  assert.equal(totals.taxable, 125500);
  assert.equal(totals.cgst, 11295);
  assert.equal(totals.sgst, 11295);
  assert.equal(totals.igst, 0);
  assert.equal(totals.total, 148100); // 1480.90 rounded to the rupee
  assert.equal(totals.roundOff, 10);
});

test('a sale outside the state is charged IGST', () => {
  const { interState, totals } = computeInvoice(invoice({ placeOfSupply: '27' }));
  assert.equal(interState, true);
  assert.equal(totals.igst, 22590);
  assert.equal(totals.cgst + totals.sgst, 0);
});

test('union territories without a legislature are labelled UTGST', () => {
  const at = (code) => computeInvoice(invoice({ supplier: { stateCode: code }, placeOfSupply: code })).stateTaxName;
  assert.equal(at('04'), 'UTGST');
  assert.equal(at('38'), 'UTGST');
  assert.equal(at('07'), 'SGST');
  assert.equal(at('01'), 'SGST');
  assert.equal(at('09'), 'SGST');
});

test('the discount comes off before tax', () => {
  const { totals } = computeInvoice(invoice({ lines: [line({ quantity: 1, unitPrice: 1000, discountPercent: '12.5' })] }));
  assert.equal(totals.gross, 100000);
  assert.equal(totals.discount, 12500);
  assert.equal(totals.taxable, 87500);
  assert.equal(totals.tax, 15750);
});

test('CGST and SGST stay equal when the tax is an odd number of paise', () => {
  const { totals } = computeInvoice(invoice({ lines: [line({ quantity: 1, unitPrice: '0.50', gstRate: 18 })] }));
  assert.equal(totals.cgst, totals.sgst);
});

test('small unit prices and part quantities are exact', () => {
  const { totals } = computeInvoice(invoice({ lines: [line({ quantity: '1000', unitPrice: '0.125' }), line({ quantity: '2.375', unitPrice: '80' })] }));
  assert.equal(totals.taxable, 12500 + 19000);
});

test('under reverse charge the tax is shown but not collected', () => {
  const { totals } = computeInvoice(invoice({ reverseCharge: true }));
  assert.equal(totals.tax, 22590);
  assert.equal(totals.total, 125500);
});

test('rates are grouped, and groups add up to the totals', () => {
  const { byRate, totals } = computeInvoice(invoice({ lines: [line(), line({ gstRate: 5 }), line({ quantity: 3 })] }));
  assert.deepEqual(byRate.map((g) => g.rate), [5, 18]);
  assert.equal(byRate.reduce((sum, g) => sum + g.taxable, 0), totals.taxable);
  assert.equal(byRate.reduce((sum, g) => sum + g.tax, 0), totals.tax);
});

test('an unfinished line is skipped without spoiling the totals', () => {
  const { lines, totals } = computeInvoice(invoice({ lines: [line(), line({ unitPrice: '' })] }));
  assert.equal(lines[1], null);
  assert.equal(totals.taxable, 125500);
});

test('rounding to the rupee can be turned off', () => {
  assert.equal(computeInvoice(invoice({ roundOff: false })).totals.total, 148090);
});

test('the financial year turns over on 1 April', () => {
  assert.equal(financialYear('2027-03-31'), '26-27');
  assert.equal(financialYear('2027-04-01'), '27-28');
  assert.equal(financialYear('2100-01-01'), '99-00');
  assert.throws(() => financialYear('2026-02-30'));
  assert.equal(isIsoDate('2028-02-29'), true);
  assert.equal(isIsoDate('2027-02-29'), false);
});

test('serial numbers run on within a year and restart in the next', () => {
  const issued = ['INV/26-27/0001', 'INV/26-27/0009', 'INV/25-26/0400', 'EXP/26-27/0050', 'INV/26-27/0009-A'];
  assert.equal(nextInvoiceNumber(issued, 'INV', '2026-12-31'), 'INV/26-27/0010');
  assert.equal(nextInvoiceNumber(issued, 'INV', '2027-04-01'), 'INV/27-28/0001');
  assert.equal(nextInvoiceNumber(['ABCD/26-27/9999'], 'ABCD', '2026-12-31'), 'ABCD/26-27/10000');
  assert.throws(() => nextInvoiceNumber(['ABCD/26-27/99999'], 'ABCD', '2026-12-31'), /full/);
  assert.throws(() => nextInvoiceNumber([], 'TOOLONG', '2026-12-31'));
});

test('invoice numbers follow Rule 46(b)', () => {
  assert.equal(isValidInvoiceNumber('ABCD/26-27/10000'), true);
  assert.equal(isValidInvoiceNumber('ABCDE/26-27/10000'), false);
  assert.equal(isValidInvoiceNumber('INV 1'), false);
  assert.equal(isValidInvoiceNumber(''), false);
});
