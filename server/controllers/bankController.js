const prisma = require('../utils/prisma');
const { createAuditLog } = require('../middleware/auditLog');
const { encryptAccountNumber, decryptAccountNumber } = require('../utils/crypto');

// ── IFSC Regex Validation ──────────────────────────────────────────────
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

/**
 * Real-time IFSC Verification & Auto-Fill lookup endpoint
 * GET /api/bank/ifsc/:ifscCode
 */
const verifyIfscCode = async (req, res) => {
  const { ifscCode } = req.params;
  const cleanIfsc = (ifscCode || '').trim().toUpperCase();

  if (!IFSC_REGEX.test(cleanIfsc)) {
    return res.status(400).json({
      valid: false,
      message: 'Invalid IFSC Code format. IFSC must be 11 characters (e.g. SBIN0005943).',
    });
  }

  // 1. Try querying Spring Boot microservice (mcu-service)
  try {
    const mcuRes = await fetch(`http://localhost:8080/api/bank/ifsc/${cleanIfsc}`);
    if (mcuRes.ok) {
      const data = await mcuRes.json();
      return res.json(data);
    }
  } catch (err) {
    // Microservice offline or fallback
  }

  // 2. Direct Fallback to Razorpay IFSC API
  try {
    const response = await fetch(`https://ifsc.razorpay.com/${cleanIfsc}`);
    if (response.ok) {
      const data = await response.json();
      return res.json({
        valid: true,
        ifsc: cleanIfsc,
        bank: data.BANK,
        branch: data.BRANCH,
        district: data.DISTRICT,
        state: data.STATE,
      });
    } else {
      return res.status(404).json({
        valid: false,
        message: 'Invalid IFSC Code or branch not found',
      });
    }
  } catch (error) {
    return res.status(500).json({
      valid: false,
      message: 'Service unavailable. Could not verify IFSC code.',
    });
  }
};

// ── Get bank details for own profile or any target user (Admin) ─────────────────────
const getBankDetails = async (req, res) => {
  const userId = req.params.userId || req.user.id;
  if (req.user.role !== 'ADMIN' && userId !== req.user.id) {
    return res.status(403).json({ message: 'Forbidden' });
  }
  try {
    const bank = await prisma.bankDetails.findUnique({ where: { userId } });
    if (!bank) return res.status(404).json({ message: 'Bank details not found' });
    
    let displayAccount = bank.accountNumber;
    if (bank.accountNumber && bank.accountNumber.includes(':')) {
      try {
        displayAccount = decryptAccountNumber(bank.accountNumber);
      } catch (e) {
        // Keep raw if decryption fails
      }
    }
    
    res.json({ ...bank, accountNumber: displayAccount });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching bank details', error: error.message });
  }
};

// ── Upsert bank details for own profile or target user (Admin) ───────────────────────
const upsertBankDetails = async (req, res) => {
  const { bankName, bankLogo, accountNumber, ifscCode, branch, district, state, targetUserId } = req.body;
  const userId = (req.user.role === 'ADMIN' && (req.params.userId || targetUserId)) ? (req.params.userId || targetUserId) : req.user.id;
  
  const cleanIfsc = (ifscCode || '').trim().toUpperCase();
  if (!IFSC_REGEX.test(cleanIfsc)) {
    return res.status(400).json({ message: 'Invalid IFSC Code format' });
  }

  const cleanAccount = (accountNumber || '').toString().replace(/\D/g, '');
  if (!cleanAccount || cleanAccount.length < 9 || cleanAccount.length > 18) {
    return res.status(400).json({ message: 'Invalid Account Number. Account number must be between 9 and 18 digits.' });
  }

  let encryptedAccount = cleanAccount;
  try {
    const encResult = encryptAccountNumber(cleanAccount);
    encryptedAccount = encResult.encryptedString;
  } catch (e) {
    // Fallback if encryption throws
  }

  try {
    const bank = await prisma.bankDetails.upsert({
      where: { userId },
      update: { bankName, bankLogo, accountNumber: encryptedAccount, ifscCode: cleanIfsc, branch, district, state },
      create: { userId, bankName, bankLogo, accountNumber: encryptedAccount, ifscCode: cleanIfsc, branch, district, state },
    });
    await createAuditLog(req, 'UPSERT_BANK_DETAILS', 'BankDetails', bank.id, { bankName, ifscCode: cleanIfsc, targetUserId: userId });
    
    res.json({ ...bank, accountNumber });
  } catch (error) {
    res.status(500).json({ message: 'Error saving bank details', error: error.message });
  }
};

module.exports = { getBankDetails, upsertBankDetails, verifyIfscCode };
