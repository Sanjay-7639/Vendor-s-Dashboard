const prisma = require('../utils/prisma');
const { createAuditLog } = require('../middleware/auditLog');

// Default settings for each category
const DEFAULTS = {
  RATES: {
    fat_rate_per_unit:     '4.375',   // Fat 4.0 × 4.375 = 17.5
    snf_rate_per_unit:     '2.1875',  // SNF 8.0 × 2.1875 = 17.5  → total ₹35.00/L at base
    // Legacy keys retained for audit trail
    milk_rate_fat:          '35.0',
    fat_threshold:          '4.0',
    snf_threshold:          '8.0',
  },
  SHIFTS: {
    morning_shift_start: '06:00',
    morning_shift_end:   '10:00',
    evening_shift_start: '16:00',
    evening_shift_end:   '20:00',
  },
  COMPANY: {
    company_name:    "Vendor's Dairy",
    company_address: '',
    company_phone:   '',
    company_email:   '',
    gst_number:      '',
    company_logo:    '',
  },
  MCU: {
    mcu_ip:       '192.168.1.100',
    mcu_port:     '9999',
    mcu_baudrate: '9600',
    mcu_timeout:  '30',
    mcu_enabled:  'false',
  },
  GSM: {
    gsm_apn:      '',
    gsm_username: '',
    gsm_password: '',
    gsm_enabled:  'false',
  },
  PAYMENT: {
    payment_cycle:        'MONTHLY',
    min_quantity:         '0',
    deduction_rate:       '0',
    advance_allowed:      'false',
  },
  SECURITY: {
    jwt_expiry_hours:    '24',
    max_login_attempts:  '5',
    session_timeout_min: '60',
    two_factor_enabled:  'false',
  },
  BACKUP: {
    backup_enabled:    'false',
    backup_frequency:  'DAILY',
    backup_retention:  '30',
    backup_path:       './backups',
  },
  PRINTER: {
    printer_type:   'THERMAL',
    paper_size:     '80mm',
    copies:         '1',
    auto_print:     'false',
  },
  REPORT: {
    report_default_range: '30',
    report_header:        "Vendor's Dairy Management System",
    report_footer:        'Thank you for your cooperation',
    report_logo:          'true',
  },
};

// ── Get settings by category ──────────────────────────────────────────────
const getSettings = async (req, res) => {
  const { category } = req.params;
  try {
    const rows = await prisma.systemSettings.findMany({ where: { category: category.toUpperCase() } });
    // Merge with defaults so all keys are always present
    const defaults = DEFAULTS[category.toUpperCase()] || {};
    const result = { ...defaults };
    rows.forEach(r => { result[r.key] = r.value; });
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching settings', error: error.message });
  }
};

// ── Get public rate settings (accessible by all) ──────────────────────────
const getPublicRates = async (req, res) => {
  try {
    const rows = await prisma.systemSettings.findMany({ where: { category: 'RATES' } });
    const defaults = DEFAULTS.RATES;
    const result = { ...defaults };
    rows.forEach(r => { result[r.key] = r.value; });
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching rates', error: error.message });
  }
};

// ── Update settings for a category (ADMIN only) ───────────────────────────
const updateSettings = async (req, res) => {
  const { category } = req.params;
  const updates = req.body; // { key: value, ... }
  try {
    const upserts = Object.entries(updates).map(([key, value]) =>
      prisma.systemSettings.upsert({
        where: { key },
        update: { value: String(value), updatedById: req.user.id },
        create: { key, value: String(value), category: category.toUpperCase(), updatedById: req.user.id },
      })
    );
    await Promise.all(upserts);
    await createAuditLog(req, `UPDATE_SETTINGS_${category.toUpperCase()}`, 'SystemSettings', null, updates);
    res.json({ message: `Settings updated for category: ${category}` });
  } catch (error) {
    res.status(500).json({ message: 'Error updating settings', error: error.message });
  }
};

module.exports = { getSettings, updateSettings, getPublicRates, DEFAULTS };
