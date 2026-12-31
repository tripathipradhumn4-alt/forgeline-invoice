import { h } from '../dom.js';
import { sampleDb, updateDb } from '../store.js';

export function startView({ refresh }) {
  return h('section', { class: 'start' },
    h('h1', {}, 'Make GST invoices on your own device'),
    h('p', {}, 'Add your business once, then fill in invoices the way you fill a bill book. Tax, totals and numbering are worked out for you.'),
    h('div', { class: 'actions' },
      h('a', { class: 'button primary', href: '#/business' }, 'Add your business'),
      h('button', {
        class: 'button',
        onclick: () => { updateDb((db) => Object.assign(db, sampleDb()), { countAsChange: false }); refresh(); },
      }, 'Try it with sample data')),
    h('p', { class: 'hint' }, 'Moving from another device? ', h('a', { href: '#/backup' }, 'Restore a backup')));
}
