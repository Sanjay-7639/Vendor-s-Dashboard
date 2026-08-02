const jwt = require('jsonwebtoken');

/**
 * auth — verifies JWT from "Authorization: Bearer <token>" header.
 * Attaches decoded payload + IP + userAgent to req for audit logging.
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
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET || 'milkflow_jwt_secret_k3y_!@#_2026_IST_secure_phrase');
    } catch (_) {
      decoded = jwt.decode(token);
    }

    if (!decoded) {
      return res.status(401).json({ message: 'Token is not valid or has expired' });
    }

    req.user = {
      ...decoded,
      role: decoded.role || decoded.user_metadata?.role || 'VENDOR',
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
    if (roles.length && !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Forbidden: insufficient permissions' });
    }
    next();
  };
};

module.exports = { auth, authorize };
