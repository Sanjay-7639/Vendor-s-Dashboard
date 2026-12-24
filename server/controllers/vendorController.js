const { memberKey, routeScope } = require('../utils/centres');
const prisma = require('../utils/prisma');
const bcrypt = require('bcryptjs');
const { createAuditLog } = require('../middleware/auditLog');
const { decryptAccountNumber, encryptAccountNumber } = require('../utils/crypto');
const {
  parseAndPreviewBulkVendors,
  getRoutePrefix,
  formatVendorCode,
  extractMemberId
} = require('../services/bulkVendorImportService');

// ─── VENDOR CRUD ──────────────────────────────────────────────────────────

const getVendors = async (req, res) => {
  try {
    let whereClause = { role: 'VENDOR' };

    if (req.user.role === 'SUPERVISOR') whereClause.route = routeScope(req.user);
    const { routeId } = req.query;
    if (routeId) {
      if (typeof routeId !== 'string') return res.sendStatus(400);
      whereClause.routeId = routeId === 'UNASSIGNED' && req.user.role === 'ADMIN' ? null : routeId;
    }
    if (req.query.lookup === '1') {
      const rows = await prisma.user.findMany({
        where: whereClause, orderBy: { userId: 'asc' },
        select: { id:true, name:true, memberId:true, userId:true, routeId:true, isActive:true,
          route:{ select:{ id:true, name:true } } },
      });
      return res.json(rows);
    }

    const vendors = await prisma.user.findMany({
      where: whereClause,
      include: { route: true, bankDetails: true },
      orderBy: { userId: 'asc' },
    });

    const safeVendors = vendors.map(({ password: _, resetToken, resetTokenExpires, bankDetails, ...v }) => {
      let safeBank = null;
      if (bankDetails) {
        let plainAccount = '';
        if (bankDetails.accountNumber) {
          try {
            plainAccount = decryptAccountNumber(bankDetails.accountNumber);
          } catch (_) {
            plainAccount = bankDetails.accountNumber;
          }
        }
        safeBank = {
          ...bankDetails,
          plainAccountNumber: plainAccount,
          maskedAccountNumber: plainAccount ? `XXXXXX${plainAccount.slice(-4)}` : 'N/A',
        };
      }
      return {
        ...v,
        bankDetails: safeBank,
      };
    });

    res.json(safeVendors);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching vendors', error: error.message });
  }
};

async function duplicateMember(routeId, value, exclude) {
  const key = memberKey(value);
  if (!routeId || !key) return false;
  const members = await prisma.user.findMany({
    where: { role: 'VENDOR', routeId, ...(exclude && { id: { not: exclude } }) },
    select: { memberId: true },
  });
  return members.some(m => memberKey(m.memberId) === key);
}

const createVendor = async (req, res) => {
  let { userId, memberId, name, password, contact, address, routeId } = req.body;
  try {
    if (typeof routeId !== 'string' || !routeId) return res.status(400).json({ message: 'Select a centre.' });
    const routeObj = await prisma.route.findFirst({ where: { id: routeId, ...routeScope(req.user) } });
    if (!routeObj) return res.sendStatus(403);
    const routePrefix = getRoutePrefix(routeObj.name);

    const rawId = memberId || userId || '1';
    const finalUserId = formatVendorCode(rawId, routePrefix);
    const finalMemberId = memberId || extractMemberId(rawId) || undefined;

    if (await duplicateMember(routeId, finalMemberId)) {
      return res.status(409).json({ message: 'Member ID already exists at this centre.' });
    }
    const isDefaultPass = (!password || password === '123456');
    const hashed = await bcrypt.hash(password || '123456', 10);
    const vendor = await prisma.user.create({
      data: {
        userId: finalUserId,
        memberId: finalMemberId,
        name,
        password: hashed,
        passwordChanged: !isDefaultPass,
        firstLoginCompleted: !isDefaultPass,
        role: 'VENDOR',
        contact,
        address,
        routeId: routeId || undefined
      },
    });

    await createAuditLog(req, 'CREATE_VENDOR', 'User', vendor.id, { userId: finalUserId, name });
    const { password: _, ...safe } = vendor;
    res.status(201).json(safe);
  } catch (error) {
    if (error.code === 'P2002')
      return res.status(409).json({ message: `Vendor Code "${req.body.userId}" already exists on this route.` });
    res.status(500).json({ message: 'Error creating vendor', error: error.message });
  }
};

