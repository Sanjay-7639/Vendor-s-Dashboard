/**
 * Unified IFSC Code Rectification, Verification, and Caching Service
 *
 * - Normalizes formatting and rectifies common RBI IFSC typos:
 *   - 5th character letter 'O' -> digit '0' (e.g. IDIBOPLB001 -> IDIB0PLB001)
 *   - Transposed bank prefixes (e.g. CNBR -> CNRB for Canara Bank)
 * - Fast in-memory cache + mcu-service (800ms timeout) + Razorpay IFSC API (3500ms timeout)
 * - Offline bank-prefix fallback so temporary Razorpay timeouts do not block valid IFSCs
 */

const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const PREFIX_CORRECTIONS = {
  CNBR: 'CNRB', // Canara Bank common transposition
  SBNI: 'SBIN',
  ICCI: 'ICIC',
  HDFG: 'HDFC',
};

const BANK_PREFIX_NAMES = {
  SBIN: 'State Bank of India',
  IOBA: 'Indian Overseas Bank',
  CNRB: 'Canara Bank',
  IDIB: 'Indian Bank',
  ICIC: 'ICICI Bank',
  KVBL: 'Karur Vysya Bank',
  TMBL: 'Tamilnad Mercantile Bank',
  UBIN: 'Union Bank of India',
  HDFC: 'HDFC Bank',
  UTIB: 'Axis Bank',
  BARB: 'Bank of Baroda',
  PUNB: 'Punjab National Bank',
  CBIN: 'Central Bank of India',
  BKID: 'Bank of India',
  MAHB: 'Bank of Maharashtra',
  INDB: 'IndusInd Bank',
  KKBK: 'Kotak Mahindra Bank',
  YESB: 'Yes Bank',
  FDRL: 'Federal Bank',
  CIUB: 'City Union Bank',
};

// Pre-seeded verified regional branches + runtime lookup cache
const ifscCache = new Map([
  ['SBIN0005581', { valid: true, ifsc: 'SBIN0005581', bank: 'State Bank of India', branch: 'VEERAGANUR', district: '', state: '' }],
  ['SBIN0012803', { valid: true, ifsc: 'SBIN0012803', bank: 'State Bank of India', branch: 'KRISHNAPURAM', district: 'PERAMBALUR', state: 'TAMIL NADU' }],
  ['IOBA0000970', { valid: true, ifsc: 'IOBA0000970', bank: 'Indian Overseas Bank', branch: 'POOLAMBADI', district: '', state: '' }],
  ['CNRB0001302', { valid: true, ifsc: 'CNRB0001302', bank: 'Canara Bank', branch: 'THEDAVUR', district: 'THEDAVUR', state: 'TAMIL NADU' }],
  ['ICIC0006049', { valid: true, ifsc: 'ICIC0006049', bank: 'ICICI Bank', branch: 'SALEMATTUR', district: 'SALEM', state: 'TAMIL NADU' }],
  ['IDIB000A193', { valid: true, ifsc: 'IDIB000A193', bank: 'Indian Bank', branch: 'AMMAMPALAYAM', district: 'SALEM', state: 'TAMIL NADU' }],
  ['IDIB000P161', { valid: true, ifsc: 'IDIB000P161', bank: 'Indian Bank', branch: 'PERAMBALUR', district: 'PERAMBALUR', state: 'TAMIL NADU' }],
  ['IDIB0PLB001', { valid: true, ifsc: 'IDIB0PLB001', bank: 'Pallavan Grama Bank', branch: 'Pallavan Grama Bank IMPS', district: '', state: '' }],
  ['TMBL0000060', { valid: true, ifsc: 'TMBL0000060', bank: 'Tamilnad Mercantile Bank', branch: 'KANNANKURICHI', district: '', state: '' }],
  ['KVBL0001712', { valid: true, ifsc: 'KVBL0001712', bank: 'Karur Vysya Bank', branch: 'DEVIYAKURICHI', district: '', state: '' }],
  ['KVBL0001270', { valid: true, ifsc: 'KVBL0001270', bank: 'Karur Vysya Bank', branch: 'COIMBATORE GANAPATHY', district: 'COIMBATORE', state: 'TAMIL NADU' }],
  ['UBIN0929948', { valid: true, ifsc: 'UBIN0929948', bank: 'Union Bank of India', branch: 'THALUTHALAI', district: 'VEPPANTHATTAI', state: 'TAMIL NADU' }],
]);

/**
 * Clean and rectify common IFSC typos.
 */
function rectifyIfscCode(rawIfsc) {
  const original = (rawIfsc || '').toString().trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!original) {
    return { original: '', rectified: '', wasRectified: false, reason: '' };
  }

  let code = original;
  const reasons = [];

  if (code.length === 11) {
    const prefix = code.slice(0, 4);
    if (PREFIX_CORRECTIONS[prefix]) {
      code = PREFIX_CORRECTIONS[prefix] + code.slice(4);
      reasons.push(`prefix ${prefix}->${PREFIX_CORRECTIONS[prefix]}`);
    }
    if (code[4] === 'O') {
      code = code.slice(0, 4) + '0' + code.slice(5);
      reasons.push('5th character O->0');
    }
  }

  return {
    original,
    rectified: code,
    wasRectified: code !== original,
    reason: reasons.join(', '),
  };
}

