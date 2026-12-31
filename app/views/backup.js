import { hsnSummaryCsv, salesRegisterCsv } from '../../src/core/index.js';
import { download, field, h, openDialog, showDate, toast, today } from '../dom.js';
import { isIssued, makeBackup, parseBackup, readDb, updateDb } from '../store.js';

const EXCEL_UTF8 = '\uFEFF';

export function backupView({ db, go, refresh }) {
  const months = [...new Set(db.invoices.filter(isIssued).map((v) => v.date.slice(0, 7)))].sort();
  const from = h('input', { type: 'date', value: months.length ? `${months.at(-1)}-01` : today() });
  const to = h('input', { type: 'date', value: today() });
  const chosen = () => readDb().invoices.filter((v) => isIssued(v) && v.date >= from.value && v.date <= to.value)
    .sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));
  const exportCsv = (name, make) => () => {
    const invoices = chosen();
    if (!invoices.length) { toast('No issued invoices between those dates.'); return; }
    download(`${name} ${from.value} to ${to.value}.csv`, EXCEL_UTF8 + make(invoices), 'text/csv;charset=utf-8');
  };

  function save() {
    updateDb((data) => { data.backedUpAt = today(); data.changesSinceBackup = 0; }, { countAsChange: false });
    download(`forgeline-invoice backup ${today()}.json`, makeBackup(), 'application/json');
    refresh();
  }

  const file = h('input', {
    type: 'file', accept: '.json,application/json',
    onchange: async () => {
      if (!file.files[0]) return;
      try {
        const restored = parseBackup(await file.files[0].text());
        const ok = await openDialog({
          title: 'Replace what is here with this backup?',
          body: h('p', {}, `The backup has ${restored.invoices.length} invoices, ${restored.customers.length} customers and ${restored.items.length} items. The ${readDb().invoices.length} invoices in this browser now will be removed.`),
          confirm: 'Restore backup', danger: true,
        });
        if (ok) { updateDb((data) => Object.assign(data, restored), { countAsChange: false }); toast('Backup restored.'); go(''); }
      } catch (error) { toast(error.message); }
      file.value = '';
    },
  });

  return h('section', {}, h('header', { class: 'head' }, h('h1', {}, 'Backup')),
    h('div', { class: 'panel' }, h('h2', {}, 'Keep a copy'),
      h('p', {}, 'Your invoices live only in this browser. Clearing browsing data deletes them, and some browsers clear sites you have not opened for a while. Download a backup often and keep it somewhere else.'),
      h('p', { class: 'hint' }, db.backedUpAt ? `Last backup on ${showDate(db.backedUpAt)}.` : 'No backup yet.'),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'button primary', onclick: save }, 'Download backup'))),
    h('div', { class: 'panel' }, h('h2', {}, 'Restore a backup'), field('Backup file', file, { hint: 'This replaces everything in the app' })),
    h('div', { class: 'panel' }, h('h2', {}, 'For your accountant'), h('p', {}, 'Spreadsheets of the invoices you issued between two dates.'),
      h('div', { class: 'grid' }, field('From', from), field('To', to)),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'button', onclick: exportCsv('Sales register', salesRegisterCsv) }, 'Download sales register'),
        h('button', { type: 'button', class: 'button', onclick: exportCsv('HSN summary', hsnSummaryCsv) }, 'Download HSN summary'))));
}
