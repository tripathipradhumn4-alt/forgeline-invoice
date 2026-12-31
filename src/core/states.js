/** GST state and union territory codes, as used in the first two digits of a GSTIN. */
export const STATES = Object.freeze({
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory',
});

/**
 * Territories that levy UTGST. Delhi, Puducherry and Jammu and Kashmir have
 * their own legislatures and levy SGST, so they are not in this list.
 */
const UTGST_CODES = new Set(['04', '26', '31', '35', '38', '97']);

export const isStateCode = (code) => Object.hasOwn(STATES, String(code));
export const stateName = (code) => (isStateCode(code) ? STATES[code] : '');

/** The name of the state-side tax in a given state: "SGST" or "UTGST". */
export const stateTaxName = (code) => (UTGST_CODES.has(code) ? 'UTGST' : 'SGST');
