import { isStateCode, stateName } from './states.js';

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// 2-digit state, 10-character PAN, entity number, one letter or digit, check character.
const PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z][0-9A-Z][0-9A-Z]$/;

export const normaliseGstin = (value) => String(value ?? '').replace(/\s+/g, '').toUpperCase();

/** The 15th character of a GSTIN, worked out from the first 14 (Luhn mod 36). */
export function gstinCheckCharacter(first14) {
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const product = ALPHABET.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return ALPHABET[(36 - (sum % 36)) % 36];
}

/**
 * Checks a GSTIN's structure and check character. This catches typing mistakes.
 * It cannot tell you whether the registration exists or is active; only the GST
 * portal can.
 *
 * @returns {{ valid: boolean, reason: string, gstin: string, stateCode: string, state: string, pan: string }}
 */
export function checkGstin(value) {
  const gstin = normaliseGstin(value);
  const fail = (reason) => ({ valid: false, reason, gstin, stateCode: '', state: '', pan: '' });

  if (gstin.length !== 15) return fail(`A GSTIN has 15 characters; this has ${gstin.length}.`);
  if (!PATTERN.test(gstin)) return fail('This does not follow the GSTIN pattern, for example 09AAAAA0000A1Z0.');
  const stateCode = gstin.slice(0, 2);
  if (!isStateCode(stateCode)) return fail(`${stateCode} is not a GST state code in use.`);
  if (gstinCheckCharacter(gstin) !== gstin[14]) {
    return fail('The last character does not match the rest, so one of the characters is mistyped.');
  }
  return { valid: true, reason: '', gstin, stateCode, state: stateName(stateCode), pan: gstin.slice(2, 12) };
}

export const isValidGstin = (value) => checkGstin(value).valid;
