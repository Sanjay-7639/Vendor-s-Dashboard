/**
 * EIP Record Parser — Interprets decrypted Everest DPU record bytes
 *
 * FIELD LAYOUT (inferred from reverse engineering — needs validation with known key):
 *
 * LOG Record (64 bytes after decryption):
 *   Bytes 0-15:  Vendor ID block (null-padded ASCII string, up to 16 chars)
 *   Bytes 16-19: Date as uint32 LE (YYYYMMDD or Unix timestamp — TBD)
 *   Bytes 20:    Shift (0x01 = MORNING, 0x02 = EVENING — hypothesized)
 *   Bytes 21-23: Padding / machine record ID high bytes
 *   Bytes 24-27: Quantity as float32 LE (liters)
 *   Bytes 28-31: Fat % as float32 LE
 *   Bytes 32-35: SNF % as float32 LE
 *   Bytes 36-39: Rate as float32 LE (per liter)
 *   Bytes 40-47: Amount as float64 LE (total payment)
 *   Bytes 48-51: Machine Record ID as uint32 LE
 *   Bytes 52-63: Checksum / reserved
 *
 * NOTE: The above field positions are HYPOTHESIZED from typical Indian DPU formats
 * and must be validated against actual decrypted data once the AES key is available.
 * The parser will flag all output as UNVALIDATED until confirmed.
 *
 * MST Record (160 bytes) - 2.5x larger, more fields
 * Rate Record (80 bytes) - rate table per vendor
 */

const RECORD_STATUS = {
  UNVALIDATED: 'UNVALIDATED',  // Key obtained, decrypted, but layout not yet confirmed
  VALID:       'VALID',
  INVALID:     'INVALID',
  ENCRYPTED:   'ENCRYPTED',    // Key not available
};

// ── LOG Record Parser (64 bytes) ─────────────────────────────────────────────

/**
 * Parse a decrypted 64-byte LOG record into a DTO.
 * @param {Buffer} buf  64-byte decrypted buffer
 * @param {object} fileMeta  { type, day, month, year, shift } from filename
 * @returns {object}  DpuRecordDto
 */
