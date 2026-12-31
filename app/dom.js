/** Small DOM helpers. Text is always set as text, never as HTML, so customer data cannot inject markup. */

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (key in el && key !== 'list' && key !== 'form') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

let nextId = 0;

/** A labelled control with room for an error message. */
export function field(label, control, { hint, wide } = {}) {
  control.id ||= `f${(nextId += 1)}`;
  const error = h('span', { class: 'field-error', id: `${control.id}-error` });
  control.setAttribute('aria-describedby', error.id);
  return h('div', { class: wide ? 'field wide' : 'field' },
    h('label', { htmlFor: control.id }, label), control, hint && h('span', { class: 'hint' }, hint), error);
}

export function setError(control, message = '') {
  const error = document.getElementById(`${control.id}-error`);
  if (error) error.textContent = message;
  if (message) control.setAttribute('aria-invalid', 'true');
  else control.removeAttribute('aria-invalid');
}

export function select(options, value, props = {}) {
  const el = h('select', props, options.map(([v, text]) => h('option', { value: v }, text)));
  el.value = value ?? '';
  return el;
}

let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4000);
}

/**
 * Opens a modal form. `onConfirm` may return an error message to keep it open.
 * Resolves to true once confirmed, false if dismissed.
 */
export function openDialog({ title, body, confirm, danger = false, dismiss = 'Go back', onConfirm = () => '' }) {
  return new Promise((resolve) => {
    let confirmed = false;
    const problem = h('p', { class: 'dialog-error', role: 'alert' });
    const dialog = h('dialog', { 'aria-label': title, onclose: () => { dialog.remove(); resolve(confirmed); } },
      h('form', {
        noValidate: true,
        onsubmit: (event) => {
          event.preventDefault();
          const message = onConfirm();
          problem.textContent = message || '';
          if (!message) { confirmed = true; dialog.close(); }
        },
      },
      h('h2', {}, title), body, problem,
      h('div', { class: 'actions' },
        h('button', { type: 'submit', class: danger ? 'button danger' : 'button primary' }, confirm),
        h('button', { type: 'button', class: 'button', onclick: () => dialog.close() }, dismiss))));
    document.body.append(dialog);
    dialog.showModal();
  });
}

export function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = h('a', { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function today() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

export function addDays(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + Number(days || 0))).toISOString().slice(0, 10);
}

/** "2026-12-31" -> "31 Dec 2026" */
export function showDate(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
}
