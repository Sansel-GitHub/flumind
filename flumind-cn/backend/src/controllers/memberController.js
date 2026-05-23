/**
 * 会员控制器
 * 处理会员相关的 HTTP 请求
 * 
 * 需求：6.1, 6.3, 6.4, 6.7
 */

const memberService = require('../services/memberService');

class MemberController {
  /**
   * 生成会员邀请码（管理员）
   * POST /api/admin/invitation-code/generate
   */
  async generateInvitationCode(req, res) {
    try {
      const adminId = req.user.id;
      const { maxUses, expiresAt } = req.body;

      const options = {};
      if (maxUses !== undefined) {
        options.maxUses = parseInt(maxUses);
      }
      if (expiresAt) {
        options.expiresAt = new Date(expiresAt);
      }

      const result = await memberService.generateInvitationCode(adminId, options);

      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      console.error('[MemberController] 生成会员邀请码失败:', error);
      
      if (error.message.includes('权限不足')) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'PERMISSION_DENIED',
            message: error.message
          }
        });
      }

      res.status(500).json({
        success: false,
        error: {
          code: 'GENERATE_INVITATION_CODE_ERROR',
          message: error.message || '生成会员邀请码失败'
        }
      });
    }
  }

  /**
   * 使用邀请码升级会员
   * POST /api/member/redeem
   */
  async redeemInvitationCode(req, res) {
    try {
      const userId = req.user.id;
      const { code } = req.body;

      if (!code) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'MISSING_CODE',
            message: '请提供邀请码'
          }
        });
      }

      const result = await memberService.redeemInvitationCode(userId, code);

      res.json({
        success: true,
        data: result,
        message: '恭喜您成功升级为会员！'
      });
    } catch (error) {
      console.error('[MemberController] 使用邀请码失败:', error);

      // 根据错误类型返回不同的状态码
      if (error.message.includes('邀请码无效') || 
          error.message.includes('已过期') || 
          error.message.includes('已被使用完') ||
          error.message.includes('已经是会员')) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_INVITATION_CODE',
            message: error.message
          }
        });
      }

      res.status(500).json({
        success: false,
        error: {
          code: 'REDEEM_INVITATION_CODE_ERROR',
          message: error.message || '使用邀请码失败'
        }
      });
    }
  }

  /**
   * 查询邀请码状态（管理员）
   * GET /api/admin/invitation-code/:code/stats
   */
  async getInvitationCodeStats(req, res) {
    try {
      const { code } = req.params;

      const stats = await memberService.getInvitationCodeStats(code);

      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      console.error('[MemberController] 查询邀请码状态失败:', error);

      if (error.message.includes('不存在')) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'INVITATION_CODE_NOT_FOUND',
            message: error.message
          }
        });
      }

      res.status(500).json({
        success: false,
        error: {
          code: 'GET_INVITATION_CODE_STATS_ERROR',
          message: error.message || '查询邀请码状态失败'
        }
      });
    }
  }

  /**
   * 验证邀请码（无需登录）
   * GET /api/member/validate/:code
   */
  async validateInvitationCode(req, res) {
    try {
      const { code } = req.params;

      const validation = await memberService.validateInvitationCode(code);

      res.json({
        success: true,
        data: validation
      });
    } catch (error) {
      console.error('[MemberController] 验证邀请码失败:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'VALIDATE_INVITATION_CODE_ERROR',
          message: error.message || '验证邀请码失败'
        }
      });
    }
  }
}

module.exports = new MemberController();
