/**
 * 积分控制器
 * 处理积分相关的 HTTP 请求
 * 
 * 需求：4.6
 */

const creditsService = require('../services/creditsService');

class CreditsController {
  /**
   * 获取当前积分
   * GET /api/credits/current
   */
  async getCurrentCredits(req, res) {
    try {
      const userId = req.user.id;

      const credits = await creditsService.getCurrentCredits(userId);

      res.json({
        success: true,
        data: credits
      });
    } catch (error) {
      console.error('[CreditsController] 获取当前积分失败:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_CURRENT_CREDITS_ERROR',
          message: error.message || '获取当前积分失败'
        }
      });
    }
  }

  /**
   * 获取积分交易历史
   * GET /api/credits/transactions
   */
  async getCreditTransactions(req, res) {
    try {
      const userId = req.user.id;
      const { limit = 50, offset = 0 } = req.query;

      const transactions = await creditsService.getCreditTransactions(userId, {
        limit: parseInt(limit),
        offset: parseInt(offset)
      });

      res.json({
        success: true,
        data: {
          transactions,
          pagination: {
            limit: parseInt(limit),
            offset: parseInt(offset),
            total: transactions.length
          }
        }
      });
    } catch (error) {
      console.error('[CreditsController] 获取积分交易历史失败:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_CREDIT_TRANSACTIONS_ERROR',
          message: error.message || '获取积分交易历史失败'
        }
      });
    }
  }
}

module.exports = new CreditsController();