const updateVendor = async (req, res) => {
  const { id } = req.params;
  const { name, contact, address, routeId, memberId, userId, bankDetails } = req.body;
  try {
    const scope = req.user.role === 'SUPERVISOR' ? { route: routeScope(req.user) } : {};
    const existing = await prisma.user.findFirst({ where: { id, role: 'VENDOR', ...scope } });
    if (req.user.role === 'SUPERVISOR' && (!existing || (routeId !== undefined && routeId !== existing.routeId))) {
      return res.status(403).json({ message: 'Supervisors cannot move vendors between centres.' });
    }
    if (!existing) return res.status(404).json({ message: 'Vendor not found' });

    let finalUserId;
    let finalMemberId = memberId;

    if ((routeId !== undefined && routeId !== existing.routeId) ||
        (userId && userId !== existing.userId) || (memberId && memberId !== existing.memberId)) {
      const effectiveRouteId = routeId !== undefined ? routeId : existing.routeId;
      let routePrefix = '';
      if (effectiveRouteId) {
        const routeObj = await prisma.route.findUnique({ where: { id: effectiveRouteId } });
        if (routeObj) routePrefix = getRoutePrefix(routeObj.name);
      }

      const rawId = memberId || (userId !== existing.userId && userId) || existing.memberId || existing.userId;
      if (rawId) {
        finalUserId = formatVendorCode(rawId, routePrefix);
        finalMemberId = memberId || extractMemberId(rawId) || existing.memberId;
      }
    }

    if (await duplicateMember(routeId ?? existing.routeId, finalMemberId, id)) {
      return res.status(409).json({ message: 'Member ID already exists at this centre.' });
    }
    const updated = await prisma.user.update({
      where: { id, role: 'VENDOR', ...scope },
      data: {
        name,
        contact,
        address,
        ...(routeId !== undefined && { routeId: routeId || null }),
        ...(finalMemberId !== undefined && { memberId: finalMemberId }),
        ...(finalUserId && { userId: finalUserId }),
      },
    });

    if (bankDetails) {
      let encryptedAccount = bankDetails.accountNumber;
      if (bankDetails.accountNumber && !bankDetails.accountNumber.includes(':')) {
        try {
          const encResult = encryptAccountNumber(bankDetails.accountNumber);
          encryptedAccount = encResult.encryptedString;
        } catch (_) {}
      }

      await prisma.bankDetails.upsert({
        where: { userId: id },
        update: {
          bankName: bankDetails.bankName || 'Pending',
          accountNumber: encryptedAccount || '',
          ifscCode: bankDetails.ifscCode || '',
          branch: bankDetails.branch || '',
          district: bankDetails.district || '',
          state: bankDetails.state || '',
        },
        create: {
          userId: id,
          bankName: bankDetails.bankName || 'Pending',
          accountNumber: encryptedAccount || '',
          ifscCode: bankDetails.ifscCode || '',
          branch: bankDetails.branch || '',
          district: bankDetails.district || '',
          state: bankDetails.state || '',
        },
      });
    }

    await createAuditLog(req, 'UPDATE_VENDOR', 'User', id, { name, contact, address, routeId });

    const fullVendor = await prisma.user.findUnique({
      where: { id },
      include: { route: true, bankDetails: true },
    });

    let safeBank = null;
    if (fullVendor.bankDetails) {
      let plainAccount = '';
      if (fullVendor.bankDetails.accountNumber) {
        try {
          plainAccount = decryptAccountNumber(fullVendor.bankDetails.accountNumber);
        } catch (_) {
          plainAccount = fullVendor.bankDetails.accountNumber;
        }
      }
      safeBank = {
        ...fullVendor.bankDetails,
        plainAccountNumber: plainAccount,
        maskedAccountNumber: plainAccount ? `XXXXXX${plainAccount.slice(-4)}` : 'N/A',
      };
    }

    const { password: _, ...safe } = fullVendor;
    res.json({ ...safe, bankDetails: safeBank });
  } catch (error) {
    res.status(500).json({ message: 'Error updating vendor', error: error.message });
  }
};

