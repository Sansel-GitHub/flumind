/**
 * 会员服务
 * 处理会员邀请码生成、会员升级、会员权益管理
 * 
 * 需求：6.1, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8
 */

const { sequelize } = require('../config/database');
const { User } = require('../models');
const crypto = require('crypto');

class MemberService {
  /**
   * 生成会员邀请码（仅管理员）
   * @param {string} adminId - 管理员用户ID
   * @param {Object} options - 配置选项
   * @param {number} options.maxUses - 最大使用次数（null 表示无限）
   * @param {Date} options.expiresAt - 过期时间（null 表示永不过期）
   * @returns {Promise<{code: string, maxUses: number|null, expiresAt: Date|null}>}
   */
  async generateInvitationCode(adminId, options = {}) {
    try {
      // 1. 验证管理员权限
      const admin = await User.findByPk(adminId);
      if (!admin) {
        throw new Error('用户不存在');
      }

      if (!admin.isAdmin) {
        throw new Error('权限不足：只有管理员可以生成会员邀请码');
      }

      // 2. 生成唯一的邀请码（12位）
      let code;
      let isUnique = false;
      let attempts = 0;
      const maxAttempts = 10;

      while (!isUnique && attempts < maxAttempts) {
        code = this.generateInvitationCodeString();
        
        // 检查唯一性
        const existing = await sequelize.models.InvitationCode.findOne({
          where: { code }
        });
        
        if (!existing) {
          isUnique = true;
        }
        attempts++;
      }

      if (!isUnique) {
        throw new Error('生成邀请码失败，请重试');
      }

      // 3. 创建邀请码记录
      const invitationCode = await sequelize.models.InvitationCode.create({
        code,
        createdBy: adminId,
        maxUses: options.maxUses || null,
        usedCount: 0,
        expiresAt: options.expiresAt || null,
        status: 'active'
      });

      console.log(`[Member] 管理员 ${adminId} 生成会员邀请码: ${code}`);

      return {
        code: invitationCode.code,
        maxUses: invitationCode.maxUses,
        expiresAt: invitationCode.expiresAt
      };
    } catch (error) {
      console.error('[Member] 生成会员邀请码失败:', error);
      throw error;
    }
  }

  /**
   * 使用邀请码升级会员
   * @param {string} userId - 用户ID
   * @param {string} invitationCode - 邀请码
   * @returns {Promise<{success: boolean, newStorageQuota: number, newDailyCredits: number}>}
   */
  async redeemInvitationCode(userId, invitationCode) {
    const transaction = await sequelize.transaction();

    try {
      // 1. 验证邀请码
      const invitation = await sequelize.models.InvitationCode.findOne({
        where: { code: invitationCode },
        transaction
      });

      if (!invitation) {
        throw new Error('邀请码无效');
      }

      // 2. 检查邀请码状态
      const validation = await this.validateInvitationCode(invitationCode);
      if (!validation.valid) {
        throw new Error(validation.reason);
      }

      // 3. 检查用户是否已是会员
      const user = await User.findByPk(userId, { transaction });
      if (!user) {
        throw new Error('用户不存在');
      }

      if (user.isMember) {
        throw new Error('您已经是会员');
      }

      // 4. 升级用户为会员
      const MEMBER_STORAGE = 1 * 1024 * 1024 * 1024; // 1GB
      const MEMBER_DAILY_CREDITS = 1000; // 会员每日积分

      await user.update({
        isMember: true,
        baseStorageQuota: MEMBER_STORAGE,
        dailyCreditsQuota: MEMBER_DAILY_CREDITS,
        dailyCredits: MEMBER_DAILY_CREDITS, // 立即生效
        memberSince: new Date()
      }, { transaction });

      // 5. 更新邀请码使用次数
      await invitation.increment('usedCount', { transaction });

      // 6. 更新邀请码状态
      if (invitation.maxUses !== null && invitation.usedCount + 1 >= invitation.maxUses) {
        await invitation.update({ status: 'exhausted' }, { transaction });
      }

      // 7. 记录使用历史
      await sequelize.models.InvitationCodeUsage.create({
        code: invitationCode,
        userId: userId,
        usedAt: new Date()
      }, { transaction });

      await transaction.commit();

      console.log(`[Member] 用户 ${userId} 使用邀请码 ${invitationCode} 升级为会员`);

      return {
        success: true,
        newStorageQuota: MEMBER_STORAGE,
        newDailyCredits: MEMBER_DAILY_CREDITS
      };
    } catch (error) {
      await transaction.rollback();
      console.error('[Member] 使用邀请码升级会员失败:', error);
      throw error;
    }
  }

  /**
   * 验证邀请码有效性
   * @param {string} code - 邀请码
   * @returns {Promise<{valid: boolean, reason?: string}>}
   */
  async validateInvitationCode(code) {
    try {
      const invitation = await sequelize.models.InvitationCode.findOne({
        where: { code }
      });

      if (!invitation) {
        return {
          valid: false,
          reason: '邀请码不存在'
        };
      }

      // 检查是否已过期
      if (invitation.expiresAt && new Date() > invitation.expiresAt) {
        // 更新状态为已过期
        await invitation.update({ status: 'expired' });
        return {
          valid: false,
          reason: '邀请码已过期'
        };
      }

      // 检查使用次数
      if (invitation.maxUses !== null && invitation.usedCount >= invitation.maxUses) {
        return {
          valid: false,
          reason: '邀请码已被使用完'
        };
      }

      // 检查状态
      if (invitation.status !== 'active') {
        return {
          valid: false,
          reason: `邀请码状态异常: ${invitation.status}`
        };
      }

      return {
        valid: true
      };
    } catch (error) {
      console.error('[Member] 验证邀请码失败:', error);
      throw error;
    }
  }

  /**
   * 获取邀请码使用情况
   * @param {string} code - 邀请码
   * @returns {Promise<{code: string, usedCount: number, maxUses: number|null, expiresAt: Date|null, status: string}>}
   */
  async getInvitationCodeStats(code) {
    try {
      const invitation = await sequelize.models.InvitationCode.findOne({
        where: { code }
      });

      if (!invitation) {
        throw new Error('邀请码不存在');
      }

      // 检查并更新过期状态
      if (invitation.expiresAt && new Date() > invitation.expiresAt && invitation.status === 'active') {
        await invitation.update({ status: 'expired' });
      }

      return {
        code: invitation.code,
        usedCount: invitation.usedCount,
        maxUses: invitation.maxUses,
        expiresAt: invitation.expiresAt,
        status: invitation.status
      };
    } catch (error) {
      console.error('[Member] 获取邀请码统计失败:', error);
      throw error;
    }
  }

  /**
   * 生成12位邀请码字符串
   * @returns {string}
   */
  generateInvitationCodeString() {
    // 生成12位随机字符串（大写字母+数字，易读）
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 排除易混淆字符 I, O, 0, 1
    let code = '';
    const randomBytes = crypto.randomBytes(12);
    
    for (let i = 0; i < 12; i++) {
      code += chars[randomBytes[i] % chars.length];
    }
    
    // 格式化为 XXXX-XXXX-XXXX
    return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`;
  }
}

module.exports = new MemberService();
