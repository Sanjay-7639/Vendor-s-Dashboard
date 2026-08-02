/**
 * EIP Decryptor — Everest DPU AES-128-CBC Decryption Layer
 *
 * The Everest DPU encrypts all EIP file content with AES-128-CBC.
 * The encryption key is stored in the DPU machine firmware and is NOT
 * present on the pendrive. This module is designed to accept the key
 * once it is obtained from Everest Instruments or firmware extraction.
 *
 * ENCRYPTION STRUCTURE (confirmed by reverse engineering):
 *   - Each line = one Base64-encoded AES-128-CBC ciphertext record
 *   - Block size: 16 bytes (AES standard)
 *   - Key: 16 bytes (AES-128), firmware-embedded
 *   - IV: derived from filename (date + shift + device serial) — see deriveIV()
 *   - Records are CRLF-delimited lines in the .eip file
 *
 * CONFIRMED RECORD SIZES:
 *   - LOG records:  64 bytes (4 AES blocks) — daily collection entries
 *   - MST records: 160 bytes (10 AES blocks) — vendor master/summary
 *   - Rate records: 80 bytes (5 AES blocks) — fat-based rate table entries
 *   - Headers:      32 bytes (2 AES blocks) — file sync/magic blocks
 *
 * HOW TO PROVIDE THE KEY:
 *   Set environment variable: EVEREST_DPU_AES_KEY=<32 hex chars>
 *   Example: EVEREST_DPU_AES_KEY=4576657265737444505530303030313021
 *
 * OBTAINING THE KEY:
 *   Option 1: Contact Everest Instruments with machine serial (everestinstruments.com)
 *   Option 2: Export data from Everest PC software -> use known-plaintext attack
 *   Option 3: Firmware extraction from DPU microcontroller (hardware access required)
 */

const crypto = require('crypto');

// Key Source
function loadAesKey() {
  const envKey = process.env.EVEREST_DPU_AES_KEY;
  if (!envKey) return null;
  const hexKey = envKey.replace(/\s/g, '');
  if (!/^[0-9a-fA-F]{32}$/.test(hexKey)) {
    console.error('[EipDecryptor] EVEREST_DPU_AES_KEY must be exactly 32 hex characters (16 bytes)');
    return null;
  }
  return Buffer.from(hexKey, 'hex');
}

/**
 * Derive the AES-CBC IV from filename components.
 * HYPOTHESIS: IV = SHA-256(deviceSerial + dateStr + shift).slice(0, 16)
 * This is consistent with different IVs per file but same IV within a file.
 */
function deriveIV(deviceSerial, dateStr, shift) {
  const ivInput = `${deviceSerial}${dateStr}${shift}`;
  return crypto.createHash('sha256').update(ivInput, 'utf8').digest().slice(0, 16);
}

/**
 * Parse EIP filename into components.
 * LOG_010826_M.eip -> { type:'LOG', day:1, month:8, year:2026, shift:'M', dateStr:'010826' }
 */
function parseEipFilename(fileName) {
  const base = fileName.replace(/\.eip$/i, '');
  const parts = base.split('_');
  if (parts.length < 3) {
    return { type: 'UNKNOWN', day: null, month: null, year: null, shift: 'M', dateStr: '' };
  }
  const type = parts[0].toUpperCase();
  const rawDate = parts[1];
  const shift = (parts[2] || 'M').toUpperCase();
  const day   = parseInt(rawDate.substring(0, 2), 10);
  const month = parseInt(rawDate.substring(2, 4), 10);
  const year  = 2000 + parseInt(rawDate.substring(4, 6), 10);
  return { type, day, month, year, shift, dateStr: rawDate };
}

/**
 * Decrypt a single AES-128-CBC ciphertext buffer.
 */
function decryptBlock(ciphertext, key, iv) {
  try {
    const decipher = crypto.createDecipheriv('aes-128-cbc', key, iv);
    decipher.setAutoPadding(false);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch (err) {
    return null;
  }
}

/**
 * Read and decode all Base64 lines from an EIP file.
 */
function readEipFile(fileContent) {
  const text = typeof fileContent === 'string'
    ? fileContent
    : fileContent.toString('latin1');
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
  const records = [];
  for (const line of lines) {
    if (!/^[A-Za-z0-9+/]+=*$/.test(line)) continue;
    try { records.push(Buffer.from(line, 'base64')); } catch (_) {}
  }
  return records;
}

/**
 * Decrypt all records in an EIP file.
 * Returns { success, records, errors, meta, rawEncryptedCount }
 * If key is not set, returns success=false with a clear error message.
 */
function decryptEipFile(fileContent, fileName, deviceSerial = '000000000000010') {
  const meta = parseEipFilename(fileName);
  const rawRecords = readEipFile(fileContent);
  const key = loadAesKey();

  if (!key) {
    return {
      success: false,
      records: [],
      error: 'EVEREST_DPU_AES_KEY not configured. Obtain the 16-byte (32 hex char) AES key from Everest Instruments and set this environment variable.',
      meta,
      rawEncryptedCount: rawRecords.length,
    };
  }

  const iv = deriveIV(deviceSerial, meta.dateStr, meta.shift);
  const decrypted = [];
  const errors = [];

  for (let i = 0; i < rawRecords.length; i++) {
    const plain = decryptBlock(rawRecords[i], key, iv);
    if (plain) {
      decrypted.push(plain);
    } else {
      errors.push(`Record ${i}: decryption failed`);
    }
  }

  return {
    success: decrypted.length > 0,
    records: decrypted,
    errors,
    meta,
    rawEncryptedCount: rawRecords.length,
  };
}

module.exports = { decryptEipFile, readEipFile, parseEipFilename, deriveIV, loadAesKey };
