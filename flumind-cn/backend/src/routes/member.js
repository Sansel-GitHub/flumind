/**
 * 会员路由
 * 定义会员相关的 API 端点
 * 
 * 需求：6.1, 6.3, 6.4, 6.7
 */

const express = require('express');
const router = express.Router();
const memberController = require('../controllers/memberController');
const { authenticateToken, requireAdmin } = require('../middlewares/auth');

// 生成会员邀请码（管理员）
router.post('/admin/invitation-code/generate', 
  authenticateToken, 
  requireAdmin, 
  memberController.generateInvitationCode
);

// 查询邀请码状态（管理员）
router.get('/admin/invitation-code/:code/stats', 
  authenticateToken, 
  requireAdmin, 
  memberController.getInvitationCodeStats
);

// 使用邀请码升级会员
router.post('/redeem', 
  authenticateToken, 
  memberController.redeemInvitationCode
);

// 验证邀请码（无需登录）
router.get('/validate/:code', 
  memberController.validateInvitationCode
);

module.exports = router;
