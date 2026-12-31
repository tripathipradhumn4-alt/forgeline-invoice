import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hsnSummaryCsv, salesRegisterCsv, validateInvoice } from '../src/core/index.js';
import { invoice, line } from './fixtures.js';

const fields = (list) => list.map((item) => item.field);
const walkIn = { name: '', address: '', gstin: '', stateCode: '' };

test('a complete invoice passes with nothing to say', () => {
  assert.deepEqual(validateInvoice(invoice()), { errors: [], warnings: [] });
});

test('an empty invoice lists what is missing and does not throw', () => {
  const found = fields(validateInvoice({}).errors);
  for (const f of ['supplier.name', 'supplier.gstin', 'number', 'date', 'placeOfSupply', 'lines']) assert.ok(found.includes(f), f);
});

test('a state that disagrees with the GSTIN is an error', () => {
  const { recipient } = invoice();
  assert.ok(fields(validateInvoice(invoice({ recipient: { ...recipient, stateCode: '27' } })).errors).includes('recipient.stateCode'));
});

test('a walk-in customer needs details only from ₹50,000', () => {
  const small = invoice({ recipient: walkIn, lines: [line({ quantity: 1, unitPrice: '49999.99' })] });
  const large = invoice({ recipient: walkIn, lines: [line({ quantity: 1, unitPrice: '50000' })] });
  assert.deepEqual(validateInvoice(small).errors, []);
  assert.deepEqual(fields(validateInvoice(large).errors), ['recipient.name', 'recipient.address', 'recipient.stateCode']);
});

test('HSN length depends on turnover and on who is buying', () => {
  const { supplier } = invoice();
  const big = { ...supplier, turnoverAbove5Crore: true };
  const errorsFor = (changes) => fields(validateInvoice(invoice(changes)).errors);
  assert.deepEqual(errorsFor({ lines: [line({ hsn: '' })] }), ['lines.0.hsn']);
  assert.deepEqual(errorsFor({ lines: [line({ hsn: '' })], recipient: walkIn }), []);
  assert.deepEqual(errorsFor({ lines: [line({ hsn: '' })], recipient: walkIn, supplier: big }), ['lines.0.hsn']);
  assert.deepEqual(errorsFor({ supplier: big }), ['lines.0.hsn']);
  assert.deepEqual(errorsFor({ lines: [line({ hsn: '73261' })] }), ['lines.0.hsn']);
});

test('a service does not need a unit', () => {
  assert.deepEqual(validateInvoice(invoice({ lines: [line({ hsn: '998898', unit: '' })] })).errors, []);
  assert.deepEqual(fields(validateInvoice(invoice({ lines: [line({ unit: '' })] })).errors), ['lines.0.unit']);
});

test('doubtful choices warn without blocking', () => {
  const { supplier } = invoice();
  const warningsFor = (changes) => fields(validateInvoice(invoice(changes)).warnings);
  assert.deepEqual(warningsFor({ lines: [line({ gstRate: 28 })] }), ['lines.0.gstRate']);
  assert.deepEqual(warningsFor({ lines: [line({ gstRate: 0 })] }), ['lines']);
  assert.deepEqual(warningsFor({ placeOfSupply: '27' }), ['placeOfSupply']);
  assert.deepEqual(warningsFor({ supplier: { ...supplier, turnoverAbove5Crore: true }, lines: [line({ hsn: '732690' })] }), ['supplier.turnoverAbove5Crore']);
});

test('bad numbers are reported on the right field', () => {
  const bad = line({ quantity: '0', unitPrice: '-1', discountPercent: '101', gstRate: '' });
  assert.deepEqual(fields(validateInvoice(invoice({ lines: [line(), bad] })).errors),
    ['lines.1.quantity', 'lines.1.unitPrice', 'lines.1.discountPercent', 'lines.1.gstRate']);
});

test('the sales register has a row per rate and cannot run formulas', () => {
  const { recipient } = invoice();
  const csv = salesRegisterCsv([invoice({ recipient: { ...recipient, name: '=HYPERLINK("x"), Co' }, lines: [line(), line({ gstRate: 5 })] })]);
  const rows = csv.trim().split('\r\n');
  assert.equal(rows.length, 3);
  assert.match(rows[1], /"'=HYPERLINK\(""x""\), Co"/);
  assert.match(rows[1], /,5,1255\.00,0\.00,31\.38,31\.38,/);
});

test('the HSN summary adds quantities and leaves out cancelled invoices', () => {
  const csv = hsnSummaryCsv([invoice(), invoice({ lines: [line({ quantity: '2.5' })] }), invoice({ cancelledOn: '2026-12-31' })]);
  assert.deepEqual(csv.trim().split('\r\n').slice(1), ['7326,NOS,18,12.5,1568.75,0.00,141.19,141.19']);
});
