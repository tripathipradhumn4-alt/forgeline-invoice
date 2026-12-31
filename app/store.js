import { computeInvoice, nextInvoiceNumber } from '../src/core/index.js';
import { addDays, today } from './dom.js';

const KEY = 'forgeline-invoice';
const VERSION = 1;

export const emptyDb = () => ({
  version: VERSION,
  business: { name: '', address: '', gstin: '', stateCode: '', phone: '', email: '', bank: '', terms: '', prefix: 'INV', dueDays: 30, turnoverAbove5Crore: false },
  customers: [],
  items: [],
  invoices: [],
  sample: false,
  backedUpAt: '',
  changesSinceBackup: 0,
});

/** False when the browser refuses storage, for example in some private windows. */
export let persistent = true;
let memory = emptyDb();

export function readDb() {
  if (!persistent) return memory;
  try {
    const text = localStorage.getItem(KEY);
    if (text) memory = { ...emptyDb(), ...JSON.parse(text) };
    else memory = emptyDb();
  } catch {
    persistent = false;
  }
  return memory;
}

/**
 * Changes the data. It is read again first, so a second open tab cannot
 * overwrite this one's work or hand out the same invoice number.
 */
export function updateDb(change, { countAsChange = true } = {}) {
  const db = structuredClone(readDb());
  const result = change(db);
  if (countAsChange) db.changesSinceBackup += 1;
  memory = db;
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    persistent = false;
  }
  return result;
}

export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export const findInvoice = (id) => readDb().invoices.find((invoice) => invoice.id === id);
export const isIssued = (invoice) => invoice.status === 'issued';
export const paidAmount = (invoice) => (invoice.payments ?? []).reduce((sum, p) => sum + p.amount, 0);
export const invoiceTotal = (invoice) => computeInvoice(invoice).totals.total;
export const balance = (invoice) => (isIssued(invoice) && !invoice.cancelledOn ? invoiceTotal(invoice) - paidAmount(invoice) : 0);

export function statusOf(invoice) {
  if (!isIssued(invoice)) return 'Draft';
  if (invoice.cancelledOn) return 'Cancelled';
  if (balance(invoice) <= 0) return 'Paid';
  if (invoice.dueDate && invoice.dueDate < today()) return 'Overdue';
  return paidAmount(invoice) > 0 ? 'Part paid' : 'Unpaid';
}

export function blankLine() {
  return { description: '', hsn: '', quantity: '1', unit: 'NOS', unitPrice: '', discountPercent: '', gstRate: '18' };
}

export function blankInvoice(business) {
  const date = today();
  return {
    id: newId(), status: 'draft', number: '', date, dueDate: addDays(date, business.dueDays),
    supplier: null, recipient: { name: '', address: '', gstin: '', stateCode: business.stateCode }, shipTo: '',
    placeOfSupply: business.stateCode, reverseCharge: false, lines: [blankLine()],
    poNumber: '', ewayBill: '', vehicle: '', notes: '', payments: [], cancelledOn: '', cancelReason: '',
  };
}

const text = (value, max = 2000) => (typeof value === 'string' || typeof value === 'number' ? String(value).slice(0, max) : '');
const list = (value) => (Array.isArray(value) ? value.filter((v) => v && typeof v === 'object') : []);
const pick = (source, keys) => Object.fromEntries(keys.map((key) => [key, text(source?.[key])]));
const PARTY = ['name', 'address', 'gstin', 'stateCode', 'phone', 'email'];

function cleanBusiness(raw) {
  return {
    ...pick(raw, [...PARTY, 'bank', 'terms', 'prefix']),
    dueDays: Math.min(365, Math.max(0, Math.trunc(Number(raw?.dueDays)) || 0)),
    turnoverAbove5Crore: raw?.turnoverAbove5Crore === true,
  };
}

