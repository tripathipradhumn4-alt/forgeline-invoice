/** Rule 46(b): up to 16 letters, digits, hyphens and slashes. */
export const isValidInvoiceNumber = (value) => /^[A-Za-z0-9/-]{1,16}$/.test(String(value ?? ''));

/** Four characters leaves room for "/26-27/" and a five-digit serial inside the 16 allowed. */
export const isValidPrefix = (value) => /^[A-Za-z0-9-]{1,4}$/.test(String(value ?? ''));

/** True for a real calendar date written as YYYY-MM-DD. */
export function isIsoDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ''));
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** "2026-12-31" -> "26-27". The Indian financial year runs from April to March. */
export function financialYear(isoDate) {
  if (!isIsoDate(isoDate)) throw new RangeError(`Not a YYYY-MM-DD date: ${isoDate}`);
  const [year, month] = isoDate.split('-').map(Number);
  const start = month >= 4 ? year : year - 1;
  const short = (y) => String(y % 100).padStart(2, '0');
  return `${short(start)}-${short(start + 1)}`;
}

/**
 * The next number in a series, for example "INV/26-27/0042". The serial starts
 * again at 1 each financial year. Pass every number already issued, cancelled
 * ones included, because a cancelled number must not be used twice.
 */
export function nextInvoiceNumber(issuedNumbers, prefix, isoDate) {
  if (!isValidPrefix(prefix)) throw new RangeError('A prefix is 1 to 4 letters, digits or hyphens');
  const series = `${prefix}/${financialYear(isoDate)}/`;
  let last = 0;
  for (const number of issuedNumbers) {
    if (!String(number).startsWith(series)) continue;
    const serial = String(number).slice(series.length);
    if (/^\d+$/.test(serial)) last = Math.max(last, Number(serial));
  }
  const number = series + String(last + 1).padStart(4, '0');
  if (!isValidInvoiceNumber(number)) throw new RangeError('This series is full. Start a new prefix.');
  return number;
}
