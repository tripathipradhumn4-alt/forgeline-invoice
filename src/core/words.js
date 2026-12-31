const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const SCALES = [[1_00_00_000, 'Crore'], [1_00_000, 'Lakh'], [1_000, 'Thousand'], [100, 'Hundred']];

/** 123456 -> "One Lakh Twenty Three Thousand Four Hundred Fifty Six" */
export function numberInWords(n) {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('numberInWords needs a whole number, zero or above');
  if (n === 0) return 'Zero';
  const parts = [];
  let rest = n;
  for (const [size, name] of SCALES) {
    if (rest >= size) {
      parts.push(numberInWords(Math.floor(rest / size)), name);
      rest %= size;
    }
  }
  if (rest >= 20) parts.push(TENS[Math.floor(rest / 10)], ONES[rest % 10]);
  else parts.push(ONES[rest]);
  return parts.filter(Boolean).join(' ');
}

/** 12345650 -> "Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six and Fifty Paise Only" */
export function amountInWords(paise) {
  const rupees = Math.floor(paise / 100);
  const remainder = paise % 100;
  const tail = remainder ? ` and ${numberInWords(remainder)} Paise` : '';
  return `Rupees ${numberInWords(rupees)}${tail} Only`;
}
