const crypto = require('crypto');
const prisma = require('../utils/prisma');
const { createAuditLog } = require('../middleware/auditLog');
const { encryptAccountNumber, decryptAccountNumber } = require('../utils/crypto');
const { previewBulkBankUpdates } = require('../services/bulkBankUpdateService');
const { IFSC_REGEX, rectifyIfscCode, lookupIfsc } = require('../services/ifscService');

// In-memory server-side rollback snapshots keyed by random revertToken (keeps last 20 batches)
const bulkRevertStore = new Map();

/**
 * Real-time IFSC Verification & Auto-Fill lookup endpoint
 * GET /api/bank/ifsc/:ifscCode
 */
const verifyIfscCode = async (req, res) => {
  const result = await lookupIfsc(req.params.ifscCode);
  if (result.valid) {
    return res.json(result);
  }
  return res.status(result.statusCode || 400).json({
    valid: false,
    ifsc: result.ifsc,
    rectifiedFrom: result.rectifiedFrom || null,
    message: result.message || 'Invalid IFSC Code',
  });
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

// ── Upsert bank details for own profile or target user (Admin/Supervisor only) ──────
const upsertBankDetails = async (req, res) => {
  if (req.user.role === 'VENDOR') {
    return res.status(403).json({ message: 'Forbidden: Vendors have read-only access to bank details.' });
  }
  const { bankName, bankLogo, accountNumber, ifscCode, branch, district, state, targetUserId } = req.body;
  const userId = (req.user.role === 'ADMIN' && (req.params.userId || targetUserId)) ? (req.params.userId || targetUserId) : req.user.id;
  
  const cleanIfsc = rectifyIfscCode(ifscCode).rectified;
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

/**
 * Preview bulk vendor name & bank account updates against existing PostgreSQL records.
 * POST /api/bank/bulk-update-preview (ADMIN only)
 */
const bulkBankUpdatePreview = async (req, res) => {
  if (req.user.role !== 'ADMIN') {
    return res.status(403).json({ message: 'Forbidden: Only Admin can preview bulk account updates.' });
  }
  const { fileContent, fileName, routeId, sheetName, matchMode } = req.body;
  if (!fileContent) {
    return res.status(400).json({ message: 'Excel file content is required.' });
  }

  try {
    const preview = await previewBulkBankUpdates(prisma, {
      fileContent,
      fileName: fileName || 'bulk_accounts.xlsx',
      routeId: routeId || null,
      sheetName: sheetName || 'ALL',
      matchMode: matchMode || 'ROUTE_MEMBER_ID',
    });
    res.json(preview);
  } catch (error) {
    res.status(400).json({ message: error.message || 'Failed to parse uploaded Excel file.' });
  }
};

/**
 * Commit verified bulk vendor name & bank account updates in one transaction.
 * Never deletes any vendor, bank record, or collection history.
 * POST /api/bank/bulk-update-commit (ADMIN only)
 */
const bulkBankUpdateCommit = async (req, res) => {
  if (req.user.role !== 'ADMIN') {
    return res.status(403).json({ message: 'Forbidden: Only Admin can commit bulk account updates.' });
  }
  const { updates, confirmOverwrite, fileName } = req.body;

  if (confirmOverwrite !== true) {
    return res.status(400).json({
      message: 'Confirmation warning must be acknowledged before overwriting existing account information.',
    });
  }
  if (!Array.isArray(updates) || updates.length === 0) {
    return res.status(400).json({ message: 'No updates selected to apply.' });
  }

  let updatedVendors = 0;
  let namesUpdated = 0;
  let accountsUpdated = 0;
  let skipped = 0;
  const errors = [];
  const snapshots = [];

  try {
    await prisma.$transaction(async (tx) => {
      for (const item of updates) {
        if (!item?.dbUserId) {
          skipped++;
          continue;
        }

        const existingUser = await tx.user.findUnique({
          where: { id: item.dbUserId },
          include: { bankDetails: true },
        });
        if (!existingUser || existingUser.role !== 'VENDOR') {
          skipped++;
          continue;
        }

        const nextName = (item.newName || '').toString().trim().toUpperCase();
        const shouldUpdateName = Boolean(item.updateName && nextName && nextName !== existingUser.name.trim().toUpperCase());

        const cleanAcc = (item.newAccountNumber || '').toString().replace(/\D/g, '');
        const cleanIfsc = (item.newIfscCode || '').toString().trim().toUpperCase();
        const cleanBank = (item.newBankName || '').toString().trim();

        const hasValidNewAcc = cleanAcc.length >= 9 && cleanAcc.length <= 18;
        if (cleanAcc && !hasValidNewAcc) {
          errors.push(`${existingUser.userId}: Skipped invalid account length (${cleanAcc.length} digits)`);
        }

        let nextEncryptedAcc = existingUser.bankDetails?.accountNumber || '';
        let didAccChange = false;
        if (item.updateAccount && hasValidNewAcc) {
          nextEncryptedAcc = encryptAccountNumber(cleanAcc).encryptedString;
          didAccChange = true;
        }

        const shouldUpsertBank = didAccChange ||
          (item.updateBankMeta && (cleanIfsc || cleanBank));

        if (shouldUpdateName || shouldUpsertBank) {
          snapshots.push({
            dbUserId: existingUser.id,
            prevName: existingUser.name,
            nameWasUpdated: shouldUpdateName,
            bankWasUpdated: shouldUpsertBank,
            hadBank: Boolean(existingUser.bankDetails),
            prevBankName: existingUser.bankDetails?.bankName || 'Pending',
            prevEncryptedAccount: existingUser.bankDetails?.accountNumber || '',
            prevIfscCode: existingUser.bankDetails?.ifscCode || '',
            prevBranch: existingUser.bankDetails?.branch || '',
            prevDistrict: existingUser.bankDetails?.district || '',
            prevState: existingUser.bankDetails?.state || '',
          });
        }

        if (shouldUpdateName) {
          await tx.user.update({
            where: { id: existingUser.id },
            data: { name: nextName },
          });
          namesUpdated++;
        }

        if (didAccChange) {
          accountsUpdated++;
        }

        if (shouldUpsertBank) {
          const nextBankName = cleanBank || existingUser.bankDetails?.bankName || 'Pending';
          const nextIfsc = cleanIfsc || existingUser.bankDetails?.ifscCode || '';

          await tx.bankDetails.upsert({
            where: { userId: existingUser.id },
            update: {
              bankName: nextBankName,
              accountNumber: nextEncryptedAcc,
              ifscCode: nextIfsc,
            },
            create: {
              userId: existingUser.id,
              bankName: nextBankName,
              accountNumber: nextEncryptedAcc,
              ifscCode: nextIfsc,
            },
          });
        }

        if (shouldUpdateName || shouldUpsertBank) {
          updatedVendors++;
        } else {
          skipped++;
        }
      }
    });

    let revertToken = null;
    if (snapshots.length > 0) {
      revertToken = crypto.randomUUID();
      bulkRevertStore.set(revertToken, { createdAt: Date.now(), fileName, snapshots });
      if (bulkRevertStore.size > 20) {
        const oldestKey = bulkRevertStore.keys().next().value;
        bulkRevertStore.delete(oldestKey);
      }
    }

    await createAuditLog(req, 'BULK_BANK_UPDATE', 'BankDetails', null, {
      fileName: fileName || 'bulk_accounts.xlsx',
      totalRequested: updates.length,
      updatedVendors,
      namesUpdated,
      accountsUpdated,
      skipped,
    });

    res.json({
      success: true,
      updatedVendors,
      namesUpdated,
      accountsUpdated,
      skipped,
      errors,
      revertToken,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error applying bulk bank updates', error: error.message });
  }
};

/**
 * Revert the most recent committed bulk bank/name batch back to pre-update values.
 * POST /api/bank/bulk-update-revert (ADMIN only)
 */
const bulkBankUpdateRevert = async (req, res) => {
  if (req.user.role !== 'ADMIN') {
    return res.status(403).json({ message: 'Forbidden: Only Admin can revert bulk account updates.' });
  }
  const { revertToken } = req.body;
  if (!revertToken || !bulkRevertStore.has(revertToken)) {
    return res.status(404).json({ message: 'Revert snapshot not found or already reverted.' });
  }

  const batch = bulkRevertStore.get(revertToken);
  let revertedVendors = 0;

  try {
    await prisma.$transaction(async (tx) => {
      for (const snap of batch.snapshots) {
        if (snap.nameWasUpdated) {
          await tx.user.update({
            where: { id: snap.dbUserId },
            data: { name: snap.prevName },
          });
        }
        if (snap.bankWasUpdated) {
          if (snap.hadBank) {
            await tx.bankDetails.update({
              where: { userId: snap.dbUserId },
              data: {
                bankName: snap.prevBankName,
                accountNumber: snap.prevEncryptedAccount,
                ifscCode: snap.prevIfscCode,
                branch: snap.prevBranch,
                district: snap.prevDistrict,
                state: snap.prevState,
              },
            });
          } else {
            await tx.bankDetails.deleteMany({ where: { userId: snap.dbUserId } });
          }
        }
        revertedVendors++;
      }
    });

    bulkRevertStore.delete(revertToken);

    await createAuditLog(req, 'BULK_BANK_REVERT', 'BankDetails', null, {
      fileName: batch.fileName || 'bulk_accounts.xlsx',
      revertedVendors,
    });

    res.json({ success: true, revertedVendors });
  } catch (error) {
    res.status(500).json({ message: 'Error reverting bulk bank updates', error: error.message });
  }
};

module.exports = {
  getBankDetails,
  upsertBankDetails,
  verifyIfscCode,
  bulkBankUpdatePreview,
  bulkBankUpdateCommit,
  bulkBankUpdateRevert,
};
