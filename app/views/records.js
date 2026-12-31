import { checkGstin, CURRENT_RATES, normaliseGstin, parseScaled, STATES, stateName, UNITS } from '../../src/core/index.js';
import { field, h, openDialog, select, setError, toast } from '../dom.js';
import { newId, updateDb } from '../store.js';

/** One screen for a saved list: customers and items differ only in the pieces passed in. */
function recordsView({ db, refresh }, { key, title, one, empty, line, form }) {
  async function edit(record) {
    const { body, read } = form(record ?? {});
    const ok = await openDialog({
      title: record ? `Edit ${one}` : `Add ${one}`, body, confirm: record ? 'Save changes' : `Add ${one}`,
      onConfirm: () => {
        const values = read();
        if (!values) return 'Fix the marked boxes.';
        updateDb((data) => {
          if (record) Object.assign(data[key].find((r) => r.id === record.id), values);
          else data[key].push({ id: newId(), ...values });
        });
        return '';
      },
    });
    if (ok) { toast(record ? 'Changes saved.' : `Added ${one}.`); refresh(); }
  }

  async function remove(record) {
    const ok = await openDialog({ title: `Delete this ${one}?`, body: h('p', {}, 'Invoices you have already made keep their own copy of the details.'), confirm: `Delete ${one}`, danger: true });
    if (!ok) return;
    updateDb((data) => { data[key] = data[key].filter((r) => r.id !== record.id); });
    refresh();
  }

  return h('section', {},
    h('header', { class: 'head' }, h('h1', {}, title), h('button', { type: 'button', class: 'button primary', onclick: () => edit() }, `Add ${one}`)),
    db[key].length ? h('ul', { class: 'records' }, db[key].map((record) => {
      const { name, detail } = line(record);
      return h('li', {}, h('div', {}, h('strong', {}, name), h('span', { class: 'hint' }, detail)),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'link', 'aria-label': `Edit ${name}`, onclick: () => edit(record) }, 'Edit'),
          h('button', { type: 'button', class: 'link', 'aria-label': `Delete ${name}`, onclick: () => remove(record) }, 'Delete')));
    })) : h('p', { class: 'empty' }, empty));
}

export const customersView = (context) => recordsView(context, {
  key: 'customers', title: 'Customers', one: 'customer',
  empty: 'No customers yet. Add one here, or issue an invoice and its customer is saved for next time.',
  line: (c) => ({ name: c.name, detail: [c.gstin || 'Not registered', stateName(c.stateCode)].filter(Boolean).join(', ') }),
  form: (c) => {
    const name = h('input', { value: c.name ?? '' });
    const state = select([['', 'Choose a state'], ...Object.entries(STATES).map(([code, text]) => [code, `${text} (${code})`])], c.stateCode);
    const gstin = h('input', {
      value: c.gstin ?? '', class: 'code', maxLength: 20, autocapitalize: 'characters', spellcheck: false,
      oninput: () => { const check = checkGstin(gstin.value); if (check.valid) state.value = check.stateCode; },
    });
    const address = h('textarea', { rows: 3, value: c.address ?? '' });
    const phone = h('input', { type: 'tel', value: c.phone ?? '' });
    const email = h('input', { type: 'email', value: c.email ?? '' });
    return {
      body: h('div', { class: 'grid' }, field('Name', name), field('GSTIN', gstin, { hint: 'Leave empty if they are not registered' }), field('Address', address), field('State', state), field('Phone', phone), field('Email', email)),
      read: () => {
        const check = checkGstin(gstin.value);
        const typed = normaliseGstin(gstin.value);
        setError(name, name.value.trim() ? '' : "Add the customer's name.");
        setError(gstin, typed && !check.valid ? check.reason : '');
        setError(state, check.valid && check.stateCode !== state.value ? `This GSTIN belongs to ${check.state}.` : '');
        if (!name.value.trim() || (typed && (!check.valid || check.stateCode !== state.value))) return null;
        return { name: name.value.trim(), gstin: typed, address: address.value.trim(), stateCode: state.value, phone: phone.value.trim(), email: email.value.trim() };
      },
    };
  },
});

export const itemsView = (context) => recordsView(context, {
  key: 'items', title: 'Items', one: 'item',
  empty: 'No items yet. Save the things you sell most, and their HSN code, price and GST fill in when you type the name on an invoice.',
  line: (i) => ({ name: i.description, detail: [i.hsn && `HSN ${i.hsn}`, i.unitPrice && `₹${i.unitPrice}${i.unit ? ` per ${i.unit}` : ''}`, `${Number(i.gstRate)}% GST`].filter(Boolean).join(', ') }),
  form: (i) => {
    const description = h('input', { value: i.description ?? '' });
    const hsn = h('input', { value: i.hsn ?? '', class: 'code', inputMode: 'numeric', maxLength: 8 });
    const unit = select([['', 'None (services)'], ...Object.entries(UNITS).map(([code, text]) => [code, `${code} ${text}`])], i.unit ?? 'NOS');
    const price = h('input', { value: i.unitPrice ?? '', inputMode: 'decimal' });
    const rates = [...new Set([...CURRENT_RATES, Number(i.gstRate ?? 18)])].sort((a, b) => a - b);
    const rate = select(rates.map((r) => [String(r), `${r}%`]), String(Number(i.gstRate ?? 18)));
    return {
      body: h('div', { class: 'grid' }, field('Description', description, { wide: true }), field('HSN or SAC', hsn), field('Unit', unit), field('Price per unit', price), field('GST', rate)),
      read: () => {
        const hsnOk = /^(\d{4}|\d{6}|\d{8})?$/.test(hsn.value.trim());
        const priceOk = !price.value.trim() || parseScaled(price.value, 3) !== null;
        setError(description, description.value.trim() ? '' : 'Describe the item.');
        setError(hsn, hsnOk ? '' : 'An HSN or SAC code has 4, 6 or 8 digits.');
        setError(price, priceOk ? '' : 'Enter a price, with up to 3 decimals.');
        if (!description.value.trim() || !hsnOk || !priceOk) return null;
        return { description: description.value.trim(), hsn: hsn.value.trim(), unit: unit.value, unitPrice: price.value.trim().replace(/,/g, ''), gstRate: rate.value };
      },
    };
  },
});
