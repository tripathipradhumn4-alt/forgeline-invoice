import { amountInWords, computeInvoice, formatAmount, formatINR, formatUnitPrice, isService, stateName, toPaise, toPlain } from '../../src/core/index.js';
import { field, h, openDialog, select, setError, showDate, toast, today } from '../dom.js';
import { balance, blankInvoice, findInvoice, isIssued, newId, paidAmount, statusOf, updateDb } from '../store.js';

/** Rule 48: three copies for goods, two for services. */
const GOODS_COPIES = ['Original for recipient', 'Duplicate for transporter', 'Triplicate for supplier'];
const SERVICE_COPIES = ['Original for recipient', 'Duplicate for supplier'];

export function invoiceView({ db, id, go, refresh }) {
  const invoice = findInvoice(id);
  if (!invoice || !isIssued(invoice)) {
    return h('section', {}, h('h1', {}, 'Invoice not found'), h('p', {}, h('a', { href: '#/' }, 'Back to invoices')));
  }
  const status = statusOf(invoice);
  const due = balance(invoice);
  const copies = invoice.lines.every((line) => isService(line.hsn)) ? SERVICE_COPIES : GOODS_COPIES;
  const sheets = copies.map((name, i) => sheet(invoice, name, i));
  sheets.forEach((el, i) => el.classList.toggle('skip-print', i > 0));

  function print() {
    const title = document.title;
    document.title = `${invoice.number.replaceAll('/', '-')} ${invoice.recipient.name}`.trim(); // becomes the PDF's file name
    window.print();
    document.title = title;
  }

  async function addPayment() {
    const amount = h('input', { value: toPlain(due), inputMode: 'decimal' });
    const date = h('input', { type: 'date', value: today() });
    const mode = select(['Bank transfer', 'UPI', 'Cheque', 'Cash'].map((m) => [m, m]), 'Bank transfer');
    const reference = h('input', { autocomplete: 'off' });
    const ok = await openDialog({
      title: 'Record a payment',
      body: h('div', { class: 'grid' }, field('Amount', amount), field('Date received', date), field('Paid by', mode), field('Reference', reference, { hint: 'UTR or cheque number' })),
      confirm: 'Record payment',
      onConfirm: () => {
        const paise = toPaise(amount.value);
        const problem = !paise ? 'Enter an amount above zero.' : paise > due ? `Only ${formatINR(due)} is left to collect.` : '';
        setError(amount, problem);
        if (problem) return 'The payment was not recorded.';
        if (!date.value) { setError(date, 'Enter the date.'); return 'The payment was not recorded.'; }
        updateDb((data) => data.invoices.find((v) => v.id === id).payments.push({ id: newId(), date: date.value, amount: paise, mode: mode.value, reference: reference.value.trim() }));
        return '';
      },
    });
    if (ok) { toast('Payment recorded.'); refresh(); }
  }

  async function removePayment(payment) {
    const ok = await openDialog({ title: 'Remove this payment?', body: h('p', {}, `${formatINR(payment.amount)} received on ${showDate(payment.date)}. The invoice goes back to being unpaid by that amount.`), confirm: 'Remove payment', danger: true });
    if (!ok) return;
    updateDb((data) => { const v = data.invoices.find((x) => x.id === id); v.payments = v.payments.filter((p) => p.id !== payment.id); });
    refresh();
  }

  async function cancel() {
    if (paidAmount(invoice)) { toast('Remove the recorded payments first.'); return; }
    const reason = h('input', { autocomplete: 'off' });
    const ok = await openDialog({
      title: `Cancel ${invoice.number}?`,
      body: [h('p', {}, 'Cancel only if the supply did not happen and this invoice is not in a return you have filed. Otherwise you need a credit note, which this app does not make yet.'),
        h('p', {}, 'The number stays used, so your series has no gap.'), field('Reason', reason)],
      confirm: 'Cancel invoice', dismiss: 'Keep invoice', danger: true,
      onConfirm: () => {
        if (!reason.value.trim()) { setError(reason, 'Say why, for your records.'); return ' '; }
        updateDb((data) => Object.assign(data.invoices.find((v) => v.id === id), { cancelledOn: today(), cancelReason: reason.value.trim() }));
        return '';
      },
    });
    if (ok) { toast(`${invoice.number} cancelled.`); refresh(); }
  }

  function duplicate() {
    const fresh = blankInvoice(db.business);
    const { recipient, shipTo, placeOfSupply, reverseCharge, lines, notes } = structuredClone(invoice);
    updateDb((data) => data.invoices.push({ ...fresh, recipient, shipTo, placeOfSupply, reverseCharge, lines, notes }), { countAsChange: false });
    go(`edit/${fresh.id}`);
  }

  return h('section', {},
    h('header', { class: 'head no-print' },
      h('div', {}, h('h1', {}, invoice.number, ' ', h('span', { class: `status ${status.toLowerCase().replace(' ', '-')}` }, status)),
        h('p', { class: 'summary' }, invoice.cancelledOn ? `Cancelled on ${showDate(invoice.cancelledOn)}: ${invoice.cancelReason}`
          : due > 0 ? [h('strong', {}, formatINR(due)), ` to collect, due ${showDate(invoice.dueDate)}`] : 'Paid in full.')),
      h('div', { class: 'actions' },
        h('button', { class: 'button primary', type: 'button', onclick: print }, 'Print or save PDF'),
        due > 0 && h('button', { class: 'button', type: 'button', onclick: addPayment }, 'Record payment'))),
    h('fieldset', { class: 'copies no-print' }, h('legend', {}, 'Copies to print'),
      copies.map((name, i) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: i === 0, onchange: (e) => sheets[i].classList.toggle('skip-print', !e.target.checked) }), name))),
    sheets,
    invoice.payments.length > 0 && h('div', { class: 'payments no-print' }, h('h2', {}, 'Payments'),
      h('ul', {}, invoice.payments.map((p) => h('li', {},
        h('span', {}, h('strong', {}, formatINR(p.amount)), ` by ${p.mode.toLowerCase().replace('upi', 'UPI')} on ${showDate(p.date)}${p.reference ? `, ref. ${p.reference}` : ''}`),
        h('button', { type: 'button', class: 'link', onclick: () => removePayment(p) }, 'Remove'))))),
    h('div', { class: 'actions foot no-print' },
      h('button', { type: 'button', class: 'button', onclick: duplicate }, 'Copy to a new invoice'),
      !invoice.cancelledOn && h('button', { type: 'button', class: 'button quiet', onclick: cancel }, 'Cancel invoice')));
}

