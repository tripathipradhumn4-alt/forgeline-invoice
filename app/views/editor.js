import {
  amountInWords, checkGstin, computeInvoice, CURRENT_RATES, financialYear, formatINR, isIsoDate, nextInvoiceNumber,
  normaliseGstin, STATES, UNITS, validateInvoice,
} from '../../src/core/index.js';
import { addDays, field, h, openDialog, select, setError, showDate, toast } from '../dom.js';
import { blankInvoice, blankLine, findInvoice, isIssued, readDb, updateDb } from '../store.js';

const STATE_OPTIONS = [['', 'Choose a state'], ...Object.entries(STATES).map(([code, name]) => [code, `${name} (${code})`])];
const UNIT_OPTIONS = [['', 'None (services)'], ...Object.entries(UNITS).map(([code, name]) => [code, `${code} ${name}`])];

export function editorView({ db, id, go }) {
  const stored = id && findInvoice(id);
  if (id && (!stored || isIssued(stored))) {
    return h('section', {}, h('h1', {}, stored ? 'This invoice is already issued' : 'Draft not found'),
      h('p', {}, stored ? h('a', { href: `#/invoice/${id}` }, 'Open the invoice') : h('a', { href: '#/' }, 'Back to invoices')));
  }

  const { business } = db;
  const draft = stored ? structuredClone(stored) : blankInvoice(business);
  const controls = new Map(); // field path -> control, so messages land beside the right box
  let attempted = false;
  let placeChosen = Boolean(stored) && draft.placeOfSupply !== draft.recipient.stateCode;
  let dueChosen = Boolean(stored);

  const track = (path, control) => { controls.set(path, control); return control; };
  const input = (path, object, key, props = {}, after = () => {}) => track(path, h(props.rows ? 'textarea' : 'input', {
    value: object[key], autocomplete: 'off', ...props,
    oninput: (e) => { object[key] = e.target.value; after(e.target); changed(); },
  }));

  const issuedNumbers = (data) => data.invoices.filter(isIssued).map((v) => v.number);
  const complete = (data) => {
    const number = isIsoDate(draft.date) ? nextInvoiceNumber(issuedNumbers(data), data.business.prefix, draft.date) : '';
    return { ...draft, supplier: { ...data.business }, number };
  };

  // Saving
  const saved = h('span', { class: 'hint', role: 'status' }, stored ? 'Draft saved' : 'Not saved yet');
  function save() {
    updateDb((data) => {
      const at = data.invoices.findIndex((v) => v.id === draft.id);
      if (at < 0) data.invoices.push(structuredClone(draft));
      else if (!isIssued(data.invoices[at])) data.invoices[at] = structuredClone(draft);
    }, { countAsChange: false });
    saved.textContent = 'Draft saved';
    history.replaceState(null, '', `#/edit/${draft.id}`); // so that a reload comes back to this draft
  }

  // Outputs that follow the inputs
  const number = h('span', { class: 'serial' });
  const words = h('p', { class: 'words' });
  const totalsBox = h('dl', { class: 'totals' });
  const warningsBox = h('div', { class: 'warnings', role: 'status' });
  const linesBox = h('div', { class: 'edit-lines' });
  let lineAmounts = [];

  function changed() { refresh(); save(); }

  function refresh() {
    const full = complete(readDb());
    const result = computeInvoice(full);
    const { errors, warnings } = validateInvoice(full);
    number.textContent = full.number || 'Set the date first';

    lineAmounts.forEach((out, i) => { out.textContent = result.lines[i] ? formatINR(result.lines[i].taxable) : '₹ –'; });
    const { totals } = result;
    const rows = [['Taxable value', totals.taxable]];
    if (result.interState) rows.push(['IGST', totals.igst]);
    else rows.push(['CGST', totals.cgst], [result.stateTaxName, totals.sgst]);
    if (draft.reverseCharge) rows.push(['Less tax the customer pays directly', -totals.tax]);
    if (totals.roundOff) rows.push(['Round off', totals.roundOff]);
    totalsBox.replaceChildren(...rows.map(([name, amount]) => h('div', {}, h('dt', {}, name), h('dd', {}, formatINR(amount)))),
      h('div', { class: 'grand' }, h('dt', {}, 'Total'), h('dd', {}, formatINR(totals.total))));
    words.textContent = amountInWords(totals.total);

    const messages = new Map(errors.map((e) => [e.field, e.message]));
    for (const [path, control] of controls) {
      // Before the first attempt to issue, only complain about a GSTIN that has been typed in full.
      const early = path === 'recipient.gstin' && draft.recipient.gstin.length >= 15;
      setError(control, attempted || early ? messages.get(path) : '');
    }
    const loose = attempted ? errors.filter((e) => !controls.has(e.field)) : [];
    warningsBox.replaceChildren(
      ...loose.map((e) => h('p', { class: 'bad' }, e.message, e.field.startsWith('supplier.') && [' ', h('a', { href: '#/business' }, 'Edit business')])),
      ...warnings.map((w) => h('p', {}, w.message)));
    return errors;
  }

  // Customer
  const stateSelect = track('recipient.stateCode', select(STATE_OPTIONS, draft.recipient.stateCode, {
    onchange: (e) => { setState(e.target.value); changed(); },
  }));
  const placeSelect = track('placeOfSupply', select(STATE_OPTIONS, draft.placeOfSupply, {
    onchange: (e) => { draft.placeOfSupply = e.target.value; placeChosen = true; changed(); },
  }));
  function setState(code) {
    draft.recipient.stateCode = code;
    stateSelect.value = code;
    if (!placeChosen) { draft.placeOfSupply = code; placeSelect.value = code; }
  }
  const nameInput = input('recipient.name', draft.recipient, 'name');
  const gstinInput = input('recipient.gstin', draft.recipient, 'gstin', { class: 'code', maxLength: 20, autocapitalize: 'characters', spellcheck: false }, () => {
    draft.recipient.gstin = normaliseGstin(draft.recipient.gstin);
    const check = checkGstin(draft.recipient.gstin);
    if (check.valid) setState(check.stateCode);
  });
  const addressInput = input('recipient.address', draft.recipient, 'address', { rows: 3 });
  const customerSelect = select([['', db.customers.length ? 'Choose a saved customer' : 'No saved customers yet'], ...db.customers.map((c) => [c.id, c.name])], '', {
    onchange: (e) => {
      const customer = db.customers.find((c) => c.id === e.target.value);
      if (!customer) return;
      const { id: _, ...party } = customer;
      Object.assign(draft.recipient, party);
      nameInput.value = party.name; gstinInput.value = party.gstin; addressInput.value = party.address;
      placeChosen = false;
      setState(party.stateCode);
      changed();
    },
  });

  // Items
  const itemOptions = h('datalist', { id: 'saved-items' }, db.items.map((item) => h('option', { value: item.description })));
  function drawLines(focusLast) {
    for (const path of [...controls.keys()]) if (path.startsWith('lines.')) controls.delete(path);
    lineAmounts = draft.lines.map(() => h('output', { class: 'amount' }));
    linesBox.replaceChildren(...draft.lines.map((line, i) => {
      const at = (name) => `lines.${i}.${name}`;
      const hsn = input(at('hsn'), line, 'hsn', { inputMode: 'numeric', maxLength: 8, class: 'code' });
      const price = input(at('unitPrice'), line, 'unitPrice', { inputMode: 'decimal' });
      const unit = track(at('unit'), select(UNIT_OPTIONS, line.unit, { onchange: (e) => { line.unit = e.target.value; changed(); } }));
      const rates = [...new Set([...CURRENT_RATES, Number(line.gstRate || 0)])].sort((a, b) => a - b);
      const rate = track(at('gstRate'), select(rates.map((r) => [String(r), `${r}%`]), String(Number(line.gstRate || 0)), { onchange: (e) => { line.gstRate = e.target.value; changed(); } }));
      const description = input(at('description'), line, 'description', { list: 'saved-items' }, () => {
        const item = db.items.find((saved) => saved.description === line.description);
        if (!item) return;
        Object.assign(line, { hsn: item.hsn, unit: item.unit, unitPrice: item.unitPrice, gstRate: item.gstRate });
        hsn.value = line.hsn; unit.value = line.unit; price.value = line.unitPrice; rate.value = String(Number(line.gstRate));
      });
      return h('fieldset', { class: 'edit-line' },
        h('legend', {}, `Item ${i + 1}`),
        h('div', { class: 'grow' }, field('Description', description)),
        field('HSN or SAC', hsn),
        field('Quantity', input(at('quantity'), line, 'quantity', { inputMode: 'decimal' })),
        field('Unit', unit),
        field('Price per unit', price),
        field('Discount %', input(at('discountPercent'), line, 'discountPercent', { inputMode: 'decimal', placeholder: '0' })),
        field('GST', rate),
        h('div', { class: 'line-end' }, h('span', { class: 'hint' }, 'Taxable value'), lineAmounts[i]),
        draft.lines.length > 1 && h('button', {
          type: 'button', class: 'link remove', 'aria-label': `Remove item ${i + 1}`,
          onclick: () => { draft.lines.splice(i, 1); drawLines(); changed(); },
        }, 'Remove'));
    }));
    if (focusLast) controls.get(`lines.${draft.lines.length - 1}.description`).focus();
  }

  const dueInput = input('dueDate', draft, 'dueDate', { type: 'date' }, () => { dueChosen = true; });
  const dateInput = input('date', draft, 'date', { type: 'date' }, () => {
    if (!dueChosen && isIsoDate(draft.date)) { draft.dueDate = addDays(draft.date, business.dueDays); dueInput.value = draft.dueDate; }
  });

  async function issue() {
    attempted = true;
    const errors = refresh();
    if (errors.length) {
      const first = [...controls].find(([path]) => errors.some((e) => e.field === path));
      if (first) first[1].focus(); else warningsBox.scrollIntoView({ block: 'center' });
      toast(`${errors.length} ${errors.length === 1 ? 'thing needs' : 'things need'} fixing before you can issue this.`);
      return;
    }
    const full = complete(readDb());
    const { warnings } = validateInvoice(full);
    const sameYear = readDb().invoices.filter((v) => isIssued(v) && financialYear(v.date) === financialYear(full.date));
    const latest = sameYear.map((v) => v.date).sort().at(-1);
    if (latest && full.date < latest) warnings.push({ message: `You have already issued an invoice dated ${showDate(latest)}, so this one will be out of date order.` });
    const ok = await openDialog({
      title: `Issue ${full.number}?`,
      body: [h('p', {}, `${formatINR(computeInvoice(full).totals.total)} to ${full.recipient.name || 'a walk-in customer'}. An issued invoice cannot be edited.`),
        ...warnings.map((w) => h('p', { class: 'dialog-warning' }, w.message))],
      confirm: 'Issue invoice', dismiss: 'Keep editing',
    });
    if (!ok) return;
    const issuedNumber = updateDb((data) => {
      const final = { ...structuredClone(complete(data)), status: 'issued' };
      const at = data.invoices.findIndex((v) => v.id === draft.id);
      if (at < 0) data.invoices.push(final); else data.invoices[at] = final;
      if (final.recipient.name && !data.customers.some((c) => c.name === final.recipient.name && c.gstin === final.recipient.gstin)) {
        data.customers.push({ id: `${final.id}c`, phone: '', email: '', ...final.recipient });
      }
      return final.number;
    });
    toast(`${issuedNumber} issued.`);
    go(`invoice/${draft.id}`);
  }

  async function discard() {
    const ok = await openDialog({ title: 'Delete this draft?', body: h('p', {}, 'It has no invoice number yet, so nothing is left out of your series.'), confirm: 'Delete draft', danger: true });
    if (!ok) return;
    updateDb((data) => { data.invoices = data.invoices.filter((v) => v.id !== draft.id); });
    go('');
  }

  drawLines();
  const view = h('section', {},
    h('header', { class: 'head' }, h('div', {}, h('h1', {}, stored ? 'Edit draft' : 'New invoice'), saved),
      h('div', { class: 'actions' }, h('button', { class: 'button primary', type: 'button', onclick: issue }, 'Issue invoice'))),
    h('div', { class: 'sheet editor' },
      h('div', { class: 'sheet-top' },
        h('div', { class: 'letterhead' }, h('p', { class: 'firm' }, business.name), h('p', { class: 'pre' }, business.address), h('p', {}, `GSTIN ${business.gstin}`)),
        h('div', { class: 'doc-title' }, h('p', {}, 'Tax invoice'), number, h('span', { class: 'copy-name' }, 'Number is fixed when you issue'))),
      h('div', { class: 'grid dates' }, field('Invoice date', dateInput), field('Payment due', dueInput),
        field("Customer's PO number", input('poNumber', draft, 'poNumber')),
        field('E-way bill number', input('ewayBill', draft, 'ewayBill', { inputMode: 'numeric' })),
        field('Vehicle number', input('vehicle', draft, 'vehicle', { autocapitalize: 'characters' }))),
      h('h2', {}, 'Customer'),
      h('div', { class: 'grid' },
        db.customers.length > 0 && field('Saved customer', customerSelect, { wide: true }),
        field('Name', nameInput), field('GSTIN', gstinInput, { hint: 'Leave empty if they are not registered' }),
        field('Address', addressInput), field('Deliver to', input('shipTo', draft, 'shipTo', { rows: 3 }), { hint: 'Only if different from the address' }),
        field('State', stateSelect), field('Place of supply', placeSelect, { hint: 'Decides between CGST with SGST and IGST' })),
      h('h2', {}, 'Items'), itemOptions, linesBox,
      h('button', { type: 'button', class: 'button add-line', onclick: () => { draft.lines.push(blankLine()); drawLines(true); changed(); } }, 'Add an item'),
      h('div', { class: 'sheet-end' },
        h('div', {}, field('Note on the invoice', input('notes', draft, 'notes', { rows: 3 })),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: draft.reverseCharge, onchange: (e) => { draft.reverseCharge = e.target.checked; changed(); } }),
            'Tax is payable by the customer under reverse charge')),
        h('div', {}, totalsBox, words)),
      warningsBox),
    h('div', { class: 'actions foot' }, h('button', { class: 'button primary', type: 'button', onclick: issue }, 'Issue invoice'),
      h('button', { class: 'button quiet', type: 'button', onclick: discard }, 'Delete draft')));
  queueMicrotask(refresh);
  return view;
}
