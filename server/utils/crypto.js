const crypto = require('crypto');

// Algorithm configuration: AES-256-GCM
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const TAG_LENGTH = 16;

/**
 * Get the 32-byte encryption key from environment variables.
 * Falls back to a deterministic hash if hex string isn't 64 chars.
 */
function getEncryptionKey() {
  const secretKey = process.env.BANK_DATA_ENCRYPTION_KEY || process.env.JWT_SECRET || 'milkflow_default_secret_key_32bytes!!';
  if (secretKey.length === 64 && /^[0-9a-fA-F]+$/.test(secretKey)) {
    return Buffer.from(secretKey, 'hex');
  }
  return crypto.createHash('sha256').update(secretKey).digest();
}

/**
 * Encrypt a bank account number using AES-256-GCM.
 *
 * @param {string} plainAccountNum
 * @returns {{ encryptedString: string, account_last4: string, masked: string }}
 */
function encryptAccountNumber(plainAccountNum) {
  if (!plainAccountNum || typeof plainAccountNum !== 'string') {
    throw new Error('Account number must be a non-empty string');
  }

  const cleanNum = plainAccountNum.trim();
  const iv = crypto.randomBytes(IV_LENGTH);
  const key = getEncryptionKey();

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(cleanNum, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const authTag = cipher.getAuthTag();

  // Format: iv:authTag:ciphertext (all in hex)
  const encryptedString = `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
  const account_last4 = cleanNum.slice(-4);
  const masked = maskAccountNumber(account_last4);

  return { encryptedString, account_last4, masked };
}

/**
 * Decrypt an encrypted bank account number string.
 *
 * @param {string} encryptedString - Format: iv:authTag:ciphertext
 * @returns {string} Decrypted account number
 */
function decryptAccountNumber(encryptedString) {
  if (!encryptedString || !encryptedString.includes(':')) {
    throw new Error('Invalid encrypted account format');
  }

  const parts = encryptedString.split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted data structure');
  }

  const [ivHex, tagHex, ciphertextHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(tagHex, 'hex');
  const key = getEncryptionKey();

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(ciphertextHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}

/**
 * Mask an account number for standard safe API responses.
 *
 * @param {string} last4
 * @returns {string} e.g. "XXXXXX1234"
 */
function maskAccountNumber(last4 = '0000') {
  return `XXXXXX${last4}`;
}

module.exports = {
  encryptAccountNumber,
  decryptAccountNumber,
  maskAccountNumber,
};
