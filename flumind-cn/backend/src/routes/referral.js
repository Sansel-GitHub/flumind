/**
 * 邀请裂变路由
 * 定义邀请相关的 API 端点
 * 
 * 需求：2.1
 */

const express = require('express');
const router = express.Router();
const referralController = require('../controllers/referralController');
const { authenticateToken } = require('../middlewares/auth');

// 生成邀请链接（需要登录）
router.post('/generate', authenticateToken, referralController.generateReferralLink);

// 获取邀请统计（需要登录）
router.get('/stats', authenticateToken, referralController.getReferralStats);

// 获取或生成邀请码（需要登录，兼容旧接口）
router.get('/code', authenticateToken, referralController.getReferralCode);

// 验证邀请码（无需登录）
router.get('/validate/:code', referralController.validateReferralCode);

module.exports = router;
