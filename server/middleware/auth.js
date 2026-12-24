const jwt = require('jsonwebtoken');

const ALLOWED_ROLES = new Set(['ADMIN', 'SUPERVISOR', 'VENDOR']);

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 16) {
    throw new Error('JWT_SECRET environment variable must be configured (minimum 16 characters).');
  }
  return secret;
}

/**
 * auth — strictly verifies JWT signature and expiration from "Authorization: Bearer <token>".
 * Rejects unsigned, manipulated, or expired tokens with HTTP 401.
 */
const auth = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ')
    ? authHeader.split(' ')[1]
    : null;

  if (!token) {
    return res.status(401).json({ message: 'No token, authorization denied' });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());

    if (!decoded || !decoded.id || !ALLOWED_ROLES.has(decoded.role)) {
      return res.status(401).json({ message: 'Token is not valid or has invalid role claims' });
    }

    req.user = {
      ...decoded,
      role: decoded.role,
      ip: req.ip || req.connection?.remoteAddress || 'unknown',
      userAgent: req.headers['user-agent'] || 'unknown',
    };
    next();
  } catch (err) {
    res.status(401).json({ message: 'Token is not valid or has expired' });
  }
};

/**
 * authorize — checks if req.user.role is in the allowed roles array.
 */
const authorize = (roles = []) => {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Unauthorized' });
    if (!ALLOWED_ROLES.has(req.user.role) || (roles.length && !roles.includes(req.user.role))) {
      return res.status(403).json({ message: 'Forbidden: insufficient permissions' });
    }
    next();
  };
};

module.exports = { auth, authorize, getJwtSecret, ALLOWED_ROLES };
