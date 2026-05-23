/**
 * 存储路由
 * 定义存储配额相关的 API 端点
 * 
 * 需求：5.4
 */

const express = require('express');
const router = express.Router();
const storageController = require('../controllers/storageController');
const { authenticateToken } = require('../middlewares/auth');

// 获取存储配额详情
router.get('/quota', authenticateToken, storageController.getStorageQuota);

module.exports = router;
