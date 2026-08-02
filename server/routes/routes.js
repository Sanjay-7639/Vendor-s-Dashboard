const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { validateRequest } = require('../middleware/validate');
const { createRoute, getRoutes, updateRoute, deleteRoute, getRouteSummary } = require('../controllers/routeController');
const { auth, authorize } = require('../middleware/auth');

const routeValidation = [
  body('name').notEmpty().withMessage('Route name is required'),
  validateRequest
];

router.get('/summary', auth, authorize(['ADMIN', 'SUPERVISOR']), getRouteSummary);
router.post('/', [auth, authorize(['ADMIN']), ...routeValidation], createRoute);
router.get('/', auth, authorize(['ADMIN', 'SUPERVISOR']), getRoutes);
router.put('/:id', [auth, authorize(['ADMIN']), ...routeValidation], updateRoute);
router.delete('/:id', auth, authorize(['ADMIN']), deleteRoute);

module.exports = router;

