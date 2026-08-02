const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const prisma = require('../utils/prisma');
const { createAuditLog } = require('../middleware/auditLog');
const { supabase, toSupabaseEmail } = require('../utils/supabase');

// ── Login ─────────────────────────────────────────────────────────────────
const login = async (req, res) => {
  const { userId, password } = req.body;
  if (!userId || !password) {
    return res.status(400).json({ message: 'User ID / Phone Number and Password are required' });
  }

  try {
    const cleanUserId = userId.toString().trim();
    const supabaseEmail = toSupabaseEmail(cleanUserId);

    // Search user by userId OR contact (Phone Number) OR memberId
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { userId: cleanUserId },
          { contact: cleanUserId },
          { memberId: cleanUserId },
        ],
      },
      include: { bankDetails: true, route: true },
    });

    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials. User ID or Password incorrect.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Account is deactivated. Please contact your dairy administrator.' });
    }

    // Authenticate using Supabase Auth (or fallback to database hash if placeholder/offline)
    let authenticatedBySupabase = false;
    if (process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('placeholder')) {
      try {
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
          email: supabaseEmail,
          password,
        });
        if (!authError && authData?.session) {
          authenticatedBySupabase = true;
        }
      } catch (_) {}
    }

    if (!authenticatedBySupabase) {
      // Fallback verification against stored password hash
      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) {
        return res.status(401).json({ message: 'Invalid credentials. User ID or Password incorrect.' });
      }
    }

    // Determine if password change is forced (First login with default password "123456" or passwordChanged === false)
    const isDefaultPassword = password === '123456';
    const requirePasswordChange = (user.role === 'VENDOR' && (!user.passwordChanged || isDefaultPassword));

    // Update last login timestamp
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    // Create Audit Log
    try {
      await createAuditLog(req, 'LOGIN', 'User', user.id, {
        userId: user.userId,
        role: user.role,
        requirePasswordChange,
      });
    } catch (_) {}

    const token = jwt.sign(
      {
        id: user.id,
        role: user.role,
        userId: user.userId,
        requirePasswordChange,
      },
      process.env.JWT_SECRET || 'fallback_secret_key_dairy_2026',
      { expiresIn: '1d' }
    );

    res.json({
      token,
      requirePasswordChange,
      user: {
        id:                  user.id,
        userId:              user.userId,
        memberId:            user.memberId,
        name:                user.name,
        role:                user.role,
        isActive:            user.isActive,
        contact:             user.contact,
        address:             user.address,
        passwordChanged:     user.passwordChanged,
        firstLoginCompleted: user.firstLoginCompleted,
        bankDetails:         user.bankDetails,
        route:               user.route,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Server authentication error', error: error.message });
  }
};

// ── Get current user profile ──────────────────────────────────────────────
const getMe = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { bankDetails: true, route: true },
    });
    if (!user) return res.status(404).json({ message: 'User profile not found' });

    const { password: _, resetToken: __, ...safe } = user;
    res.json(safe);
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching profile', error: error.message });
  }
};

// ── Update own profile ────────────────────────────────────────────────────
const updateProfile = async (req, res) => {
  const { name, contact, address } = req.body;
  try {
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: { name, contact, address },
    });
    const { password: _, resetToken: __, ...safe } = updated;
    res.json(safe);
  } catch (error) {
    res.status(500).json({ message: 'Server error updating profile', error: error.message });
  }
};

// ── Change own password (Mandatory first-login & routine updates) ─────────
const changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ message: 'New password must be at least 6 characters long' });
  }

  if (newPassword === '123456') {
    return res.status(400).json({ message: 'Default password "123456" is not allowed. Please choose a strong password.' });
  }

  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ message: 'User not found' });

    // Validate current password
    if (currentPassword) {
      const isMatch = await bcrypt.compare(currentPassword, user.password);
      if (!isMatch) {
        return res.status(400).json({ message: 'Current password is incorrect' });
      }
    }

    const hashed = await bcrypt.hash(newPassword, 10);

    const updatedUser = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        password: hashed,
        passwordChanged: true,
        firstLoginCompleted: true,
        resetToken: null,
        resetTokenExpires: null,
      },
    });

    await createAuditLog(req, 'CHANGE_PASSWORD', 'User', user.id, {
      userId: user.userId,
      role: user.role,
    });

    // Issue updated token reflecting passwordChanged = true
    const token = jwt.sign(
      {
        id: updatedUser.id,
        role: updatedUser.role,
        userId: updatedUser.userId,
        requirePasswordChange: false,
      },
      process.env.JWT_SECRET || 'fallback_secret_key_dairy_2026',
      { expiresIn: '1d' }
    );

    res.json({
      message: 'Password changed successfully',
      token,
      requirePasswordChange: false,
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error changing password', error: error.message });
  }
};

