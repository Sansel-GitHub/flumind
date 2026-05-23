/**
 * 后台管理 - 邀请裂变路由
 * 定义管理员邀请管理相关的 API 端点
 */

const express = require('express');
const router = express.Router();
const adminReferralController = require('../controllers/adminReferralController');

// 简单的管理员密码验证（与 admin.js 保持一致）
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'flumind-admin-2026';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'sansel@zhiyubrand.com';

// 管理员认证中间件
const adminAuth = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || authHeader !== `Bearer ${ADMIN_PASSWORD}`) {
        return res.status(401).json({
            success: false,
            error: '需要管理员权限'
        });
    }
    next();
};

// 管理员账号验证中间件（用于敏感操作，如导出数据）
const adminAccountAuth = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || authHeader !== `Bearer ${ADMIN_PASSWORD}`) {
        return res.status(401).json({
            success: false,
            error: '需要管理员权限'
        });
    }
    
    // 验证是否为管理员账号
    const adminEmail = req.headers['x-admin-email'] || req.body.adminEmail || req.query.adminEmail;
    if (!adminEmail || adminEmail !== ADMIN_EMAIL) {
        return res.status(403).json({
            success: false,
            error: '此功能仅限管理员账号使用'
        });
    }
    
    next();
};

// 所有路由都需要管理员权限（除了导出功能，它有额外的账号验证）
router.use((req, res, next) => {
    // 导出路由已经有自己的中间件，跳过
    if (req.path === '/export') {
        return next();
    }
    adminAuth(req, res, next);
});

// 邀请总览
router.get('/overview', adminReferralController.getOverview);

// 邀请记录列表（支持分页、筛选、搜索）
router.get('/records', adminReferralController.getRecords);

// 导出邀请记录（CSV）- 仅限管理员账号
router.get('/export', adminAccountAuth, adminReferralController.exportRecords);

// 撤销邀请记录
router.post('/revoke', adminReferralController.revokeRecord);

module.exports = router;
