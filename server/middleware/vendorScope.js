/**
 * vendorScope — enforces that a VENDOR can only access their own data.
 *
 * For VENDOR role:
 *  - Sets req.vendorId = req.user.id (always own ID)
 *  - Blocks requests where :vendorId param !== logged-in vendor's id
 *
 * For ADMIN / SUPERVISOR:
 *  - req.vendorId remains null (they can query any vendor)
 */
const vendorScope = (req, res, next) => {
  if (req.user && req.user.role === 'VENDOR') {
    // Force read-only access for VENDOR role on data resources
    const isMutation = ['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method);
    const isAllowedPasswordOrLogout = req.originalUrl.includes('/auth/password') || req.originalUrl.includes('/auth/logout');

    if (isMutation && !isAllowedPasswordOrLogout) {
      return res.status(403).json({
        message: 'Forbidden: Vendors have read-only view access only.',
      });
    }

    // Force all queries to own vendor ID
    req.vendorId = req.user.id;

    // Block path-param access to other vendor's data
    if (req.params.vendorId && req.params.vendorId !== req.user.id) {
      return res.status(403).json({
        message: 'Forbidden: You cannot access another vendor\'s data',
      });
    }

    // Block query-string attempts to read another vendor's data
    if (req.query.vendorId && req.query.vendorId !== req.user.id) {
      return res.status(403).json({
        message: 'Forbidden: You cannot query another vendor\'s data',
      });
    }

    // Override query to always scope to own data
    req.query.vendorId = req.user.id;
  } else {
    req.vendorId = req.query.vendorId || req.params.vendorId || null;
  }

  next();
};

module.exports = { vendorScope };
