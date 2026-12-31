import { formatINR } from '../../src/core/index.js';
import { h, showDate } from '../dom.js';
import { balance, invoiceTotal, statusOf } from '../store.js';

const FILTERS = ['All', 'Draft', 'Unpaid', 'Overdue', 'Paid', 'Cancelled'];
const matches = (filter, status) => filter === 'All' || filter === status || (filter === 'Unpaid' && ['Part paid', 'Overdue'].includes(status));

let filter = 'All';
let query = '';

export function listView({ db }) {
  const rows = db.invoices.map((invoice) => ({ invoice, status: statusOf(invoice), due: balance(invoice), total: invoiceTotal(invoice) }))
    .sort((a, b) => b.invoice.date.localeCompare(a.invoice.date) || b.invoice.number.localeCompare(a.invoice.number));
  const sum = (list) => list.reduce((total, row) => total + row.due, 0);
  const open = rows.filter((row) => row.due > 0);
  const overdue = open.filter((row) => row.status === 'Overdue');

  const body = h('div');
  const draw = () => {
    const words = query.trim().toLowerCase();
    const shown = rows.filter(({ invoice, status }) => matches(filter, status)
      && `${invoice.number} ${invoice.recipient.name} ${invoice.recipient.gstin} ${invoice.poNumber}`.toLowerCase().includes(words));
    body.replaceChildren(shown.length ? table(shown) : h('p', { class: 'empty' },
      rows.length ? 'No invoices match. Try another filter or search.' : 'No invoices yet. Your first one will appear here.'));
  };
  draw();

  return h('section', {},
    h('header', { class: 'head' },
      h('div', {}, h('h1', {}, 'Invoices'),
        h('p', { class: 'summary' }, open.length
          ? [h('strong', {}, formatINR(sum(open))), ` to collect on ${open.length} ${open.length === 1 ? 'invoice' : 'invoices'}`,
            overdue.length ? [', ', h('strong', { class: 'late' }, `${formatINR(sum(overdue))} overdue`)] : '']
          : 'Nothing to collect right now.')),
      h('a', { class: 'button primary', href: '#/new' }, 'New invoice')),
    rows.length > 0 && h('div', { class: 'filters' },
      h('input', { type: 'search', value: query, placeholder: 'Number, customer, GSTIN or PO', 'aria-label': 'Search invoices', oninput: (e) => { query = e.target.value; draw(); } }),
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by status' }, FILTERS.map((name) => h('button', {
        type: 'button', 'aria-pressed': String(name === filter),
        onclick: (e) => {
          filter = name;
          for (const chip of e.target.parentNode.children) chip.setAttribute('aria-pressed', String(chip === e.target));
          draw();
        },
      }, name)))),
    body);
}

function table(rows) {
  return h('table', { class: 'list' },
    h('thead', {}, h('tr', {}, ['Invoice', 'Date', 'Customer', 'Status', 'Total', 'To collect'].map((name, i) => h('th', { scope: 'col', class: i > 3 ? 'num' : '' }, name)))),
    h('tbody', {}, rows.map(({ invoice, status, due, total }) => h('tr', {},
      h('td', { class: 'id' }, h('a', { href: `#/${status === 'Draft' ? 'edit' : 'invoice'}/${invoice.id}` }, invoice.number || 'Draft')),
      h('td', { class: 'date' }, showDate(invoice.date)),
      h('td', { class: 'who' }, invoice.recipient.name || 'No customer yet'),
      h('td', { class: 'state' }, h('span', { class: `status ${status.toLowerCase().replace(' ', '-')}` }, status)),
      h('td', { class: 'num total' }, formatINR(total)),
      h('td', { class: 'num due' }, due > 0 ? formatINR(due) : '')))));
}
