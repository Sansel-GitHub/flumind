/**
 * 反馈路由
 * 处理用户反馈的提交
 */

const express = require('express');
const router = express.Router();
const { Feedback, User } = require('../models');
const { optionalAuth } = require('../middlewares/auth');

/**
 * POST /api/feedback
 * 提交反馈（登录用户和游客都可以）
 */
router.post('/', optionalAuth, async (req, res) => {
  try {
    const { type, content, contact } = req.body;

    // 验证必填字段
    if (!content || content.trim().length < 10) {
      return res.status(400).json({
        success: false,
        error: '反馈内容至少需要10个字符'
      });
    }

    // 验证反馈类型
    const validTypes = ['bug', 'feature', 'general'];
    if (type && !validTypes.includes(type)) {
      return res.status(400).json({
        success: false,
        error: '无效的反馈类型'
      });
    }

    // 创建反馈
    const feedback = await Feedback.create({
      userId: req.user?.id || null,
      type: type || 'general',
      content: content.trim(),
      contact: contact?.trim() || null,
      userAgent: req.headers['user-agent'] || null,
      status: 'pending'
    });

    console.log(`[反馈] 新反馈提交: ${feedback.id}, 类型: ${feedback.type}`);

    res.json({
      success: true,
      data: {
        id: feedback.id,
        message: '感谢您的反馈！'
      }
    });
  } catch (error) {
    console.error('[反馈] 提交失败:', error);
    res.status(500).json({
      success: false,
      error: '提交反馈失败，请稍后重试'
    });
  }
});

module.exports = router;