/**
 * Expand abbreviated bank labels (e.g. "IOB", "SBI", "CANARA") cleanly.
 */
function normalizeBankLabel(rawBank, resolvedIfsc = '') {
  const ifscPrefix = (resolvedIfsc || '').slice(0, 4).toUpperCase();
  const clean = (rawBank || '').toString().trim().toUpperCase();
  if (ifscPrefix && BANK_PREFIX_NAMES[ifscPrefix] && (!clean || ['IOB', 'SBI', 'CANARA', 'ICIC', 'ICICI', 'INDIAN BANK', 'TAMIL', 'KVB', 'TMB', 'UNION', 'VERIFIED BANK', 'N/A', 'PENDING'].includes(clean))) {
    return BANK_PREFIX_NAMES[ifscPrefix];
  }
  if (!rawBank || clean === 'N/A' || clean === 'PENDING' || clean === 'VERIFIED BANK') {
    return (ifscPrefix && BANK_PREFIX_NAMES[ifscPrefix]) || '';
  }
  return rawBank.toString().trim();
}

/**
 * Verify and resolve full bank/branch details for an IFSC code.
 */
async function lookupIfsc(rawIfsc) {
  const { original, rectified, wasRectified, reason } = rectifyIfscCode(rawIfsc);
  if (!rectified || !IFSC_REGEX.test(rectified)) {
    return {
      valid: false,
      statusCode: 400,
      ifsc: rectified || original,
      rectifiedFrom: wasRectified ? original : null,
      message: 'Invalid IFSC Code format. IFSC must be 11 characters (e.g. SBIN0005943).',
    };
  }

  const cached = ifscCache.get(rectified);
  if (cached && cached.district) {
    return {
      ...cached,
      rectifiedFrom: wasRectified ? original : null,
      rectificationNote: wasRectified ? reason : null,
    };
  }

  // 1. Try local Spring Boot microservice (short 800ms timeout)
  try {
    const mcuRes = await fetch(`http://localhost:8080/api/bank/ifsc/${rectified}`, {
      signal: AbortSignal.timeout(800),
    });
    if (mcuRes.ok) {
      const data = await mcuRes.json();
      if (data && data.valid) {
        const out = {
          valid: true,
          ifsc: rectified,
          bank: data.bank || '',
          branch: data.branch || '',
          district: data.district || '',
          state: data.state || '',
        };
        ifscCache.set(rectified, out);
        return {
          ...out,
          rectifiedFrom: wasRectified ? original : null,
          rectificationNote: wasRectified ? reason : null,
        };
      }
    }
  } catch (_) {}

  // 2. Try Razorpay IFSC API (3500ms timeout)
  try {
    const response = await fetch(`https://ifsc.razorpay.com/${rectified}`, {
      signal: AbortSignal.timeout(3500),
    });
    if (response.ok) {
      const data = await response.json();
      const out = {
        valid: true,
        ifsc: rectified,
        bank: data.BANK || BANK_PREFIX_NAMES[rectified.slice(0, 4)] || '',
        branch: data.BRANCH || '',
        district: data.DISTRICT || '',
        state: data.STATE || '',
      };
      ifscCache.set(rectified, out);
      return {
        ...out,
        rectifiedFrom: wasRectified ? original : null,
        rectificationNote: wasRectified ? reason : null,
      };
    }
    if (response.status === 404) {
      return {
        valid: false,
        statusCode: 404,
        ifsc: rectified,
        rectifiedFrom: wasRectified ? original : null,
        message: 'Invalid IFSC Code or branch not found.',
      };
    }
  } catch (_) {
    // Network offline or Razorpay timeout -> fall back to cached / prefix match below
  }

  if (cached) {
    return {
      ...cached,
      rectifiedFrom: wasRectified ? original : null,
      rectificationNote: wasRectified ? reason : null,
    };
  }

  const prefixBank = BANK_PREFIX_NAMES[rectified.slice(0, 4)];
  if (prefixBank) {
    return {
      valid: true,
      offlineFallback: true,
      ifsc: rectified,
      bank: prefixBank,
      branch: '',
      district: '',
      state: '',
      rectifiedFrom: wasRectified ? original : null,
      rectificationNote: wasRectified ? reason : null,
    };
  }

  return {
    valid: false,
    statusCode: 503,
    ifsc: rectified,
    rectifiedFrom: wasRectified ? original : null,
    message: 'IFSC verification service temporarily unavailable. Please check the code or try again.',
  };
}

module.exports = {
  IFSC_REGEX,
  BANK_PREFIX_NAMES,
  rectifyIfscCode,
  normalizeBankLabel,
  lookupIfsc,
};
