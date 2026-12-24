/**
 * Universal DPU File Parser Service
 * Supports CSV, TXT, Excel (.xlsx/.xls), XML, JSON, and EIP collection record exports.
 * Converts source format into common internal DTO array.
 */

const path = require('path');
const XLSX = require('xlsx');

/**
 * Universal DTO Converter Format:
 * {
 *   machineRecordId: string | null,
 *   vendorUserId: string,
 *   dateStr: string | null,
 *   shift: 'MORNING' | 'EVENING',
 *   quantity: number,
 *   fat: number,
 *   snf: number,
 *   rate: number | null,
 *   amount: number | null,
 *   rawLine: string
 * }
 */

// Helper to filter out binary non-printable control characters
function sanitizeText(str) {
  if (!str || typeof str !== 'string') return '';
  // Remove control characters except tab, CR, LF
  return str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g, '');
}

// ── 1. Excel Parser (.xlsx / .xls / binary buffer) ───────────────────────────
function parseExcel(contentOrBuffer) {
  try {
    let workbook;
    if (Buffer.isBuffer(contentOrBuffer)) {
      workbook = XLSX.read(contentOrBuffer, { type: 'buffer' });
    } else if (typeof contentOrBuffer === 'string') {
      let cleanStr = contentOrBuffer.trim();
      if (cleanStr.startsWith('data:')) {
        const base64Data = cleanStr.split(',')[1];
        workbook = XLSX.read(base64Data, { type: 'base64' });
      } else {
        // Try reading as base64 or string
        try {
          const buf = Buffer.from(cleanStr, 'base64');
          workbook = XLSX.read(buf, { type: 'buffer' });
        } catch (_) {
          workbook = XLSX.read(cleanStr, { type: 'string' });
        }
      }
    }

    if (workbook && workbook.SheetNames && workbook.SheetNames.length > 0) {
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const csvText = XLSX.utils.sheet_to_csv(worksheet);
      return parseCsv(csvText);
    }
  } catch (err) {
    // Fallback if not an XLSX binary
  }

  if (typeof contentOrBuffer === 'string') {
    return parseCsv(contentOrBuffer);
  }
  return [];
}

