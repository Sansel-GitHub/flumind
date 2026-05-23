/**
 * 邀请控制器
 * 处理邀请相关的 HTTP 请求
 * 
 * 需求：2.1
 */

const referralService = require('../services/referralService');

class ReferralController {
  /**
   * 生成邀请链接
   * POST /api/referral/generate
   */
  async generateReferralLink(req, res) {
    try {
      const userId = req.user.id;

      const result = await referralService.generateReferralLink(userId);

      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      console.error('[ReferralController] 生成邀请链接失败:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'GENERATE_REFERRAL_LINK_ERROR',
          message: error.message || '生成邀请链接失败'
        }
      });
    }
  }

  /**
   * 获取邀请统计
   * GET /api/referral/stats
   */
  async getReferralStats(req, res) {
    try {
      const userId = req.user.id;

      const stats = await referralService.getReferralStats(userId);

      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      console.error('[ReferralController] 获取邀请统计失败:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_REFERRAL_STATS_ERROR',
          message: error.message || '获取邀请统计失败'
        }
      });
    }
  }

  /**
   * 获取或生成邀请码（兼容旧接口）
   * GET /api/referral/code
   */
  async getReferralCode(req, res) {
    try {
      const userId = req.user.id;

      const result = await referralService.generateReferralLink(userId);

      res.json({
        success: true,
        data: {
          code: result.referralCode,
          link: result.referralLink
        }
      });
    } catch (error) {
      console.error('[ReferralController] 获取邀请码失败:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_REFERRAL_CODE_ERROR',
          message: error.message || '获取邀请码失败'
        }
      });
    }
  }

  /**
   * 验证邀请码（无需登录）
   * GET /api/referral/validate/:code
   */
  async validateReferralCode(req, res) {
    try {
      const { code } = req.params;

      const { User } = require('../models');
      const user = await User.findOne({
        where: { referralCode: code }
      });

      if (!user) {
        return res.json({
          success: true,
          data: {
            valid: false,
            message: '邀请码无效'
          }
        });
      }

      res.json({
        success: true,
        data: {
          valid: true,
          message: '邀请码有效'
        }
      });
    } catch (error) {
      console.error('[ReferralController] 验证邀请码失败:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'VALIDATE_REFERRAL_CODE_ERROR',
          message: error.message || '验证邀请码失败'
        }
      });
    }
  }
}

module.exports = new ReferralController();
