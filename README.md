# Forgeline Invoice

GST tax invoices for small Indian manufacturers and traders. It comes in two parts:

- **An offline web app.** One HTML file. Open it, add your business, and make invoices. There is no account and no server, and your data never leaves your device.
- **A JavaScript library** with no dependencies, for developers who need GSTIN checks, tax calculation and invoice validation in their own software.

![A tax invoice in the app, laid out like a page from a printed bill book](docs/invoice.png)

## Use the app

1. Download `forgeline-invoice.html` from the [latest release](https://github.com/tripathipradhumn4-alt/forgeline-invoice/releases/latest).
2. Double-click it. It opens in your browser.
3. Choose **Try it with sample data**, or **Add your business** to start for real.

**Your invoices are stored only in that browser.** Clearing browsing data deletes them. Use **Backup** often and keep the file somewhere else.

### What it does

- Works out CGST with SGST (or UTGST), or IGST, from the place of supply
- Checks the GSTIN as you type, and fills in the state
- Numbers invoices in order for each financial year, such as `INV/26-27/0001`
- Checks the details required by Rule 46 of the CGST Rules before you can issue
- Locks an invoice once issued, and keeps the number if you cancel it
- Prints A4 copies for the recipient, transporter and supplier
- Tracks payments and what is overdue
- Exports a sales register and an HSN summary for your accountant

### What it does not do

Please read this before relying on it.

- **No e-invoicing.** If your turnover has crossed ₹5 crore in any year since 2017-18, invoices to registered customers normally need an IRN and QR code from the government portal. This app does not create those.
- **No exports or SEZ supplies.** These need different tax treatment and wording.
- **No bills of supply, credit notes or debit notes yet.** That rules out composition dealers and wholly exempt sales for now.
- **No cess and no TDS or TCS.**
- **No return filing.** The exports help you prepare returns, but nothing is sent to the GST portal.
- A valid GSTIN here means it is typed correctly. Only the [GST portal](https://www.gst.gov.in/) can tell you whether the registration is active.

This is software, not tax advice. Ask your accountant to look at your first few invoices.

## Use the library

```sh
npm install forgeline-invoice
```

```js
import { amountInWords, checkGstin, computeInvoice, formatINR, validateInvoice } from 'forgeline-invoice';

checkGstin('09AAAAA0000A1Z0');
// { valid: true, state: 'Uttar Pradesh', stateCode: '09', pan: 'AAAAA0000A', ... }

const invoice = {
  number: 'INV/26-27/0001',
  date: '2026-12-31',
  supplier: { name: 'Sample Fabricators', address: 'Lucknow', gstin: '09AAAAA0000A1Z0', stateCode: '09' },
  recipient: { name: 'Sample Motors', address: 'New Delhi', gstin: '07CCCCC0000C1ZM', stateCode: '07' },
  placeOfSupply: '07',
  lines: [{ description: 'MS bracket', hsn: '7326', quantity: '10', unit: 'NOS', unitPrice: '125.50', gstRate: '18' }],
};

const { interState, totals } = computeInvoice(invoice);
interState;                    // true, so IGST applies
formatINR(totals.igst);        // '₹225.90'
formatINR(totals.total);       // '₹1,481.00'
amountInWords(totals.total);   // 'Rupees One Thousand Four Hundred Eighty One Only'

validateInvoice(invoice);      // { errors: [], warnings: [] }
```

Amounts in results are whole numbers of paise, so `125050` means ₹1,250.50. Pass quantities and prices in as strings to keep them exact.

| Function | What it gives you |
| --- | --- |
| `checkGstin(text)` | Whether a GSTIN is well formed, why not if it isn't, and its state and PAN |
| `computeInvoice(invoice)` | Tax for each line, for each rate and for the whole invoice |
| `validateInvoice(invoice)` | `errors` to fix and `warnings` to consider, each tied to a field |
| `nextInvoiceNumber(issued, prefix, date)` | The next number in the financial year's series |
| `financialYear(date)` | `'26-27'` for any date from April 2026 to March 2027 |
| `amountInWords(paise)` | The total in words, using lakh and crore |
| `salesRegisterCsv(invoices)`, `hsnSummaryCsv(invoices)` | Spreadsheets for returns |

### How amounts are rounded

- Each line's tax is rounded to the nearest paisa, with half a paisa rounding up.
- CGST and SGST are each rounded on their own, so they are always equal.
- The invoice total is rounded to the nearest rupee and the difference is shown. Pass `roundOff: false` to turn this off.

## Work on it

You need Node.js 20 or newer.

```sh
npm install
npm test          # library tests
npm start         # the app at http://localhost:5173/app/
npm run build     # packs the app into dist/index.html
```

The library is in `src/core`. The app is in `app`, in plain JavaScript with no framework. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to help.

## Rules it follows

- [Rule 46, CGST Rules](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter6/rule46_v1.00.html): what a tax invoice must contain
- Rule 48, CGST Rules: how many copies, and what each is marked
- Notification 78/2020 – Central Tax: how many HSN digits to show

Last checked in December 2026. If a rule has changed, please [open an issue](https://github.com/tripathipradhumn4-alt/forgeline-invoice/issues) with a link to the notification.

## Licence

[MIT](LICENSE). Use it, change it and sell with it, at your own risk.