// ── Forgot Password Request ───────────────────────────────────────────────
const forgotPassword = async (req, res) => {
  const { userId } = req.body;
  if (!userId) {
    return res.status(400).json({ message: 'User ID or Phone Number is required' });
  }

  try {
    const cleanId = userId.toString().trim();
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { userId: cleanId },
          { contact: cleanId },
          { memberId: cleanId },
        ],
      },
    });

    if (!user) {
      return res.status(404).json({ message: 'No account found with this User ID / Phone Number' });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour expiry

    await prisma.user.update({
      where: { id: user.id },
      data: { resetToken, resetTokenExpires },
    });

    await createAuditLog(req, 'FORGOT_PASSWORD_REQUEST', 'User', user.id, { userId: user.userId });

    res.json({
      message: 'Password reset request generated successfully. Contact your supervisor or use the reset token below.',
      resetToken,
      userId: user.userId,
      contact: user.contact,
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error handling forgot password', error: error.message });
  }
};

// ── Reset Password With Token ─────────────────────────────────────────────
const resetPasswordWithToken = async (req, res) => {
  const { resetToken, newPassword } = req.body;
  if (!resetToken || !newPassword) {
    return res.status(400).json({ message: 'Reset token and new password are required' });
  }

  if (newPassword.length < 6) {
    return res.status(400).json({ message: 'New password must be at least 6 characters long' });
  }

  if (newPassword === '123456') {
    return res.status(400).json({ message: 'Default password "123456" is not allowed.' });
  }

  try {
    const user = await prisma.user.findFirst({
      where: {
        resetToken,
        resetTokenExpires: { gte: new Date() },
      },
    });

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired password reset token' });
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashed,
        passwordChanged: true,
        firstLoginCompleted: true,
        resetToken: null,
        resetTokenExpires: null,
      },
    });

    await createAuditLog(req, 'RESET_PASSWORD_WITH_TOKEN', 'User', user.id, { userId: user.userId });

    res.json({ message: 'Password reset successfully. You can now login with your new password.' });
  } catch (error) {
    res.status(500).json({ message: 'Server error resetting password', error: error.message });
  }
};

// ── Admin: Reset any user's password ─────────────────────────────────────
const resetPassword = async (req, res) => {
  const { targetUserId } = req.params;
  const { newPassword } = req.body;
  try {
    const target = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target) return res.status(404).json({ message: 'User not found' });

    const defaultNewPass = newPassword || '123456';
    const hashed = await bcrypt.hash(defaultNewPass, 10);
    
    // Reset user password & reset passwordChanged flag if reset to default 123456
    await prisma.user.update({
      where: { id: targetUserId },
      data: {
        password: hashed,
        passwordChanged: defaultNewPass !== '123456',
        firstLoginCompleted: defaultNewPass !== '123456',
        resetToken: null,
        resetTokenExpires: null,
      },
    });

    await createAuditLog(req, 'ADMIN_RESET_PASSWORD', 'User', targetUserId, { targetUserId: target.userId });
    res.json({ message: `Password reset successfully for ${target.name}` });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// ── Logout ────────────────────────────────────────────────────────────────
const logout = async (req, res) => {
  try {
    if (req.user) {
      await createAuditLog(req, 'LOGOUT', 'User', req.user.id, { userId: req.user.userId });
    }
  } catch (_) {}
  res.json({ message: 'Logout successful' });
};

module.exports = {
  login,
  getMe,
  updateProfile,
  changePassword,
  forgotPassword,
  resetPasswordWithToken,
  resetPassword,
  logout,
};


