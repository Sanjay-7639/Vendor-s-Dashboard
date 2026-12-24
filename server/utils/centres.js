// Existing Route IDs stay authoritative. These aliases only affect display.
const aliases = {
  K50: ['UDUMBIAM','K50','K50UDUMBIAM','UDUMBIAMK50'],
  K101: ['101LATHUVADI','K101','K101LATHUVADI','LATHUVADIK101','LATHUVADI101'],
  J50: ['J50LATHUVADI','J50','LATHUVADIJ50'],
};
function centreLabel(name) {
  const key = name.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const code = Object.keys(aliases).find(k => aliases[k].includes(key));
  return code ? code + ' · ' + (code === 'K50' ? 'Udumbiam' : 'Lathuvadi') : name;
}
function routeScope(user) {
  return user.role === 'ADMIN' ? {} : { supervisorId: user.id };
}
function memberKey(value) {
  return String(value ?? '').trim().toUpperCase().replace(/^0+(?=\d+$)/, '');
}

// Resolve the actual route for every operator request. Never trust the display code.
async function requireCentre(req, res, next) {
  if (req.user.role === 'VENDOR') return next();
  const routeId = req.method === 'POST' ? req.body?.routeId : req.query.routeId;
  if (typeof routeId !== 'string' || !routeId.trim()) {
    return res.status(400).json({ message: 'Select a collection centre first.' });
  }
  const centre = await require('./prisma').route.findFirst({
    where: { id: routeId, ...routeScope(req.user) }, select: { id: true },
  });
  if (!centre) return res.status(403).json({ message: 'Centre unavailable for this account.' });
  req.centreId = centre.id;
  next();
}
module.exports = { centreLabel, routeScope, memberKey, requireCentre };