/** Reads a backup file. Throws a plain-language Error if it is not one. Unknown fields are dropped. */
export function parseBackup(fileText) {
  let raw;
  try { raw = JSON.parse(fileText); } catch { throw new Error('This file is not a Forgeline Invoice backup.'); }
  if (raw?.app !== KEY || !raw.data) throw new Error('This file is not a Forgeline Invoice backup.');
  if (raw.data.version !== VERSION) throw new Error('This backup is from a different version of the app.');
  const { data } = raw;
  return {
    ...emptyDb(),
    business: cleanBusiness(data.business),
    customers: list(data.customers).map((c) => ({ id: text(c.id) || newId(), ...pick(c, PARTY) })),
    items: list(data.items).map((i) => ({ id: text(i.id) || newId(), ...pick(i, ['description', 'hsn', 'unit', 'unitPrice', 'gstRate']) })),
    invoices: list(data.invoices).map((v) => ({
      id: text(v.id) || newId(),
      status: v.status === 'issued' ? 'issued' : 'draft',
      ...pick(v, ['number', 'date', 'dueDate', 'shipTo', 'placeOfSupply', 'poNumber', 'ewayBill', 'vehicle', 'notes', 'cancelledOn', 'cancelReason']),
      supplier: v.supplier ? cleanBusiness(v.supplier) : null,
      recipient: pick(v.recipient, PARTY),
      reverseCharge: v.reverseCharge === true,
      lines: list(v.lines).map((l) => pick(l, Object.keys(blankLine()))),
      payments: list(v.payments).filter((p) => Number.isSafeInteger(p.amount) && p.amount > 0)
        .map((p) => ({ id: text(p.id) || newId(), amount: p.amount, ...pick(p, ['date', 'mode', 'reference']) })),
    })),
    sample: data.sample === true,
    backedUpAt: text(data.backedUpAt),
  };
}

export function makeBackup() {
  const db = readDb();
  return JSON.stringify({ app: KEY, savedAt: new Date().toISOString(), data: db }, null, 2);
}

/** Made-up data for trying the app. The GSTINs pass the check but use placeholder PANs. */
export function sampleDb() {
  const now = today();
  const business = {
    ...emptyDb().business, name: 'Sample Fabricators', address: 'Plot 14, Industrial Area\nLucknow 226012', gstin: '09AAAAA0000A1Z0', stateCode: '09',
    phone: '00000 00000', bank: 'Sample Bank, Lucknow\nA/c 0000000000\nIFSC SAMP0000000', terms: 'Goods once sold are not taken back.\nInterest at 18% a year on late payment.',
  };
  const kanpur = { id: newId(), name: 'Sample Agro Works', address: '22 Factory Road\nKanpur 208012', gstin: '09BBBBB0000B1ZR', stateCode: '09', phone: '', email: '' };
  const delhi = { id: newId(), name: 'Sample Motors', address: '5 Okhla Phase 2\nNew Delhi 110020', gstin: '07CCCCC0000C1ZM', stateCode: '07', phone: '', email: '' };
  const bracket = { id: newId(), description: 'MS mounting bracket, 6 mm', hsn: '7326', unit: 'NOS', unitPrice: '185.50', gstRate: '18' };
  const bolt = { id: newId(), description: 'Hex bolt M12 x 50, zinc plated', hsn: '7318', unit: 'NOS', unitPrice: '11.25', gstRate: '18' };
  const coating = { id: newId(), description: 'Powder coating job work', hsn: '9988', unit: 'KGS', unitPrice: '42', gstRate: '18' };
  const line = (item, quantity, discountPercent = '') => ({ ...blankLine(), description: item.description, hsn: item.hsn, unit: item.unit, unitPrice: item.unitPrice, gstRate: item.gstRate, quantity: String(quantity), discountPercent });
  const party = ({ id, ...rest }) => rest;
  const make = (customer, daysAgo, lines, extra) => {
    const date = addDays(now, -daysAgo);
    return { ...blankInvoice(business), date, dueDate: addDays(date, 30), recipient: party(customer), placeOfSupply: customer.stateCode, lines, ...extra };
  };
  const numbers = [];
  const issue = (invoice) => {
    const number = nextInvoiceNumber(numbers, business.prefix, invoice.date);
    numbers.push(number);
    return { ...invoice, status: 'issued', number, supplier: { ...business } };
  };
  return {
    ...emptyDb(), sample: true, business, customers: [kanpur, delhi], items: [bracket, bolt, coating],
    invoices: [
      issue(make(kanpur, 48, [line(bracket, 200, '5'), line(bolt, 800)], { poNumber: 'SAW-118', payments: [{ id: newId(), date: addDays(now, -20), amount: 25_000_00, mode: 'UPI', reference: '' }] })),
      issue(make(delhi, 12, [line(bracket, 350), line(coating, '62.5')], { poNumber: 'SM/4471', vehicle: 'UP32 XX 0000' })),
      make(delhi, 0, [line(bolt, 2500)], {}),
    ],
  };
}
