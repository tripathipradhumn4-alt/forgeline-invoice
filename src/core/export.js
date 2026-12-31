import { parseScaled, toPlain } from './money.js';
import { stateName } from './states.js';
import { computeInvoice } from './tax.js';

/**
 * Turns rows into CSV. Text that a spreadsheet would run as a formula is
 * prefixed with an apostrophe; pass numbers through `num` to leave them alone.
 */
const num = (paise) => ({ raw: toPlain(paise) });

function cell(value) {
  if (value && typeof value === 'object') return value.raw;
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const toCsv = (rows) => rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';

/** One row per invoice and tax rate, which is how sales are entered on GSTR-1. */
export function salesRegisterCsv(invoices) {
  const rows = [['Invoice number', 'Invoice date', 'Status', 'Customer', 'Customer GSTIN', 'Place of supply', 'Reverse charge',
    'GST rate %', 'Taxable value', 'IGST', 'CGST', 'SGST/UTGST', 'Invoice total']];
  for (const invoice of invoices) {
    const { byRate, totals } = computeInvoice(invoice);
    for (const group of byRate) {
      rows.push([invoice.number, invoice.date, invoice.cancelledOn ? 'Cancelled' : 'Issued', invoice.recipient?.name,
        invoice.recipient?.gstin, `${invoice.placeOfSupply}-${stateName(invoice.placeOfSupply)}`,
        invoice.reverseCharge ? 'Yes' : 'No', { raw: String(group.rate) },
        num(group.taxable), num(group.igst), num(group.cgst), num(group.sgst), num(totals.total)]);
    }
  }
  return toCsv(rows);
}

/** Totals by HSN code, unit and rate. Cancelled invoices are left out. */
export function hsnSummaryCsv(invoices) {
  const groups = new Map();
  for (const invoice of invoices) {
    if (invoice.cancelledOn) continue;
    computeInvoice(invoice).lines.forEach((amounts, i) => {
      if (!amounts) return;
      const line = invoice.lines[i];
      const key = [line.hsn, line.unit, amounts.rate].join('|');
      const group = groups.get(key) ?? {
        hsn: line.hsn, unit: line.unit, rate: amounts.rate, quantity: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0,
      };
      group.quantity += parseScaled(line.quantity, 3);
      for (const k of ['taxable', 'igst', 'cgst', 'sgst']) group[k] += amounts[k];
      groups.set(key, group);
    });
  }
  const rows = [['HSN/SAC', 'Unit', 'GST rate %', 'Quantity', 'Taxable value', 'IGST', 'CGST', 'SGST/UTGST']];
  const sorted = [...groups.values()].sort((a, b) => String(a.hsn).localeCompare(String(b.hsn)) || a.rate - b.rate);
  for (const g of sorted) {
    rows.push([g.hsn, g.unit, { raw: String(g.rate) }, { raw: String(g.quantity / 1000) },
      num(g.taxable), num(g.igst), num(g.cgst), num(g.sgst)]);
  }
  return toCsv(rows);
}
