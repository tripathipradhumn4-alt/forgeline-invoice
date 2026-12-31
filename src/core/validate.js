import { checkGstin } from './gstin.js';
import { formatINR, parseScaled } from './money.js';
import { isIsoDate, isValidInvoiceNumber } from './numbering.js';
import { isStateCode, stateName } from './states.js';
import { computeInvoice, CURRENT_RATES } from './tax.js';

const blank = (value) => !String(value ?? '').trim();

/** Rule 46(e): from this taxable value, an unregistered buyer's details must be on the invoice. */
const UNREGISTERED_DETAILS_FROM = 50_000_00;

/** Unit quantity codes accepted on GST returns that small businesses commonly need. */
export const UNITS = Object.freeze({
  NOS: 'Numbers', PCS: 'Pieces', SET: 'Sets', PRS: 'Pairs', DOZ: 'Dozens', BOX: 'Box', PAC: 'Packs', BAG: 'Bags',
  BDL: 'Bundles', ROL: 'Rolls', KGS: 'Kilograms', GMS: 'Grams', QTL: 'Quintal', MTS: 'Metric tonnes', TON: 'Tonnes',
  MTR: 'Metres', CMS: 'Centimetres', SQM: 'Square metres', SQF: 'Square feet', CBM: 'Cubic metres', LTR: 'Litres',
  MLT: 'Millilitres', DRM: 'Drums', OTH: 'Others',
});

/** SAC codes for services all start with 99. */
export const isService = (hsn) => String(hsn ?? '').startsWith('99');

/**
 * Checks an invoice against the parts of Rule 46 that software can check.
 *
 * `errors` make the invoice incomplete or wrong. `warnings` are for a person to
 * decide on. Each has a `field` path such as "recipient.gstin" or "lines.0.hsn".
 *
 * @returns {{ errors: {field: string, message: string}[], warnings: {field: string, message: string}[] }}
 */
export function validateInvoice(invoice) {
  const errors = [];
  const warnings = [];
  const error = (field, message) => errors.push({ field, message });
  const warn = (field, message) => warnings.push({ field, message });

  const supplier = invoice.supplier ?? {};
  const recipient = invoice.recipient ?? {};
  const registered = !blank(recipient.gstin);
  const { totals } = computeInvoice(invoice);

  if (blank(supplier.name)) error('supplier.name', 'Add your business name.');
  if (blank(supplier.address)) error('supplier.address', 'Add your business address.');
  const own = checkGstin(supplier.gstin);
  if (!own.valid) error('supplier.gstin', blank(supplier.gstin) ? 'Add your GSTIN.' : own.reason);
  else if (supplier.stateCode !== own.stateCode) error('supplier.stateCode', `Your GSTIN belongs to ${own.state}.`);

  if (!isValidInvoiceNumber(invoice.number)) {
    error('number', 'An invoice number is 1 to 16 letters, digits, hyphens or slashes.');
  }
  if (!isIsoDate(invoice.date)) error('date', 'Enter the invoice date.');

  if (registered) {
    const theirs = checkGstin(recipient.gstin);
    if (blank(recipient.name)) error('recipient.name', "Add the customer's name.");
    if (blank(recipient.address)) error('recipient.address', "Add the customer's address.");
    if (!theirs.valid) error('recipient.gstin', theirs.reason);
    else if (recipient.stateCode !== theirs.stateCode) {
      error('recipient.stateCode', `This customer's GSTIN belongs to ${theirs.state}.`);
    }
    if (theirs.valid && theirs.gstin === own.gstin) error('recipient.gstin', 'The customer has the same GSTIN as you.');
  } else if (totals.taxable >= UNREGISTERED_DETAILS_FROM) {
    const why = `from a taxable value of ${formatINR(UNREGISTERED_DETAILS_FROM)}, even without a GSTIN`;
    if (blank(recipient.name)) error('recipient.name', `Add the customer's name. It is required ${why}.`);
    if (blank(recipient.address)) error('recipient.address', `Add the customer's address. It is required ${why}.`);
    if (!isStateCode(recipient.stateCode)) error('recipient.stateCode', `Choose the customer's state. It is required ${why}.`);
  }

  if (!isStateCode(invoice.placeOfSupply)) error('placeOfSupply', 'Choose the place of supply.');
  else if (isStateCode(recipient.stateCode) && invoice.placeOfSupply !== recipient.stateCode) {
    warn('placeOfSupply', `Place of supply is ${stateName(invoice.placeOfSupply)} but the customer is in ${stateName(recipient.stateCode)}. This decides which tax is charged, so check it.`);
  }

  const lines = invoice.lines ?? [];
  if (!lines.length) error('lines', 'Add at least one item.');
  const minimumHsn = supplier.turnoverAbove5Crore ? 6 : 4;
  const hsnRequired = supplier.turnoverAbove5Crore || registered;

  lines.forEach((line, i) => {
    const at = (name) => `lines.${i}.${name}`;
    if (blank(line.description)) error(at('description'), 'Describe the item.');

    const hsn = String(line.hsn ?? '').trim();
    if (!hsn) {
      if (hsnRequired) error(at('hsn'), `Add the HSN or SAC code, ${minimumHsn} digits or more.`);
    } else if (!/^(\d{4}|\d{6}|\d{8})$/.test(hsn)) {
      error(at('hsn'), 'An HSN or SAC code has 4, 6 or 8 digits.');
    } else if (hsn.length < minimumHsn) {
      error(at('hsn'), 'Above ₹5 crore turnover, use at least 6 digits.');
    }

    const quantity = parseScaled(line.quantity, 3);
    if (!quantity) error(at('quantity'), 'Enter a quantity above zero, with up to 3 decimals.');
    if (!isService(hsn) && !Object.hasOwn(UNITS, line.unit ?? '')) error(at('unit'), 'Choose a unit.');
    if (parseScaled(line.unitPrice, 3) === null) error(at('unitPrice'), 'Enter a price, with up to 3 decimals.');

    const discount = parseScaled(line.discountPercent || 0, 2);
    if (discount === null || discount > 100_00) error(at('discountPercent'), 'A discount is between 0 and 100 percent.');

    const rate = parseScaled(line.gstRate, 3);
    if (rate === null || rate > 100_000) error(at('gstRate'), 'Choose the GST rate.');
    else if (!CURRENT_RATES.includes(rate / 1000)) {
      warn(at('gstRate'), `${rate / 1000}% is not one of the main GST rates since September 2025. Check it before you issue this.`);
    }
  });

  if (lines.length && lines.every((line) => parseScaled(line.gstRate, 3) === 0)) {
    warn('lines', 'Every item is at 0%. If they are all exempt, the law asks for a bill of supply instead of a tax invoice.');
  }
  if (supplier.turnoverAbove5Crore && registered) {
    warn('supplier.turnoverAbove5Crore', 'Above ₹5 crore turnover, invoices to registered customers normally need an IRN and QR code from the e-invoice portal. This tool does not create those.');
  }

  return { errors, warnings };
}
