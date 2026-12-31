# Contributing

Thank you for helping. You do not need to write code: a clear report of an invoice that came out wrong is one of the most useful things you can send.

## Report a problem

Open an issue and say what you entered, what you got and what you expected. For a tax question, link to the rule or notification. **Do not post real customer details or real GSTINs.** `09AAAAA0000A1Z0` is a safe one to use in examples.

## Send a change

1. For anything bigger than a small fix, open an issue first so we can agree on the approach.
2. Fork the repository, create a branch and run `npm install`.
3. Make the change, and add a test if it touches `src/core`.
4. Run `npm test` and `npm run build`.
5. Open a pull request that says what changed and why.

## Ground rules for the code

- `src/core` has no dependencies and never touches the page, the network or the clock.
- Money is whole paise. Never use decimal numbers such as `0.1` for amounts.
- A change to a tax rule needs a link to its official source in the pull request.
- The app must never send data anywhere. Its security policy blocks all network requests, and that stays.
- Put text on the page through the `h()` helper in `app/dom.js`, never through `innerHTML`.

## Good places to start

- Credit notes and debit notes
- Bill of supply for exempt sales and composition dealers
- Hindi and other Indian languages
- A UPI QR code for payment
- Your logo on the invoice
- Export and SEZ invoices