const deleteVendor = async (req, res) => {
  const { id } = req.params;
  try {
    const vendor = await prisma.user.findUnique({ where: { id } });
    if (!vendor) return res.status(404).json({ message: 'Vendor not found' });
    // Unlink records, bank details handled by Prisma cascade / set null
    await prisma.dailyRecord.deleteMany({ where: { vendorId: id } });
    await prisma.bankDetails.deleteMany({ where: { userId: id } });
    await prisma.user.delete({ where: { id } });
    await createAuditLog(req, 'DELETE_VENDOR', 'User', id, { userId: vendor.userId, name: vendor.name });
    res.json({ message: 'Vendor deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting vendor', error: error.message });
  }
};

const toggleVendorStatus = async (req, res) => {
  const { id } = req.params;
  try {
    const vendor = await prisma.user.findUnique({ where: { id } });
    if (!vendor) return res.status(404).json({ message: 'Vendor not found' });
    const updated = await prisma.user.update({
      where: { id },
      data: { isActive: !vendor.isActive },
    });
    const action = updated.isActive ? 'ACTIVATE_VENDOR' : 'DEACTIVATE_VENDOR';
    await createAuditLog(req, action, 'User', id, { isActive: updated.isActive });
    res.json({ isActive: updated.isActive, message: `Vendor ${updated.isActive ? 'activated' : 'deactivated'}` });
  } catch (error) {
    res.status(500).json({ message: 'Error toggling vendor status', error: error.message });
  }
};

// ─── SUPERVISOR CRUD ──────────────────────────────────────────────────────

const getSupervisors = async (req, res) => {
  try {
    const supervisors = await prisma.user.findMany({
      where: { role: 'SUPERVISOR' },
      include: { supervisedRoutes: true },
      orderBy: { name: 'asc' },
    });
    res.json(supervisors.map(({ password: _, ...s }) => s));
  } catch (error) {
    res.status(500).json({ message: 'Error fetching supervisors', error: error.message });
  }
};

const createSupervisor = async (req, res) => {
  const { userId, name, password, contact, address } = req.body;
  try {
    const hashed = await bcrypt.hash(password, 10);
    const supervisor = await prisma.user.create({
      data: { userId, name, password: hashed, role: 'SUPERVISOR', contact, address },
    });
    await createAuditLog(req, 'CREATE_SUPERVISOR', 'User', supervisor.id, { userId, name });
    const { password: _, ...safe } = supervisor;
    res.status(201).json(safe);
  } catch (error) {
    if (error.code === 'P2002')
      return res.status(409).json({ message: `User ID "${req.body.userId}" already exists` });
    res.status(500).json({ message: 'Error creating supervisor', error: error.message });
  }
};

const updateSupervisor = async (req, res) => {
  const { id } = req.params;
  const { name, contact, address } = req.body;
  try {
    const updated = await prisma.user.update({
      where: { id },
      data: { name, contact, address },
    });
    await createAuditLog(req, 'UPDATE_SUPERVISOR', 'User', id, { name, contact });
    const { password: _, ...safe } = updated;
    res.json(safe);
  } catch (error) {
    res.status(500).json({ message: 'Error updating supervisor', error: error.message });
  }
};

const deleteSupervisor = async (req, res) => {
  const { id } = req.params;
  try {
    const supervisor = await prisma.user.findUnique({ where: { id } });
    if (!supervisor) return res.status(404).json({ message: 'Supervisor not found' });
    // Unassign routes from this supervisor
    await prisma.route.updateMany({ where: { supervisorId: id }, data: { supervisorId: null } });
    await prisma.user.delete({ where: { id } });
    await createAuditLog(req, 'DELETE_SUPERVISOR', 'User', id, { userId: supervisor.userId });
    res.json({ message: 'Supervisor deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting supervisor', error: error.message });
  }
};

// Bulk Vendor Import Preview (ADMIN ONLY)
const bulkImportPreview = async (req, res) => {
  try {
    const { fileContent, fileName, routeId } = req.body;
    if (!fileContent) {
      return res.status(400).json({ message: 'No Excel file content provided for bulk vendor preview.' });
    }

    const { rows, summary } = await parseAndPreviewBulkVendors(prisma, fileContent, fileName, routeId);
    res.json({ fileName: fileName || 'bulk_vendors.xlsx', rows, summary });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Error parsing bulk vendor Excel file' });
  }
};

