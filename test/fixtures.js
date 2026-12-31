/** Made-up businesses. The GSTINs have valid check characters but placeholder PANs. */
export const invoice = (changes = {}) => ({
  number: 'INV/26-27/0001',
  date: '2026-12-31',
  supplier: { name: 'Sample Fabricators', address: 'Plot 1, Lucknow', gstin: '09AAAAA0000A1Z0', stateCode: '09' },
  recipient: { name: 'Sample Traders', address: 'Kanpur', gstin: '09BBBBB0000B1ZR', stateCode: '09' },
  placeOfSupply: '09',
  reverseCharge: false,
  lines: [{ description: 'MS bracket', hsn: '7326', quantity: '10', unit: 'NOS', unitPrice: '125.50', discountPercent: '', gstRate: '18' }],
  ...changes,
});

export const line = (changes = {}) => ({ ...invoice().lines[0], ...changes });
