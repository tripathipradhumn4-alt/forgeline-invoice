import { checkGstin, financialYear, isValidPrefix, normaliseGstin, STATES } from '../../src/core/index.js';
import { field, h, select, setError, toast, today } from '../dom.js';
import { updateDb } from '../store.js';

export function businessView({ db, go, refresh }) {
  const b = db.business;
  const first = !b.gstin;
  const text = (key, props = {}) => h(props.rows ? 'textarea' : 'input', { value: b[key], ...props });
  const name = text('name', { autocomplete: 'organization' });
  const address = text('address', { rows: 3 });
  const state = select([['', 'Choose a state'], ...Object.entries(STATES).map(([code, label]) => [code, `${label} (${code})`])], b.stateCode);
  const gstin = text('gstin', {
    class: 'code', maxLength: 20, autocapitalize: 'characters', spellcheck: false,
    oninput: () => { const check = checkGstin(gstin.value); if (check.valid) state.value = check.stateCode; },
  });
  const phone = text('phone', { type: 'tel' });
  const email = text('email', { type: 'email' });
  const bank = text('bank', { rows: 3 });
  const terms = text('terms', { rows: 3 });
  const example = h('span', { class: 'serial' });
  const showExample = () => { example.textContent = isValidPrefix(prefix.value) ? `${prefix.value}/${financialYear(today())}/0001` : ''; };
  const prefix = text('prefix', { class: 'code', maxLength: 4, oninput: showExample });
  const dueDays = h('input', { type: 'number', min: 0, max: 365, value: b.dueDays });
  const turnover = h('input', { type: 'checkbox', checked: b.turnoverAbove5Crore });
  showExample();

  function save(event) {
    event.preventDefault();
    const check = checkGstin(gstin.value);
    const problems = [
      [name, name.value.trim() ? '' : 'Add your business name.'],
      [gstin, check.valid ? '' : check.reason],
      [address, address.value.trim() ? '' : 'Add your business address.'],
      [state, check.valid && check.stateCode !== state.value ? `Your GSTIN belongs to ${check.state}.` : ''],
      [prefix, isValidPrefix(prefix.value) ? '' : 'Use 1 to 4 letters, digits or hyphens.'],
    ];
    problems.forEach(([control, message]) => setError(control, message));
    const bad = problems.find(([, message]) => message);
    if (bad) { bad[0].focus(); return; }
    updateDb((data) => Object.assign(data.business, {
      name: name.value.trim(), address: address.value.trim(), gstin: normaliseGstin(gstin.value), stateCode: state.value, phone: phone.value.trim(),
      email: email.value.trim(), bank: bank.value.trim(), terms: terms.value.trim(), prefix: prefix.value,
      dueDays: Math.min(365, Math.max(0, Math.trunc(Number(dueDays.value)) || 0)), turnoverAbove5Crore: turnover.checked,
    }));
    navigator.storage?.persist?.(); // asks the browser not to clear this data when space runs low
    toast('Business details saved.');
    if (first) go(''); else refresh();
  }

  return h('section', {}, h('header', { class: 'head' }, h('h1', {}, first ? 'Add your business' : 'Business')),
    h('form', { class: 'panel', noValidate: true, onsubmit: save },
      h('div', { class: 'grid' }, field('Business name', name, { hint: 'As on your GST registration' }), field('GSTIN', gstin), field('Address', address), field('State', state), field('Phone', phone), field('Email', email)),
      h('h2', {}, 'On your invoices'),
      h('div', { class: 'grid' },
        field('Invoice number starts with', prefix, { hint: ['Your numbers will look like ', example] }), field('Days to pay', dueDays),
        field('Bank details', bank), field('Terms', terms)),
      h('label', { class: 'check' }, turnover, 'Our turnover has been above ₹5 crore in a year'),
      h('p', { class: 'hint' }, 'Above ₹5 crore, longer HSN codes are needed and most invoices to registered customers must go through the e-invoice portal, which this app does not do.'),
      h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'button primary' }, 'Save business details'))));
}
