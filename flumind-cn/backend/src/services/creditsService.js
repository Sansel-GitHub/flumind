/**
 * 积分服务
 * 处理用户积分管理、积分扣除、每日重置
 * 
 * 需求：4.1, 4.3, 4.5
 */

const { sequelize } = require('../config/database');
const { User } = require('../models');

class CreditsService {
  /**
   * 检查用户积分是否足够
   * @param {string} userId - 用户ID
   * @param {number} requiredCredits - 需要的积分数
   * @returns {Promise<{sufficient: boolean, currentCredits: number, required: number}>}
   */
  async checkCredits(userId, requiredCredits) {
    try {
      const user = await User.findByPk(userId);
      if (!user) {
        throw new Error('用户不存在');
      }

      // 检查是否需要重置积分
      await this.checkAndResetDailyCredits(user);

      // 重新获取用户数据（可能已更新）
      await user.reload();

      const currentCredits = parseInt(user.dailyCredits) || 0;
      const sufficient = currentCredits >= requiredCredits;

      return {
        sufficient,
        currentCredits,
        required: requiredCredits
      };
    } catch (error) {
      console.error('[Credits] 检查积分失败:', error);
      throw error;
    }
  }

  /**
   * 扣除积分
   * @param {string} userId - 用户ID
   * @param {number} amount - 扣除的积分数
   * @param {string} operation - 操作类型
   * @returns {Promise<{success: boolean, remainingCredits: number}>}
   */
  async deductCredits(userId, amount, operation) {
    const transaction = await sequelize.transaction();

    try {
      // 1. 获取用户信息
      const user = await User.findByPk(userId, { transaction });
      if (!user) {
        throw new Error('用户不存在');
      }

      // 2. 检查是否需要重置积分（日期变更）
      await this.checkAndResetDailyCredits(user, transaction);

      // 3. 重新获取用户数据
      await user.reload({ transaction });

      // 4. 检查积分是否足够
      const currentCredits = parseInt(user.dailyCredits) || 0;
      if (currentCredits < amount) {
        throw new Error('今日积分额度已用完');
      }

      // 5. 扣除积分
      await user.decrement('dailyCredits', {
        by: amount,
        transaction
      });

      // 6. 记录积分交易
      await sequelize.models.CreditTransaction.create({
        userId: userId,
        amount: -amount, // 负数表示消耗
        operation: operation
      }, { transaction });

      await transaction.commit();

      const remainingCredits = currentCredits - amount;
      console.log(`[Credits] 用户 ${userId} 扣除 ${amount} 积分，操作: ${operation}，剩余: ${remainingCredits}`);

      return {
        success: true,
        remainingCredits
      };
    } catch (error) {
      await transaction.rollback();
      console.error('[Credits] 扣除积分失败:', error);
      throw error;
    }
  }

  /**
   * 获取用户当前积分
   * @param {string} userId - 用户ID
   * @returns {Promise<{currentCredits: number, dailyQuota: number, lastResetDate: Date}>}
   */
  async getCurrentCredits(userId) {
    try {
      const user = await User.findByPk(userId);
      if (!user) {
        throw new Error('用户不存在');
      }

      // 检查是否需要重置积分
      await this.checkAndResetDailyCredits(user);

      // 重新获取用户数据
      await user.reload();

      return {
        currentCredits: parseInt(user.dailyCredits) || 0,
        dailyQuota: parseInt(user.dailyCreditsQuota) || 100,
        lastResetDate: user.creditsLastResetDate
      };
    } catch (error) {
      console.error('[Credits] 获取当前积分失败:', error);
      throw error;
    }
  }

  /**
   * 重置所有用户的每日积分（定时任务调用）
   * @returns {Promise<void>}
   */
  async resetDailyCredits() {
    try {
      const today = new Date().toISOString().split('T')[0];

      // 批量更新所有用户的积分
      const [affectedCount] = await User.update({
        dailyCredits: sequelize.literal('daily_credits_quota'),
        creditsLastResetDate: today
      }, {
        where: {
          // 只更新需要重置的用户
          [sequelize.Sequelize.Op.or]: [
            { creditsLastResetDate: null },
            { creditsLastResetDate: { [sequelize.Sequelize.Op.lt]: today } }
          ]
        }
      });

      console.log(`[Credits] 每日积分重置完成，影响 ${affectedCount} 个用户`);
    } catch (error) {
      console.error('[Credits] 每日积分重置失败:', error);
      throw error;
    }
  }

  /**
   * 检查并重置用户的每日积分（如果日期变更）
   * @param {Object} user - 用户对象
   * @param {Object} transaction - 数据库事务（可选）
   * @returns {Promise<boolean>} - 是否进行了重置
   */
  async checkAndResetDailyCredits(user, transaction = null) {
    try {
      const today = new Date().toISOString().split('T')[0];
      const lastReset = user.creditsLastResetDate 
        ? new Date(user.creditsLastResetDate).toISOString().split('T')[0]
        : null;

      // 如果日期不同，重置积分
      if (lastReset !== today) {
        await user.update({
          dailyCredits: user.dailyCreditsQuota,
          creditsLastResetDate: today
        }, { transaction });

        console.log(`[Credits] 用户 ${user.id} 积分已重置为 ${user.dailyCreditsQuota}`);
        return true;
      }

      return false;
    } catch (error) {
      console.error('[Credits] 检查并重置积分失败:', error);
      throw error;
    }
  }

  /**
   * 获取用户的积分交易历史
   * @param {string} userId - 用户ID
   * @param {Object} options - 查询选项
   * @param {number} options.limit - 返回记录数限制
   * @param {number} options.offset - 偏移量
   * @returns {Promise<Array>}
   */
  async getCreditTransactions(userId, options = {}) {
    try {
      const { limit = 50, offset = 0 } = options;

      const transactions = await sequelize.models.CreditTransaction.findAll({
        where: { userId },
        order: [['createdAt', 'DESC']],
        limit,
        offset
      });

      return transactions;
    } catch (error) {
      console.error('[Credits] 获取积分交易历史失败:', error);
      throw error;
    }
  }
}

module.exports = new CreditsService();
