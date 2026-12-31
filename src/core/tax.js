import { mulDivRound, parseScaled } from './money.js';
import { stateTaxName } from './states.js';

/** GST rates in force after the September 2025 changes. Other rates are accepted with a warning. */
export const CURRENT_RATES = Object.freeze([0, 0.25, 3, 5, 18, 40]);

/** Works out one line. Returns null while the line's numbers are missing or unreadable. */
export function computeLine(line, { interState }) {
  const quantity = parseScaled(line.quantity, 3);
  const unitPrice = parseScaled(line.unitPrice, 3);
  const discount = parseScaled(line.discountPercent || 0, 2);
  const rate = parseScaled(line.gstRate, 3);
  if (quantity === null || unitPrice === null || discount === null || rate === null) return null;
  if (discount > 100_00 || rate > 100_000) return null;

  // thousandths * thousandths = millionths of a rupee; 10,000 of those make a paisa
  const grossAmount = mulDivRound(quantity, unitPrice, 10_000);
  const discountAmount = mulDivRound(grossAmount, discount, 100_00);
  const taxable = grossAmount - discountAmount;

  // Each half is rounded on its own so that CGST and SGST are always equal.
  const half = interState ? 0 : mulDivRound(taxable, rate, 200_000);
  const igst = interState ? mulDivRound(taxable, rate, 100_000) : 0;
  const tax = igst + half * 2;

  return {
    gross: grossAmount,
    discount: discountAmount,
    taxable,
    rate: rate / 1000,
    cgst: half,
    sgst: half,
    igst,
    tax,
    total: taxable + tax,
  };
}

const ZERO = { gross: 0, discount: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, tax: 0 };
const KEYS = Object.keys(ZERO);

function groupBy(rows, keyOf, seedOf) {
  const groups = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    if (!groups.has(key)) groups.set(key, { ...seedOf(row), ...ZERO });
    const group = groups.get(key);
    for (const k of KEYS) group[k] += row.amounts[k];
  }
  return [...groups.values()];
}

/**
 * Works out a whole invoice. All amounts are whole paise.
 *
 * Tax is IGST when the place of supply is outside the supplier's state, and
 * CGST plus SGST (or UTGST) when it is inside. Under reverse charge the tax is
 * still worked out, but it is left out of the total because the buyer pays it
 * straight to the government.
 *
 * Lines with missing numbers come back as null and are left out of the totals.
 */
export function computeInvoice(invoice) {
  const supplierState = invoice.supplier?.stateCode ?? '';
  const placeOfSupply = invoice.placeOfSupply || supplierState;
  const interState = placeOfSupply !== supplierState;
  const lines = (invoice.lines ?? []).map((line) => computeLine(line, { interState }));

  const rows = lines.flatMap((amounts, i) => (amounts ? [{ amounts, line: invoice.lines[i] }] : []));
  const totals = { ...ZERO };
  for (const { amounts } of rows) for (const k of KEYS) totals[k] += amounts[k];

  const exact = totals.taxable + (invoice.reverseCharge ? 0 : totals.tax);
  const total = invoice.roundOff === false ? exact : mulDivRound(exact, 1, 100) * 100;

  return {
    interState,
    stateTaxName: stateTaxName(placeOfSupply),
    lines,
    totals: { ...totals, roundOff: total - exact, total },
    byRate: groupBy(rows, (r) => r.amounts.rate, (r) => ({ rate: r.amounts.rate })).sort((a, b) => a.rate - b.rate),
  };
}