function sheet(invoice, copyName, index) {
  const { supplier, recipient } = invoice;
  const result = computeInvoice(invoice);
  const { totals, interState } = result;
  const taxNames = interState ? ['IGST'] : ['CGST', result.stateTaxName];
  const taxOf = (row) => (interState ? [row.igst] : [row.cgst, row.sgst]);
  const share = (rate) => `${interState ? rate : rate / 2}%`;
  const hasDiscount = totals.discount > 0;
  const facts = [
    ['Date', showDate(invoice.date)], ['Payment due', showDate(invoice.dueDate)], ['PO number', invoice.poNumber],
    ['E-way bill', invoice.ewayBill], ['Vehicle', invoice.vehicle],
    ['Place of supply', `${stateName(invoice.placeOfSupply)} (${invoice.placeOfSupply})`],
    ['Reverse charge', invoice.reverseCharge ? 'Yes' : 'No'],
  ].filter(([, value]) => value);
  const num = (value, label) => h('td', { class: 'num', 'data-label': label }, value);

  return h('article', { class: `sheet copy-${index}`, 'aria-label': `${invoice.number}, ${copyName}` },
    invoice.cancelledOn && h('p', { class: 'void' }, 'Cancelled'),
    h('div', { class: 'sheet-top' },
      h('div', { class: 'letterhead' }, h('p', { class: 'firm' }, supplier.name), h('p', { class: 'pre' }, supplier.address),
        h('p', {}, `State: ${stateName(supplier.stateCode)} (${supplier.stateCode})`), h('p', {}, 'GSTIN ', h('strong', {}, supplier.gstin)),
        (supplier.phone || supplier.email) && h('p', {}, [supplier.phone, supplier.email].filter(Boolean).join(', '))),
      h('div', { class: 'doc-title' }, h('p', {}, 'Tax invoice'), h('span', { class: 'serial' }, invoice.number), h('span', { class: 'copy-name' }, copyName))),
    h('div', { class: 'parties' },
      h('div', {}, h('h3', {}, 'Bill to'), h('p', { class: 'party' }, recipient.name || 'Walk-in customer'), recipient.address && h('p', { class: 'pre' }, recipient.address),
        recipient.stateCode && h('p', {}, `State: ${stateName(recipient.stateCode)} (${recipient.stateCode})`),
        h('p', {}, recipient.gstin ? ['GSTIN ', h('strong', {}, recipient.gstin)] : 'Not registered under GST')),
      invoice.shipTo.trim() && h('div', {}, h('h3', {}, 'Deliver to'), h('p', { class: 'pre' }, invoice.shipTo)),
      h('dl', { class: 'facts' }, facts.map(([name, value]) => h('div', {}, h('dt', {}, name), h('dd', {}, value))))),
    h('table', { class: 'items' },
      h('thead', {}, h('tr', {}, [['No.'], ['Description'], ['HSN/SAC'], ['Quantity', 1], ['Rate', 1], hasDiscount && ['Discount', 1], ['Taxable value', 1], ['GST', 1], ['Amount', 1]]
        .filter(Boolean).map(([name, right]) => h('th', { scope: 'col', class: right ? 'num' : '' }, name)))),
      h('tbody', {}, invoice.lines.map((line, i) => {
        const row = result.lines[i];
        return h('tr', {}, h('td', { class: 'n' }, i + 1), h('td', { class: 'what' }, line.description), h('td', { 'data-label': 'HSN/SAC' }, line.hsn),
          num(`${line.quantity} ${line.unit}`.trim(), 'Quantity'), num(formatUnitPrice(line.unitPrice), 'Rate'), hasDiscount && num(row.discount ? `${line.discountPercent}%` : '', 'Discount'),
          num(formatAmount(row.taxable), 'Taxable value'), num(`${row.rate}%`, 'GST'), num(formatAmount(invoice.reverseCharge ? row.taxable : row.total), 'Amount'));
      }))),
    h('div', { class: 'sheet-end' },
      h('div', {},
        h('table', { class: 'tax' },
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'GST'), h('th', { scope: 'col', class: 'num' }, 'Taxable value'), taxNames.map((name) => h('th', { scope: 'col', class: 'num' }, name)))),
          h('tbody', {}, result.byRate.map((group) => h('tr', {}, h('td', {}, `${group.rate}%`), h('td', { class: 'num' }, formatAmount(group.taxable)),
            taxOf(group).map((amount) => h('td', { class: 'num' }, `${formatAmount(amount)} (${share(group.rate)})`)))))),
        invoice.reverseCharge && h('p', {}, h('strong', {}, 'Tax is payable by the recipient under reverse charge. It is not included in the total.')),
        invoice.notes.trim() && h('p', { class: 'pre' }, invoice.notes)),
      h('dl', { class: 'totals' },
        [['Taxable value', totals.taxable], ...(invoice.reverseCharge ? [] : taxNames.map((name, i) => [name, taxOf(totals)[i]])), ...(totals.roundOff ? [['Round off', totals.roundOff]] : [])]
          .map(([name, amount]) => h('div', {}, h('dt', {}, name), h('dd', {}, formatAmount(amount)))),
        h('div', { class: 'grand' }, h('dt', {}, 'Total'), h('dd', {}, formatINR(totals.total))))),
    h('p', { class: 'words' }, amountInWords(totals.total)),
    h('div', { class: 'sign-off' },
      supplier.bank.trim() && h('div', {}, h('h3', {}, 'Pay to'), h('p', { class: 'pre' }, supplier.bank)),
      supplier.terms.trim() && h('div', {}, h('h3', {}, 'Terms'), h('p', { class: 'pre' }, supplier.terms)),
      h('div', { class: 'signature' }, h('p', {}, `For ${supplier.name}`), h('p', { class: 'sign-line' }, 'Authorised signatory'))));
}