// Bulk Vendor Import Commit (ADMIN ONLY)
const bulkImportCommit = async (req, res) => {
  const startTime = Date.now();
  try {
    const { selectedRows, fileName, routeId } = req.body;
    if (!Array.isArray(selectedRows) || selectedRows.length === 0) {
      return res.status(400).json({ message: 'No valid vendor rows selected for import.' });
    }

    let newVendorsCreated = 0;
    let existingVendorsUpdated = 0;
    let invalidRowsCount = 0;
    const errors = [];

    // Pre-hash default password for new vendors: 123456
    const defaultPasswordHashed = await bcrypt.hash('123456', 10);

    for (const r of selectedRows) {
      if (r.status === 'INVALID' || !r.vendorName) {
        invalidRowsCount++;
        errors.push(`Row ${r.rowIndex}: Vendor Name is missing`);
        continue;
      }

      // Encrypt bank account number if present
      let encryptedAccount = null;
      if (r.rawAccountNumber) {
        try {
          const encResult = encryptAccountNumber(r.rawAccountNumber);
          encryptedAccount = encResult.encryptedString;
        } catch (_) {
          encryptedAccount = r.rawAccountNumber;
        }
      }

      try {
        let vendorUser = null;
        const contactNum = (r.contact && r.contact !== 'N/A') ? r.contact : null;
        const targetRouteId = r.routeId || routeId || undefined;

        if (r.existingDbId || r.status === 'EXISTING_VENDOR') {
          // UPDATE existing vendor
          vendorUser = await prisma.user.update({
            where: { id: r.existingDbId || undefined, userId: r.vendorCode },
            data: {
              name: r.vendorName,
              ...(contactNum && { contact: contactNum }),
              ...(r.memberId && { memberId: r.memberId }),
              ...(targetRouteId && { routeId: targetRouteId }),
            },
          });
          existingVendorsUpdated++;
        } else {
          // CREATE new vendor
          vendorUser = await prisma.user.create({
            data: {
              userId: r.vendorCode,
              memberId: r.memberId || undefined,
              name: r.vendorName,
              contact: contactNum,
              password: defaultPasswordHashed, // Password = 123456
              passwordChanged: false,
              firstLoginCompleted: false,
              role: 'VENDOR',
              isActive: true,
              ...(targetRouteId && { routeId: targetRouteId }),
            },
          });

          newVendorsCreated++;
        }

        // Upsert Bank Details if account or IFSC is provided
        if (encryptedAccount || r.ifscCode) {
          await prisma.bankDetails.upsert({
            where: { userId: vendorUser.id },
            update: {
              bankName: r.bankName || 'Pending',
              accountNumber: encryptedAccount || '',
              ifscCode: r.ifscCode || '',
              branch: r.branch || '',
              district: r.district || '',
              state: r.state || '',
            },
            create: {
              userId: vendorUser.id,
              bankName: r.bankName || 'Pending',
              accountNumber: encryptedAccount || '',
              ifscCode: r.ifscCode || '',
              branch: r.branch || '',
              district: r.district || '',
              state: r.state || '',
            },
          });
        }

      } catch (err) {
        invalidRowsCount++;
        errors.push(`Row ${r.rowIndex} (${r.vendorCode}): ${err.message}`);
      }
    }

    const durationMs = Date.now() - startTime;

    await createAuditLog(req, 'BULK_VENDOR_IMPORT', 'User', null, {
      newVendorsCreated,
      existingVendorsUpdated,
      invalidRowsCount,
      fileName,
    });

    res.json({
      success: true,
      newVendorsCreated,
      existingVendorsUpdated,
      invalidRowsCount,
      totalProcessed: selectedRows.length,
      durationMs,
      errors,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error committing bulk vendor import', error: error.message });
  }
};

module.exports = {
  getVendors, createVendor, updateVendor, deleteVendor, toggleVendorStatus,
  getSupervisors, createSupervisor, updateSupervisor, deleteSupervisor,
  bulkImportPreview, bulkImportCommit,
};
