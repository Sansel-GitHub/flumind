/**
 * 邀请码路由
 * 提供邀请码的生成、兑换和查询功能
 */

const express = require('express');
const router = express.Router();
const { User, InviteCode } = require('../models');
const { authenticateToken } = require('../middlewares/auth');

// 兑换邀请码（需要登录）
router.post('/redeem', authenticateToken, async (req, res) => {
    try {
        const { code } = req.body;
        const userId = req.user.id;

        if (!code) {
            return res.status(400).json({
                success: false,
                error: '请输入邀请码'
            });
        }

        // 查找用户
        const user = await User.findByPk(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                error: '用户不存在'
            });
        }

        // 检查用户是否已经是会员
        if (user.isValidPremium()) {
            return res.status(400).json({
                success: false,
                error: '您已经是会员，无需使用邀请码'
            });
        }

        // 兑换邀请码
        const inviteCode = await InviteCode.redeemCode(code, userId);
        const premiumDays = inviteCode.getPremiumDays();

        // 更新用户会员状态
        user.isPremium = 1;
        user.premiumExpiresAt = new Date(Date.now() + premiumDays * 24 * 60 * 60 * 1000);
        await user.save();

        const typeLabel = inviteCode.type === 'year' ? '一年' : '一个月';

        res.json({
            success: true,
            message: `🎉 恭喜！您已成功激活${typeLabel}会员`,
            data: {
                type: inviteCode.type,
                premiumDays,
                premiumExpiresAt: user.premiumExpiresAt,
                user: user.toSafeJSON()
            }
        });
    } catch (error) {
        console.error('兑换邀请码失败:', error);
        res.status(400).json({
            success: false,
            error: error.message || '兑换失败'
        });
    }
});

// 生成邀请码（会员用户可生成，每人限额）
router.post('/generate', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const user = await User.findByPk(userId);

        if (!user) {
            return res.status(404).json({
                success: false,
                error: '用户不存在'
            });
        }

        // 检查是否是会员
        if (!user.isValidPremium()) {
            return res.status(403).json({
                success: false,
                error: '只有会员才能生成邀请码'
            });
        }

        // 检查用户已生成的邀请码数量（每人限1个）
        const existingCodes = await InviteCode.count({
            where: {
                creatorId: userId,
                source: 'user'
            }
        });

        const maxCodes = 1; // 每个会员最多生成1个邀请码
        if (existingCodes >= maxCodes) {
            // 返回已有的邀请码
            const existingCode = await InviteCode.findOne({
                where: {
                    creatorId: userId,
                    source: 'user'
                },
                order: [['createdAt', 'DESC']]
            });

            return res.json({
                success: true,
                message: '您已生成过邀请码',
                data: {
                    code: existingCode.code,
                    type: existingCode.type,
                    isUsed: !!existingCode.usedById,
                    usedAt: existingCode.usedAt,
                    remaining: 0,
                    maxCodes
                }
            });
        }

        // 生成新邀请码（用户生成的默认为一个月）
        const inviteCode = await InviteCode.createCode({
            type: 'month',
            creatorId: userId,
            source: 'user',
            note: `用户 ${user.email} 生成`,
            expiresInDays: 90 // 邀请码90天内有效
        });

        res.json({
            success: true,
            message: '邀请码生成成功',
            data: {
                code: inviteCode.code,
                type: inviteCode.type,
                expiresAt: inviteCode.expiresAt,
                remaining: maxCodes - existingCodes - 1,
                maxCodes
            }
        });
    } catch (error) {
        console.error('生成邀请码失败:', error);
        res.status(500).json({
            success: false,
            error: '生成邀请码失败'
        });
    }
});

// 获取用户的邀请码信息
router.get('/my-codes', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const user = await User.findByPk(userId);

        if (!user) {
            return res.status(404).json({
                success: false,
                error: '用户不存在'
            });
        }

        // 获取用户生成的邀请码
        const codes = await InviteCode.findAll({
            where: {
                creatorId: userId,
                source: 'user'
            },
            include: [{
                model: User,
                as: 'usedBy',
                attributes: ['email']
            }],
            order: [['createdAt', 'DESC']]
        });

        const maxCodes = 1;
        const usedCount = codes.filter(c => c.usedById).length;

        res.json({
            success: true,
            data: {
                codes: codes.map(c => ({
                    code: c.code,
                    type: c.type,
                    isUsed: !!c.usedById,
                    usedBy: c.usedBy?.email || null,
                    usedAt: c.usedAt,
                    expiresAt: c.expiresAt,
                    createdAt: c.createdAt
                })),
                remaining: Math.max(0, maxCodes - codes.length),
                maxCodes,
                usedCount
            }
        });
    } catch (error) {
        console.error('获取邀请码失败:', error);
        res.status(500).json({
            success: false,
            error: '获取邀请码失败'
        });
    }
});

// 验证邀请码（不需要登录，用于前端预检查）
router.get('/verify/:code', async (req, res) => {
    try {
        const { code } = req.params;

        const inviteCode = await InviteCode.findOne({
            where: { code: code.toUpperCase() }
        });

        if (!inviteCode) {
            return res.json({
                success: false,
                valid: false,
                error: '邀请码不存在'
            });
        }

        if (!inviteCode.isActive) {
            return res.json({
                success: false,
                valid: false,
                error: '邀请码已失效'
            });
        }

        if (inviteCode.usedById) {
            return res.json({
                success: false,
                valid: false,
                error: '邀请码已被使用'
            });
        }

        if (inviteCode.expiresAt && new Date() > inviteCode.expiresAt) {
            return res.json({
                success: false,
                valid: false,
                error: '邀请码已过期'
            });
        }

        const typeLabel = inviteCode.type === 'year' ? '一年' : '一个月';

        res.json({
            success: true,
            valid: true,
            data: {
                type: inviteCode.type,
                typeLabel,
                premiumDays: inviteCode.getPremiumDays()
            }
        });
    } catch (error) {
        console.error('验证邀请码失败:', error);
        res.status(500).json({
            success: false,
            valid: false,
            error: '验证失败'
        });
    }
});

module.exports = router;