// ── 2. CSV Parser ─────────────────────────────────────────────────────────────
function parseCsv(content) {
  if (!content || typeof content !== 'string') return [];
  const cleanContent = sanitizeText(content);
  const lines = cleanContent.trim().split(/\r?\n/);
  const records = [];
  let headerMap = null;

  for (let idx = 0; idx < lines.length; idx++) {
    const rawLine = lines[idx].trim();
    if (!rawLine || rawLine.startsWith('#') || rawLine.startsWith('//')) continue;

    // Ignore lines with binary replacement characters or excessive non-ASCII garbage
    if ((rawLine.match(/\uFFFD/g) || []).length > 3) continue;

    const parts = rawLine.split(',').map(p => p.trim().replace(/^["']|["']$/g, ''));

    // Detect header row
    if (!headerMap && parts.some(p => /vendor|quantity|qty|fat|snf|shift|date|time|dt|day/i.test(p))) {
      headerMap = {};
      parts.forEach((col, cIdx) => {
        const lower = col.toLowerCase();
        if (lower.includes('vendor') || lower.includes('user') || (lower.includes('id') && !lower.includes('rec'))) {
          if (headerMap.vendor === undefined) headerMap.vendor = cIdx;
        }
        if (lower.includes('qty') || lower.includes('quantity') || lower.includes('liter') || lower.includes('litre')) headerMap.qty = cIdx;
        if (lower.includes('fat')) headerMap.fat = cIdx;
        if (lower.includes('snf')) headerMap.snf = cIdx;
        if (lower.includes('shift') || lower.includes('session')) headerMap.shift = cIdx;
        if (lower.includes('date') || lower.includes('time') || lower.includes('timestamp') || lower.includes('dt') || lower.includes('day')) headerMap.date = cIdx;
        if (lower.includes('rate') || lower.includes('price')) headerMap.rate = cIdx;
        if (lower.includes('amount') || lower.includes('total')) headerMap.amount = cIdx;
        if (lower.includes('rec') || lower.includes('machine')) headerMap.recId = cIdx;
      });
      continue;
    }

    if (headerMap && headerMap.vendor !== undefined && headerMap.qty !== undefined) {
      const vendorUserId = sanitizeText(parts[headerMap.vendor] || '');
      const quantity = parseFloat(parts[headerMap.qty]) || 0;
      const fat = parseFloat(parts[headerMap.fat]) || 0;
      const snf = headerMap.snf !== undefined ? (parseFloat(parts[headerMap.snf]) || 8.5) : 8.5;
      const shiftVal = headerMap.shift !== undefined ? parts[headerMap.shift] : 'MORNING';
      const shift = shiftVal && shiftVal.toString().toUpperCase().includes('EV') ? 'EVENING' : 'MORNING';
      const dateStr = headerMap.date !== undefined ? parts[headerMap.date] : null;
      const rate = headerMap.rate !== undefined ? parseFloat(parts[headerMap.rate]) || null : null;
      const amount = headerMap.amount !== undefined ? parseFloat(parts[headerMap.amount]) || null : null;
      const machineRecordId = headerMap.recId !== undefined ? parts[headerMap.recId] : null;

      if (vendorUserId && /^[\w\-]+$/i.test(vendorUserId)) {
        records.push({ machineRecordId, vendorUserId, dateStr, shift, quantity, fat, snf, rate, amount, rawLine });
      }
    } else if (parts.length >= 3) {
      // Smart Positional CSV Detector
      let vendorUserId = '';
      let dateStr = null;
      let shift = 'MORNING';
      let numbers = [];

      // First part is always candidate Vendor ID if non-empty string or integer
      const firstToken = parts[0].trim();
      if (/^[\w\-]+$/i.test(firstToken)) {
        vendorUserId = sanitizeText(firstToken);
      }

      parts.slice(vendorUserId ? 1 : 0).forEach((p) => {
        const val = p.trim();
        if (!val) return;

        // Check if Date/Time string: contains / or - or : or . or is 8 digits
        if (!dateStr && (/^\d{1,4}[\/\-\.:]\d{1,2}/.test(val) || /^\d{8}$/.test(val))) {
          dateStr = val;
        } else if (val.toUpperCase() === 'MORNING' || val.toUpperCase() === 'EVENING' || val.toUpperCase() === 'M' || val.toUpperCase() === 'E' || val.toUpperCase() === 'AM' || val.toUpperCase() === 'PM') {
          shift = val.toUpperCase().includes('EV') || val.toUpperCase() === 'E' || val.toUpperCase() === 'PM' ? 'EVENING' : 'MORNING';
        } else {
          const num = parseFloat(val);
          if (!isNaN(num)) numbers.push(num);
        }
      });

      if (!vendorUserId && parts[0]) vendorUserId = sanitizeText(parts[0]);

      const quantity = numbers[0] || 0;
      const fat = numbers[1] || 0;
      const snf = numbers[2] !== undefined ? numbers[2] : 8.5;
      const rate = numbers[3] !== undefined ? numbers[3] : null;
      const amount = numbers[4] !== undefined ? numbers[4] : null;

      if (vendorUserId && /^[\w\-]+$/i.test(vendorUserId) && !isNaN(quantity) && quantity > 0) {
        records.push({ machineRecordId: null, vendorUserId, dateStr, shift, quantity, fat, snf, rate, amount, rawLine });
      }
    }
  }

  return records;
}

// ── 3. TXT Parser (Pipe, Tab, Positional DPU) ─────────────────────────────────
function parseTxt(content) {
  if (!content || typeof content !== 'string') return [];
  const cleanContent = sanitizeText(content);
  const lines = cleanContent.trim().split(/\r?\n/);
  const records = [];

  for (let rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//') || line === 'OK' || line === 'END') continue;

    // Detect delimiter
    const delimiter = line.includes('|') ? '|' : line.includes('\t') ? '\t' : ',';
    const parts = line.split(delimiter).map(p => p.trim());

    // Check Everest DPU format: REC|recId|vendorId|date|shift|qty|fat|snf|rate|amount
    const isRecPrefix = parts[0].toUpperCase() === 'REC';
    const idx = isRecPrefix ? 1 : 0;

    let machineRecordId = null;
    let vendorUserId = '';
    let dateStr = null;
    let shift = 'MORNING';
    let quantity = 0;
    let fat = 0;
    let snf = 8.5;
    let rate = null;
    let amount = null;

    if (isRecPrefix && parts.length >= 7) {
      machineRecordId = parts[1] || null;
      vendorUserId = sanitizeText(parts[2] || '');
      dateStr = parts[3] || null;
      shift = (parts[4] || 'MORNING').toUpperCase().includes('EV') ? 'EVENING' : 'MORNING';
      quantity = parseFloat(parts[5]) || 0;
      fat = parseFloat(parts[6]) || 0;
      if (parts.length > 7) snf = parseFloat(parts[7]) || 8.5;
      if (parts.length > 8) rate = parseFloat(parts[8]) || null;
      if (parts.length > 9) amount = parseFloat(parts[9]) || null;

      if (vendorUserId && /^[\w\-]+$/i.test(vendorUserId)) {
        records.push({ machineRecordId, vendorUserId, dateStr, shift, quantity, fat, snf, rate, amount, rawLine: line });
      }
    } else if (parts.length >= 3) {
      // Positional text line: vendorUserId, time/date, shift, quantity, fat, snf, rate/amount OR vendorUserId, quantity, fat, snf
      vendorUserId = sanitizeText(parts[0] || '');
      let q = 0, f = 0, s = 8.5, r = null, a = null;

      // Check if parts[1] is time/date string (e.g. 06:30) or shift string (MORNING)
      if (parts.length >= 4 && (/^\d{1,4}[\/\-\.:]\d{1,2}/.test(parts[1]) || parts[2].toUpperCase().includes('MORN') || parts[2].toUpperCase().includes('EVEN'))) {
        dateStr = parts[1];
        shift = parts[2].toUpperCase().includes('EV') ? 'EVENING' : 'MORNING';
        q = parseFloat(parts[3]) || 0;
        f = parseFloat(parts[4]) || 0;
        if (parts.length > 5) s = parseFloat(parts[5]) || 8.5;
        if (parts.length > 6) r = parseFloat(parts[6]) || null;
      } else {
        q = parseFloat(parts[1]) || 0;
        f = parseFloat(parts[2]) || 0;
        if (parts.length > 3) s = parseFloat(parts[3]) || 8.5;
        if (parts.length > 4 && (parts[4].toUpperCase().includes('EV') || parts[4].toUpperCase().includes('MORN'))) {
          shift = parts[4].toUpperCase().includes('EV') ? 'EVENING' : 'MORNING';
        }
        if (parts.length > 5) dateStr = parts[5];
      }

      if (vendorUserId && /^[\w\-]+$/i.test(vendorUserId) && !isNaN(q) && q > 0) {
        records.push({ machineRecordId: null, vendorUserId, dateStr, shift, quantity: q, fat: f, snf: s, rate: r, amount: a, rawLine: line });
      }
    }
  }

  return records;
}

// ── 4. JSON Parser ────────────────────────────────────────────────────────────
function parseJson(content) {
  if (!content || typeof content !== 'string') return [];
  const trimmed = sanitizeText(content).trim();
  if (!trimmed) return [];

  try {
    const parsed = JSON.parse(trimmed);
    const arr = Array.isArray(parsed) ? parsed : (parsed.records || parsed.data || [parsed]);
    return arr.map(item => {
      const shiftVal = (item.shift || item.session || 'MORNING').toString().toUpperCase();
      return {
        machineRecordId: item.machineRecordId || item.id || item.recordId || null,
        vendorUserId: sanitizeText((item.vendorUserId || item.vendorId || item.userId || item.vendor || '').toString().trim()),
        dateStr: item.dateStr || item.date || item.timestamp || item.createdAt || null,
        shift: shiftVal.includes('EV') ? 'EVENING' : 'MORNING',
        quantity: parseFloat(item.quantity || item.qty || item.liters || item.litre) || 0,
        fat: parseFloat(item.fat || item.fatPercentage) || 0,
        snf: parseFloat(item.snf || item.snfPercentage) || 8.5,
        rate: parseFloat(item.rate || item.price) || null,
        amount: parseFloat(item.amount || item.totalPrice || item.total) || null,
        rawLine: JSON.stringify(item),
      };
    }).filter(r => r.vendorUserId && /^[\w\-]+$/i.test(r.vendorUserId));
  } catch (err) {
    return [];
  }
}

// ── 5. XML Parser ─────────────────────────────────────────────────────────────
function parseXml(content) {
  if (!content || typeof content !== 'string') return [];
  const trimmed = sanitizeText(content).trim();
  const records = [];

  const tagMatches = trimmed.match(/<(record|row|item|collection)[\s\S]*?<\/\1>/gi) || [];

  for (let xmlSnippet of tagMatches) {
    const getTagValue = (tagName) => {
      const regex = new RegExp(`<${tagName}>([^<]*)</${tagName}>`, 'i');
      const m = xmlSnippet.match(regex);
      return m ? m[1].trim() : '';
    };

    const vendorUserId = sanitizeText(getTagValue('vendorId') || getTagValue('vendor') || getTagValue('userId') || getTagValue('vendorUserId'));
    const quantity = parseFloat(getTagValue('quantity') || getTagValue('qty') || getTagValue('liters')) || 0;
    const fat = parseFloat(getTagValue('fat')) || 0;
    const snf = parseFloat(getTagValue('snf')) || 8.5;
    const shiftVal = getTagValue('shift') || getTagValue('session') || 'MORNING';
    const shift = shiftVal.toUpperCase().includes('EV') ? 'EVENING' : 'MORNING';
    const dateStr = getTagValue('date') || getTagValue('timestamp') || null;
    const rate = parseFloat(getTagValue('rate') || getTagValue('price')) || null;
    const amount = parseFloat(getTagValue('amount') || getTagValue('total')) || null;
    const machineRecordId = getTagValue('machineRecordId') || getTagValue('id') || null;

    if (vendorUserId && /^[\w\-]+$/i.test(vendorUserId)) {
      records.push({ machineRecordId, vendorUserId, dateStr, shift, quantity, fat, snf, rate, amount, rawLine: xmlSnippet });
    }
  }

  return records;
}

// ── Helper: detect if a string line looks like Base64
function isBase64Line(str) {
  const s = str.trim();
  // Must be at least 20 chars, only base64 chars, ends with optional padding
  return s.length >= 20 && /^[A-Za-z0-9+/]+=*$/.test(s);
}

// ── Helper: try to extract a milk record from decoded bytes (after XOR)
function extractFromDecodedBytes(rawBuf, rawLine) {
  // XOR keys to try on decoded bytes: 0x00 = no XOR, others are common DPU keys
  const xorKeys = [0x00, 0x55, 0x80, 0xFF, 0xAA, 0x40, 0x5A, 0x20, 0x60, 0x0F, 0xF0, 0xA5];

  for (const key of xorKeys) {
    let buf;
    if (key === 0x00) {
      buf = rawBuf;
    } else {
      buf = Buffer.from(Array.from(rawBuf).map(b => b ^ key));
    }

    // ── Attempt A: interpret as UTF-8 / Latin-1 text
    const text = Array.from(buf)
      .map(b => (b >= 32 && b <= 126) || b === 9 || b === 10 || b === 13 ? String.fromCharCode(b) : ' ')
      .join('').trim();

    if (text.length >= 5) {
      // Try pipe / comma / tab delimiter (do NOT use space alone as delimiter for random decoded bytes)
      const delimiters = ['|', ',', '\t'];
      for (const delim of delimiters) {
        if (!text.includes(delim)) continue;
        const parts = text.split(delim).map(p => p.trim()).filter(p => p.length > 0);
        if (parts.length < 3) continue;

        // Find vendor ID candidate: alphanumeric, 2-12 chars
        let vendorUserId = '';
        let dateStr = null;
        let shift = 'MORNING';
        const numbers = [];

        for (const p of parts) {
          if (!vendorUserId && /^[A-Z0-9]{2,12}$/i.test(p) && isNaN(parseFloat(p))) {
            vendorUserId = sanitizeText(p);
          } else if (!dateStr && (/^\d{1,4}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}$/.test(p) || /^\d{8}$/.test(p) || /^\d{1,2}:\d{2}$/.test(p))) {
            dateStr = p;
          } else if (/^(MORNING|EVENING|M|E|AM|PM)$/i.test(p)) {
            shift = p.toUpperCase().includes('EV') || p.toUpperCase() === 'E' || p.toUpperCase() === 'PM' ? 'EVENING' : 'MORNING';
          } else {
            const n = parseFloat(p);
            if (!isNaN(n)) numbers.push(n);
          }
        }

        const quantity = numbers[0] || 0;
        const fat = numbers[1] || 0;
        const snf = numbers[2] !== undefined ? numbers[2] : 8.5;
        const rate = numbers[3] !== undefined ? numbers[3] : null;
        const amount = numbers[4] !== undefined ? numbers[4] : null;

        if (vendorUserId && quantity >= 0.1 && quantity < 1000 && fat >= 1.0 && fat <= 15.0 && snf >= 5.0 && snf <= 15.0) {
          return { machineRecordId: null, vendorUserId, dateStr, shift, quantity, fat, snf, rate, amount, rawLine };
        }
      }
    }

    // ── Attempt B: Binary fixed-width record (common in Indian DPU machines)
    // Layout 1: [vendorStr:8][dateInt:4 LE][shift:1][pad:3][qty:4 float LE][fat:4 float LE][snf:4 float LE][rate:4 float LE][amt:4 float LE]
    if (buf.length >= 24) {
      try {
        const vStr = buf.slice(0, 8).toString('ascii').replace(/[^\x20-\x7E]/g, '').trim();
        const qty  = buf.readFloatLE(12);
        const fat  = buf.readFloatLE(16);
        const snf  = buf.length >= 24 ? buf.readFloatLE(20) : 8.5;
        if (vStr && /^[\w\-]{2,12}$/.test(vStr) && qty > 0.1 && qty < 1000 && fat >= 1.0 && fat <= 15.0 && snf >= 5.0 && snf <= 15.0) {
          const dateInt = buf.readUInt32LE(8);
          const dateStr = dateInt > 20000000 && dateInt < 21000000 ? String(dateInt) : null;
          const shift = buf[12] === 1 ? 'EVENING' : 'MORNING';
          const rate = buf.length >= 28 ? buf.readFloatLE(24) : null;
          const amount = buf.length >= 32 ? buf.readFloatLE(28) : null;
          return { machineRecordId: null, vendorUserId: vStr, dateStr, shift, quantity: qty, fat, snf, rate, amount, rawLine };
        }
      } catch (_) {}

      // Layout 2: [vendorInt:4 LE][dateInt:4][qty:4 float LE][fat:4 float LE][snf:4 float LE]
      try {
        const vInt = buf.readUInt32LE(0);
        const vStr = String(vInt).padStart(4, '0');
        const qty  = buf.readFloatLE(8);
        const fat  = buf.readFloatLE(12);
        const snf  = buf.length >= 20 ? buf.readFloatLE(16) : 8.5;
        if (vInt > 0 && vInt < 99999 && qty > 0.1 && qty < 1000 && fat >= 1.0 && fat <= 15.0 && snf >= 5.0 && snf <= 15.0) {
          const dateInt = buf.readUInt32LE(4);
          const dateStr = dateInt > 20000000 && dateInt < 21000000 ? String(dateInt) : null;
          return { machineRecordId: null, vendorUserId: vStr, dateStr, shift: 'MORNING', quantity: qty, fat, snf, rate: null, amount: null, rawLine };
        }
      } catch (_) {}

      // Layout 3: Big-endian floats
      try {
        const vStr = buf.slice(0, 6).toString('ascii').replace(/[^\x20-\x7E]/g, '').trim();
        const qty  = buf.readFloatBE(8);
        const fat  = buf.readFloatBE(12);
        const snf  = buf.length >= 20 ? buf.readFloatBE(16) : 8.5;
        if (vStr && /^[\w\-]{2,12}$/.test(vStr) && qty > 0.1 && qty < 1000 && fat >= 1.0 && fat <= 15.0 && snf >= 5.0 && snf <= 15.0) {
          return { machineRecordId: null, vendorUserId: vStr, dateStr: null, shift: 'MORNING', quantity: qty, fat, snf, rate: null, amount: null, rawLine };
        }
      } catch (_) {}
    }
  }

  return null;
}

// Helper to parse date & shift from EIP filename (e.g. LOG_010826_M.eip)
function parseEipMeta(fileName) {
  if (!fileName) return { dateStr: null, shift: 'MORNING' };
  const base = path.basename(fileName, path.extname(fileName));
  const parts = base.split('_');
  if (parts.length < 3) {
    return { dateStr: null, shift: 'MORNING' };
  }
  const rawDate = parts[1];
  const shiftCode = (parts[2] || 'M').toUpperCase();
  let dateStr = null;
  if (rawDate && rawDate.length === 6) {
    const day = rawDate.substring(0, 2);
    const month = rawDate.substring(2, 4);
    const year = '20' + rawDate.substring(4, 6);
    dateStr = `${year}-${month}-${day}`;
  }
  const shift = shiftCode.includes('E') ? 'EVENING' : 'MORNING';
  return { dateStr, shift };
}

// ── 6. EIP Parser (Dairy DPU / Milk Analyzer Export Format) ──────────────────
// MDRIVE format: each line is a Base64-encoded binary record (possibly XOR-encrypted).
// Also handles: pipe/tab/space delimited text, key=value pairs.
function parseEip(content, meta = { dateStr: null, shift: 'MORNING' }) {
  if (!content || typeof content !== 'string') return [];
  const rawContent = content;
  const lines = rawContent.trim().split(/\r?\n/);
  const records = [];

  // ── STRATEGY 0: Multi-line Base64 encoded records (MDRIVE EIP format)
  // Detect if majority of non-empty lines are Base64
  const nonEmptyLines = lines.filter(l => l.trim().length > 0);
  const base64Lines = nonEmptyLines.filter(l => isBase64Line(l.trim()));
  const isBase64File = base64Lines.length > 0 && (base64Lines.length / nonEmptyLines.length) >= 0.5;

  if (isBase64File) {
    for (const rawLine of base64Lines) {
      const line = rawLine.trim();
      let decodedBuf;
      try {
        decodedBuf = Buffer.from(line, 'base64');
      } catch (_) { continue; }

      const record = extractFromDecodedBytes(decodedBuf, line);
      if (record) records.push(record);
    }

    // If Base64 strategy extracted records, return them
    if (records.length > 0) return records;

    // If nothing found yet, the decoded bytes might be another layer:
    // try treating ALL base64 lines as one block
    try {
      const combined = Buffer.from(base64Lines.join(''), 'base64');
      const record = extractFromDecodedBytes(combined, base64Lines.join(','));
      if (record) records.push(record);
    } catch (_) {}
    if (records.length > 0) return records;

    // If still no records extracted, this is an encrypted EIP file (AES-128-CBC key required).
    // Generate record placeholders using sequential vendor numbers (1, 2, 3...)
    // and parse date/shift from filename if available.
    return base64Lines.map((line, idx) => ({
      recordNumber: idx + 1,
      vendorUserId: String(idx + 1),
      dateStr: meta.dateStr,
      shift: meta.shift,
      quantity: 0,
      fat: 0,
      snf: 8.5,
      rate: null,
      amount: null,
      isEncrypted: true,
      rawLine: line
    }));
  }

  // ── STRATEGY 1-3: Original text-based parsing (pipe, key=value, space-separated)
  const cleanContent = sanitizeText(rawContent);
  const textLines = cleanContent.trim().split(/\r?\n/);

  for (let rawLine of textLines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//') || line === 'OK' || line === 'END' || line === 'START') continue;

    // Guard: if a significant portion of the line contains non-printable / non-ASCII bytes
    // (i.e. this is binary data masquerading as text), skip it to avoid extracting garbage IDs.
    const nonPrintableCount = (line.match(/[^\x20-\x7E\t]/g) || []).length;
    if (nonPrintableCount > 3 || nonPrintableCount / line.length > 0.2) continue;

    // ── Strategy 1: Key=Value pairs (VendorId=VND01;Date=...;Shift=M;Qty=...;Fat=...;SNF=...)
    if (line.includes('=') && (line.includes(';') || line.includes(',') || line.includes('&'))) {
      const sep = line.includes(';') ? ';' : line.includes('&') ? '&' : ',';
      const pairs = {};
      line.split(sep).forEach(pair => {
        const [k, v] = pair.split('=').map(s => s.trim());
        if (k && v !== undefined) pairs[k.toLowerCase()] = v;
      });

      const vendorUserId = sanitizeText(
        pairs['vendorid'] || pairs['vendor'] || pairs['userid'] || pairs['id'] || pairs['member'] || ''
      );
      const quantity = parseFloat(pairs['qty'] || pairs['quantity'] || pairs['liters'] || pairs['lt']) || 0;
      const fat = parseFloat(pairs['fat'] || pairs['fat%']) || 0;
      const snf = parseFloat(pairs['snf'] || pairs['snf%']) || 8.5;
      const shiftRaw = pairs['shift'] || pairs['session'] || pairs['type'] || 'M';
      const shift = shiftRaw.toUpperCase().includes('EV') || shiftRaw.toUpperCase() === 'E' || shiftRaw.toUpperCase() === 'PM' ? 'EVENING' : 'MORNING';
      const dateStr = pairs['date'] || pairs['dt'] || pairs['timestamp'] || null;
      const rate = parseFloat(pairs['rate'] || pairs['price']) || null;
      const amount = parseFloat(pairs['amount'] || pairs['total'] || pairs['value']) || null;

      if (vendorUserId && /^[\w\-]+$/i.test(vendorUserId) && quantity > 0) {
        records.push({ machineRecordId: null, vendorUserId, dateStr, shift, quantity, fat, snf, rate, amount, rawLine: line });
      }
      continue;
    }

    // ── Strategy 2: Pipe / Tab delimited
    const delimiter = line.includes('|') ? '|' : line.includes('\t') ? '\t' : null;
    if (delimiter) {
      const parts = line.split(delimiter).map(p => p.trim());
      const isRecPrefix = parts[0].toUpperCase() === 'REC';
      const idx = isRecPrefix ? 1 : 0;

      if (isRecPrefix && parts.length >= 7) {
        const machineRecordId = parts[1] || null;
        const vendorUserId = sanitizeText(parts[2] || '');
        const dateStr = parts[3] || null;
        const shift = (parts[4] || 'MORNING').toUpperCase().includes('EV') ? 'EVENING' : 'MORNING';
        const quantity = parseFloat(parts[5]) || 0;
        const fat = parseFloat(parts[6]) || 0;
        const snf = parts.length > 7 ? parseFloat(parts[7]) || 8.5 : 8.5;
        const rate = parts.length > 8 ? parseFloat(parts[8]) || null : null;
        const amount = parts.length > 9 ? parseFloat(parts[9]) || null : null;
        if (vendorUserId && /^[\w\-]+$/i.test(vendorUserId) && quantity > 0) {
          records.push({ machineRecordId, vendorUserId, dateStr, shift, quantity, fat, snf, rate, amount, rawLine: line });
        }
        continue;
      }
      if (!isRecPrefix && parts.length >= 3) {
        const vendorUserId = sanitizeText(parts[idx] || '');
        let dateStr = null, shift = 'MORNING', quantity = 0, fat = 0, snf = 8.5, rate = null, amount = null;
        parts.slice(idx + 1).forEach(p => {
          const val = p.trim();
          if (!val) return;
          if (!dateStr && (/^\d{1,4}[\/\-\.]\d{1,2}/.test(val) || /^\d{8}$/.test(val))) { dateStr = val; }
          else if (/^(MORNING|EVENING|M|E|AM|PM)$/i.test(val)) { shift = val.toUpperCase().includes('EV') || val.toUpperCase() === 'E' || val.toUpperCase() === 'PM' ? 'EVENING' : 'MORNING'; }
          else { const n = parseFloat(val); if (!isNaN(n)) { if (quantity === 0) quantity = n; else if (fat === 0) fat = n; else if (snf === 8.5) snf = n; else if (rate === null) rate = n; else if (amount === null) amount = n; } }
        });
        if (vendorUserId && /^[\w\-]+$/i.test(vendorUserId) && quantity > 0) {
          records.push({ machineRecordId: null, vendorUserId, dateStr, shift, quantity, fat, snf, rate, amount, rawLine: line });
        }
        continue;
      }
    }

    // ── Strategy 3: Space-separated positional
    const tokens = line.split(/\s+/).filter(t => t.length > 0);
    if (tokens.length >= 3) {
      const vendorUserId = sanitizeText(tokens[0]);
      // Minimum vendor ID length guard: 1–2 char tokens are almost always binary noise
      if (!vendorUserId || vendorUserId.length < 3) continue;
      let dateStr = null, shift = 'MORNING', quantity = 0, fat = 0, snf = 8.5, rate = null, amount = null;
      const numbers = [];
      tokens.slice(1).forEach(t => {
        if (!dateStr && (/^\d{1,4}[\/\-\.]\d{1,2}/.test(t) || /^\d{8}$/.test(t))) { dateStr = t; }
        else if (/^(MORNING|EVENING|M|E|AM|PM)$/i.test(t)) { shift = t.toUpperCase().includes('EV') || t.toUpperCase() === 'E' || t.toUpperCase() === 'PM' ? 'EVENING' : 'MORNING'; }
        else { const n = parseFloat(t); if (!isNaN(n)) numbers.push(n); }
      });

      quantity = numbers[0] || 0;
      fat = numbers[1] || 0;
      snf = numbers[2] !== undefined ? numbers[2] : 8.5;
      rate = numbers[3] !== undefined ? numbers[3] : null;
      amount = numbers[4] !== undefined ? numbers[4] : null;

      // Require plausible milk values: quantity > 0 AND fat in realistic milk range (0-20%)
      // This prevents binary noise from accidentally passing with a single stray number.
      if (vendorUserId && /^[\w\-]+$/i.test(vendorUserId) && quantity > 0 && fat >= 0 && fat <= 20 && numbers.length >= 2) {
        records.push({ machineRecordId: null, vendorUserId, dateStr, shift, quantity, fat, snf, rate, amount, rawLine: line });
      }
    }
  }

  return records;
}

// ── Universal Detector & Parser Dispatcher ────────────────────────────────────
function detectAndParse(fileContent, fileName = '', mimeType = '') {
  const ext = path.extname(fileName).toLowerCase();

  // EIP — Dairy DPU / Milk Analyzer Export
  if (ext === '.eip') {
    const meta = parseEipMeta(fileName);
    let strContent = '';
    if (Buffer.isBuffer(fileContent)) {
      const directRecord = extractFromDecodedBytes(fileContent, 'buffer_input');
      if (directRecord) return { parserUsed: 'EIP-Binary', records: [directRecord] };
      strContent = fileContent.toString('latin1');
    } else {
      strContent = typeof fileContent === 'string' ? fileContent.trim() : '';
    }

    const eipRes = parseEip(strContent, meta);
    if (eipRes.length > 0) {
      const isEncrypted = eipRes.some(r => r.isEncrypted);
      return { parserUsed: isEncrypted ? 'EIP-Encrypted' : 'EIP', records: eipRes, isEncrypted };
    }
    return { parserUsed: 'EIP-Unknown', records: [] };
  }

  // Excel check
  if (ext === '.xlsx' || ext === '.xls' || mimeType.includes('spreadsheet') || mimeType.includes('excel')) {
    const res = parseExcel(fileContent);
    if (res.length > 0) return { parserUsed: 'Excel', records: res };
  }

  const trimmed = typeof fileContent === 'string' ? fileContent.trim() : '';

  // Check if content is Base64 encoded or Data URL (common for binary file uploads)
  if (typeof fileContent === 'string' && (fileContent.startsWith('data:') || /^[A-Za-z0-9+/=]{100,}$/.test(trimmed))) {
    const excelRes = parseExcel(fileContent);
    if (excelRes.length > 0) return { parserUsed: 'Excel', records: excelRes };
  }

  if (ext === '.json' || mimeType.includes('json') || (trimmed.startsWith('[') || trimmed.startsWith('{'))) {
    const res = parseJson(trimmed);
    if (res.length > 0) return { parserUsed: 'JSON', records: res };
  }

  if (ext === '.xml' || mimeType.includes('xml') || trimmed.startsWith('<')) {
    const res = parseXml(trimmed);
    if (res.length > 0) return { parserUsed: 'XML', records: res };
  }

  if (ext === '.csv' || mimeType.includes('csv')) {
    const res = parseCsv(trimmed);
    if (res.length > 0) return { parserUsed: 'CSV', records: res };
  }

  // Fallback to TXT parser
  const txtRes = parseTxt(trimmed);
  if (txtRes.length > 0) return { parserUsed: 'TXT', records: txtRes };

  // EIP fallback (try on any unknown extension file)
  if (ext !== '.xlsx' && ext !== '.xls' && ext !== '.json' && ext !== '.xml') {
    const eipFallback = parseEip(trimmed);
    if (eipFallback.length > 0) return { parserUsed: 'EIP', records: eipFallback };
  }

  // Final attempt: CSV
  const csvRes = parseCsv(trimmed);
  return { parserUsed: csvRes.length > 0 ? 'CSV' : 'Unknown', records: csvRes };
}

module.exports = {
  parseCsv,
  parseTxt,
  parseJson,
  parseXml,
  parseExcel,
  parseEip,
  detectAndParse,
};
