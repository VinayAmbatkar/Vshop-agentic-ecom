// Mounts every API router under /api.
const express = require('express');
const { agentLimiter, searchLimiter } = require('../middlewares/rateLimit');

const router = express.Router();

router.use('/user', require('./user'));
router.use('/category', require('./categories'));
router.use('/products', require('./products'));
router.use('/imageUpload', require('./imageUpload'));
router.use('/productWeight', require('./productWeight'));
router.use('/productRAMS', require('./productRAMS'));
router.use('/productSIZE', require('./productSize'));
router.use('/productReviews', require('./productReviews'));
router.use('/cart', require('./cart'));
router.use('/my-list', require('./myList'));
router.use('/orders', require('./orders'));
router.use('/homeBanner', require('./homeBanner'));
router.use('/search', searchLimiter, require('./search'));
router.use('/banners', require('./banners'));
router.use('/homeSideBanners', require('./homeSideBanner'));
router.use('/homeBottomBanners', require('./homeBottomBanner'));
router.use('/agent', agentLimiter, require('./agent'));

module.exports = router;
