/**
 * 邀请服务
 * 处理用户邀请链接生成、邀请关系追踪、邀请奖励发放
 * 
 * 需求：1.1, 1.2, 1.4, 1.5, 2.1, 2.4
 */

const { sequelize } = require('../config/database');
const { User } = require('../models');
const crypto = require('crypto');

class ReferralService {
  /**
   * 生成邀请链接
   * @param {string} userId - 用户ID
   * @returns {Promise<{referralCode: string, referralLink: string}>}
   */
  async generateReferralLink(userId) {
    try {
      // 1. 查找用户
      const user = await User.findByPk(userId);
      if (!user) {
        throw new Error('用户不存在');
      }

      // 2. 检查是否已有 referral_code
      if (user.referralCode) {
        const referralLink = `${process.env.FRONTEND_URL || 'http://localhost:8888'}/register?ref=${user.referralCode}`;
        return {
          referralCode: user.referralCode,
          referralLink
        };
      }

      // 3. 生成唯一的 referral_code（8位短码）
      let referralCode;
      let isUnique = false;
      let attempts = 0;
      const maxAttempts = 10;

      while (!isUnique && attempts < maxAttempts) {
        referralCode = this.generateShortCode();
        
        // 检查唯一性
        const existing = await User.findOne({
          where: { referralCode }
        });
        
        if (!existing) {
          isUnique = true;
        }
        attempts++;
      }

      if (!isUnique) {
        throw new Error('生成邀请码失败，请重试');
      }

      // 4. 更新用户的 referral_code
      await user.update({ referralCode });

      // 5. 返回完整的邀请链接
      const referralLink = `${process.env.FRONTEND_URL || 'http://localhost:8888'}/register?ref=${referralCode}`;
      
      console.log(`[Referral] 为用户 ${userId} 生成邀请码: ${referralCode}`);
      
      return {
        referralCode,
        referralLink
      };
    } catch (error) {
      console.error('[Referral] 生成邀请链接失败:', error);
      throw error;
    }
  }

  /**
   * 处理新用户注册（通过邀请链接）
   * @param {string} referralCode - 邀请码
   * @param {string} newUserId - 新用户ID
   * @returns {Promise<void>}
   */
  async handleRefereeRegistration(referralCode, newUserId) {
    const transaction = await sequelize.transaction();

    try {
      // 1. 查找邀请人
      const referrer = await User.findOne({
        where: { referralCode },
        transaction
      });

      if (!referrer) {
        throw new Error('无效的邀请码');
      }

      // 2. 检查新用户是否已存在邀请关系
      const existingReferral = await sequelize.models.Referral.findOne({
        where: { refereeId: newUserId },
        transaction
      });

      if (existingReferral) {
        console.log(`[Referral] 用户 ${newUserId} 已有邀请关系，跳过`);
        await transaction.rollback();
        return;
      }

      // 3. 创建邀请关系记录
      await sequelize.models.Referral.create({
        referrerId: referrer.id,
        refereeId: newUserId,
        bonusGranted: 10 * 1024 * 1024 // 10MB
      }, { transaction });

      // 4. 发放邀请奖励（10MB）
      const BONUS_STORAGE = 10 * 1024 * 1024; // 10MB in bytes
      await referrer.increment('bonusStorage', {
        by: BONUS_STORAGE,
        transaction
      });

      await transaction.commit();
      
      console.log(`[Referral] 邀请奖励发放成功: ${referrer.email} 邀请了新用户 ${newUserId}，获得 10MB 存储空间`);
    } catch (error) {
      await transaction.rollback();
      console.error('[Referral] 处理邀请注册失败:', error);
      throw error;
    }
  }

  /**
   * 发放邀请奖励（内部方法，已在 handleRefereeRegistration 中处理）
   * @param {string} referrerId - 邀请人ID
   * @returns {Promise<{bonusStorage: number, success: boolean}>}
   */
  async grantReferralReward(referrerId) {
    try {
      const BONUS_STORAGE = 10 * 1024 * 1024; // 10MB in bytes
      
      const user = await User.findByPk(referrerId);
      if (!user) {
        throw new Error('用户不存在');
      }

      await user.increment('bonusStorage', { by: BONUS_STORAGE });

      console.log(`[Referral] 为用户 ${referrerId} 发放 10MB 邀请奖励`);

      return {
        bonusStorage: BONUS_STORAGE,
        success: true
      };
    } catch (error) {
      console.error('[Referral] 发放邀请奖励失败:', error);
      throw error;
    }
  }

  /**
   * 获取用户的邀请统计
   * @param {string} userId - 用户ID
   * @returns {Promise<{totalInvites: number, totalRewardDays: number, records: Array}>}
   */
  async getReferralStats(userId) {
    try {
      // 1. 查询邀请记录数量
      const referralCount = await sequelize.models.Referral.count({
        where: { referrerId: userId }
      });

      // 2. 查询邀请记录详情（用于前端显示）
      const referrals = await sequelize.models.Referral.findAll({
        where: { referrerId: userId },
        include: [{
          model: User,
          as: 'referee',
          attributes: ['email']
        }],
        order: [['createdAt', 'DESC']],
        limit: 50 // 最多返回50条记录
      });

      // 3. 计算总奖励天数（10MB = 1天）
      const totalRewardDays = referralCount; // 每邀请1人 = 1天

      // 4. 格式化邀请记录
      const records = referrals.map(ref => ({
        inviteeEmail: ref.referee?.email || '未知',
        rewardDays: 1, // 每个邀请奖励1天
        createdAt: ref.createdAt
      }));

      return {
        totalInvites: referralCount,
        totalRewardDays: totalRewardDays,
        records: records
      };
    } catch (error) {
      console.error('[Referral] 获取邀请统计失败:', error);
      throw error;
    }
  }

  /**
   * 生成8位短码
   * @returns {string}
   */
  generateShortCode() {
    // 生成8位随机字符串（大小写字母+数字）
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let code = '';
    const randomBytes = crypto.randomBytes(8);
    
    for (let i = 0; i < 8; i++) {
      code += chars[randomBytes[i] % chars.length];
    }
    
    return code;
  }
}

module.exports = new ReferralService();
