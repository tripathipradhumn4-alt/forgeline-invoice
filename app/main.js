import { h, openDialog } from './dom.js';
import { emptyDb, persistent, readDb, updateDb } from './store.js';
import { customersView, itemsView } from './views/records.js';
import { editorView } from './views/editor.js';
import { invoiceView } from './views/invoice.js';
import { listView } from './views/list.js';
import { businessView } from './views/business.js';
import { backupView } from './views/backup.js';
import { startView } from './views/start.js';

const LINKS = [['', 'Invoices'], ['customers', 'Customers'], ['items', 'Items'], ['business', 'Business'], ['backup', 'Backup']];
const VIEWS = {
  '': listView, new: editorView, edit: editorView, invoice: invoiceView,
  customers: customersView, items: itemsView, business: businessView, backup: backupView,
};

export const go = (path) => { location.hash = `#/${path}`; };

function notices(db) {
  const box = document.getElementById('notices');
  box.replaceChildren();
  if (!persistent) {
    box.append(h('p', { class: 'notice bad' }, 'This browser is not saving data. Anything you enter is lost when you close this page. Open the app outside private browsing, or download a backup before you leave.'));
  }
  if (db.sample) {
    box.append(h('p', { class: 'notice' }, 'You are looking at sample data. ',
      h('button', {
        class: 'link',
        onclick: async () => {
          const ok = await openDialog({
            title: 'Clear the sample data?', body: h('p', {}, 'Everything in the app is removed so you can enter your own business. This includes anything you added while trying it.'),
            confirm: 'Clear sample data', danger: true,
          });
          if (ok) { updateDb((d) => Object.assign(d, emptyDb()), { countAsChange: false }); go(''); render(); }
        },
      }, 'Clear it and start with your own')));
  } else if (persistent && db.changesSinceBackup >= 20) {
    box.append(h('p', { class: 'notice' }, `${db.changesSinceBackup} changes since your last backup. `, h('a', { href: '#/backup' }, 'Download a backup')));
  }
}

function render() {
  const [route = '', id = ''] = location.hash.replace(/^#\/?/, '').split('/');
  const db = readDb();
  const main = document.getElementById('main');
  const ready = db.business.gstin || route === 'business' || route === 'backup';
  const view = ready ? VIEWS[route] ?? listView : startView;

  document.getElementById('nav-links').replaceChildren(...LINKS.map(([path, label]) => {
    const current = path === route || (path === '' && ['new', 'edit', 'invoice'].includes(route));
    return h('li', {}, h('a', { href: `#/${path}`, 'aria-current': current ? 'page' : null }, label));
  }));
  notices(db);
  document.title = 'Forgeline Invoice';
  main.className = `view-${route || 'list'}`;
  main.replaceChildren(view({ db, id, go, refresh: render }));
}

addEventListener('hashchange', () => { render(); scrollTo(0, 0); document.getElementById('main').focus({ preventScroll: true }); });
// Another tab changed the data. Leave an open editor alone; it reads fresh data when it saves.
addEventListener('storage', () => { if (!/^#\/(new|edit|business)/.test(location.hash)) render(); });
render();
