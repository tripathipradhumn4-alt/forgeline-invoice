/**
 * Money and quantity arithmetic on integers.
 *
 * Amounts are whole paise. Quantities and unit prices carry up to three
 * decimals, so they are held as thousandths. Nothing here touches binary
 * floating point, so 0.1 + 0.2 style errors cannot reach an invoice.
 */

/** a * b / c, rounded half away from zero. Safe for products above 2^53. */
export function mulDivRound(a, b, c) {
  const numerator = BigInt(a) * BigInt(b);
  const divisor = BigInt(c);
  const negative = numerator < 0n;
  const abs = negative ? -numerator : numerator;
  const rounded = (abs * 2n + divisor) / (divisor * 2n);
  return Number(negative ? -rounded : rounded);
}

/**
 * Reads a plain decimal ("1250.5", 1250.5, "1,250.50") into an integer scaled
 * by 10^places. Returns null if it is not a plain non-negative number, has too
 * many decimals, or is too large to store exactly.
 */
export function parseScaled(value, places) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim().replace(/,/g, '');
  const match = /^(\d+)?(?:\.(\d*))?$/.exec(text);
  if (!match || (match[1] === undefined && !match[2])) return null;
  const fraction = (match[2] ?? '').replace(/0+$/, '');
  if (fraction.length > places) return null;
  const scaled = Number((match[1] ?? '0') + fraction.padEnd(places, '0'));
  return Number.isSafeInteger(scaled) ? scaled : null;
}

/** "1250.50" -> 125050 */
export const toPaise = (value) => parseScaled(value, 2);

/** 12345678 -> "1,23,456.78" (Indian digit grouping) */
export function formatAmount(paise) {
  const abs = Math.abs(paise);
  const rupees = String(Math.floor(abs / 100));
  const fraction = String(abs % 100).padStart(2, '0');
  const tail = rupees.slice(-3);
  const head = rupees.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${paise < 0 ? '-' : ''}${head ? `${head},` : ''}${tail}.${fraction}`;
}

/** 12345678 -> "₹1,23,456.78" */
export function formatINR(paise) {
  const text = formatAmount(Math.abs(paise));
  return `${paise < 0 ? '-' : ''}₹${text}`;
}

/** "1250.5" -> "1,250.50", "0.125" -> "0.125". Unit prices keep a third decimal only if they have one. */
export function formatUnitPrice(value) {
  const scaled = parseScaled(value, 3);
  if (scaled === null) return '';
  const third = scaled % 10;
  return formatAmount((scaled - third) / 10) + (third || '');
}

/** 12345678 -> "123456.78", for CSV and other machine-read output */
export function toPlain(paise) {
  const abs = Math.abs(paise);
  return `${paise < 0 ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}
