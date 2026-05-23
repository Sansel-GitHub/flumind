/**
 * 积分路由
 * 定义积分相关的 API 端点
 * 
 * 需求：4.6
 */

const express = require('express');
const router = express.Router();
const creditsController = require('../controllers/creditsController');
const { authenticateToken } = require('../middlewares/auth');

// 获取当前积分
router.get('/current', authenticateToken, creditsController.getCurrentCredits);

// 获取积分交易历史
router.get('/transactions', authenticateToken, creditsController.getCreditTransactions);

module.exports = router;