function parseLogRecord(buf, fileMeta) {
  if (!buf || buf.length < 64) {
    return { _status: RECORD_STATUS.INVALID, _error: `Buffer too short: ${buf?.length} bytes (need 64)` };
  }

  // Attempt to extract fields — layout is HYPOTHESIZED until validated
  const vendorIdRaw = buf.slice(0, 16).toString('ascii').replace(/\x00+$/, '').trim();
  const dateInt     = buf.readUInt32LE(16);
  const shiftByte   = buf[20];
  const machineRecId = buf.readUInt32LE(48);

  let quantity = 0, fat = 0, snf = 8.5, rate = 0, amount = 0;
  try { quantity = buf.readFloatLE(24); } catch (_) {}
  try { fat      = buf.readFloatLE(28); } catch (_) {}
  try { snf      = buf.readFloatLE(32); } catch (_) {}
  try { rate     = buf.readFloatLE(36); } catch (_) {}
  try { amount   = buf.readDoubleLE(40); } catch (_) {}

  // Validate ranges — reject obviously wrong data from wrong layout
  const validationErrors = [];
  if (quantity <= 0 || quantity > 2000)  validationErrors.push(`Implausible quantity: ${quantity.toFixed(3)} L`);
  if (fat < 0 || fat > 20)               validationErrors.push(`Implausible fat: ${fat.toFixed(2)}%`);
  if (snf < 0 || snf > 15)               validationErrors.push(`Implausible SNF: ${snf.toFixed(2)}%`);

  // Date reconstruction: use filename date if dateInt is 0 or out of range
  let collectionDate;
  if (dateInt > 20000000 && dateInt < 21000000) {
    // YYYYMMDD format
    const y = Math.floor(dateInt / 10000);
    const m = Math.floor((dateInt % 10000) / 100);
    const d = dateInt % 100;
    collectionDate = `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  } else {
    // Fall back to filename date
    collectionDate = `${fileMeta.year}-${String(fileMeta.month).padStart(2,'0')}-${String(fileMeta.day).padStart(2,'0')}`;
  }

  // Shift: use filename if byte is unreadable
  const shift = shiftByte === 0x02 ? 'EVENING'
    : shiftByte === 0x01 ? 'MORNING'
    : fileMeta.shift === 'E' ? 'EVENING' : 'MORNING';

  const dto = {
    vendorId:       vendorIdRaw || null,
    collectionDate,
    shift,
    fat:            parseFloat(fat.toFixed(2)),
    snf:            parseFloat(snf.toFixed(2)),
    quantity:       parseFloat(quantity.toFixed(3)),
    rate:           parseFloat(rate.toFixed(2)),
    amount:         parseFloat(amount.toFixed(2)),
    machineRecordId: machineRecId > 0 ? String(machineRecId) : null,
    _status:        validationErrors.length === 0 ? RECORD_STATUS.UNVALIDATED : RECORD_STATUS.INVALID,
    _validationErrors: validationErrors,
    _note:          'Field layout UNVALIDATED — must confirm with known decrypted sample',
    _rawHex:        buf.toString('hex'),
  };

  return dto;
}

// ── MST Record Parser (160 bytes) ────────────────────────────────────────────

function parseMstRecord(buf, fileMeta) {
  if (!buf || buf.length < 160) {
    return { _status: RECORD_STATUS.INVALID, _error: `Buffer too short: ${buf?.length} bytes (need 160)` };
  }

  // MST layout is even less certain — extract what we can
  const vendorIdRaw = buf.slice(0, 16).toString('ascii').replace(/\x00+$/, '').trim();
  const vendorName  = buf.slice(16, 48).toString('utf8').replace(/\x00+$/, '').trim();

  let totalQuantity = 0, totalAmount = 0, collectCount = 0;
  try { totalQuantity = buf.readFloatLE(48); } catch (_) {}
  try { collectCount  = buf.readUInt32LE(52); } catch (_) {}
  try { totalAmount   = buf.readDoubleLE(56); } catch (_) {}

  return {
    vendorId:       vendorIdRaw || null,
    vendorName:     vendorName || null,
    totalQuantity:  parseFloat(totalQuantity.toFixed(3)),
    totalAmount:    parseFloat(totalAmount.toFixed(2)),
    collectionCount: collectCount,
    _status:        RECORD_STATUS.UNVALIDATED,
    _note:          'MST field layout UNVALIDATED',
    _rawHex:        buf.toString('hex'),
  };
}

// ── Header / Sync Block Parser (32 bytes) ────────────────────────────────────

function parseHeader(buf) {
  // The header is 2 identical copies of the same 32-byte encrypted block
  // Likely contains: machine serial, firmware version, date/time of export
  return {
    _type:    'FILE_HEADER',
    _rawHex:  buf.toString('hex'),
    _status:  RECORD_STATUS.UNVALIDATED,
  };
}

// ── Main Dispatcher ───────────────────────────────────────────────────────────

/**
 * Parse all decrypted records from an EIP file.
 *
 * @param {Buffer[]} decryptedRecords  Array of decrypted Buffers from eipDecryptor
 * @param {object}   fileMeta          { type, day, month, year, shift }
 * @returns {{ headers: object[], records: object[], summary: object }}
 */
function parseDecryptedRecords(decryptedRecords, fileMeta) {
  const headers = [];
  const records = [];

  for (const buf of decryptedRecords) {
    if (buf.length === 32) {
      headers.push(parseHeader(buf));
    } else if (fileMeta.type === 'LOG' && buf.length === 64) {
      records.push(parseLogRecord(buf, fileMeta));
    } else if (fileMeta.type === 'MST' && buf.length === 160) {
      records.push(parseMstRecord(buf, fileMeta));
    } else {
      records.push({
        _status: RECORD_STATUS.INVALID,
        _error:  `Unknown record size ${buf.length} for file type ${fileMeta.type}`,
        _rawHex: buf.toString('hex'),
      });
    }
  }

  const validCount   = records.filter(r => r._status !== RECORD_STATUS.INVALID).length;
  const invalidCount = records.filter(r => r._status === RECORD_STATUS.INVALID).length;

  return {
    headers,
    records,
    summary: {
      totalRecords:  records.length,
      validCount,
      invalidCount,
      fileType:      fileMeta.type,
      collectionDate: `${fileMeta.year}-${String(fileMeta.month).padStart(2,'0')}-${String(fileMeta.day).padStart(2,'0')}`,
      shift:         fileMeta.shift,
    },
  };
}

module.exports = {
  parseLogRecord,
  parseMstRecord,
  parseHeader,
  parseDecryptedRecords,
  RECORD_STATUS,
};
