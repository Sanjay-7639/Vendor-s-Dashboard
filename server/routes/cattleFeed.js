const express = require('express');
const router = express.Router();
const { auth, authorize } = require('../middleware/auth');
const { getCattleFeeds, createCattleFeed, deleteCattleFeed } = require('../controllers/cattleFeedController');

router.get('/', auth, authorize(['ADMIN', 'SUPERVISOR', 'VENDOR']), getCattleFeeds);
router.post('/', auth, authorize(['ADMIN', 'SUPERVISOR']), createCattleFeed);
router.delete('/:id', auth, authorize(['ADMIN', 'SUPERVISOR']), deleteCattleFeed);

module.exports = router;
