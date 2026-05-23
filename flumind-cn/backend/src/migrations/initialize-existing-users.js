/**
 * 现有用户数据迁移脚本
 * 为现有用户初始化权限系统优化的新字段
 */

const { sequelize, User, Referral } = require('../models');
const crypto = require('crypto');

// 配置常量
const FREE_USER_STORAGE = 50 * 1024 * 1024; // 50MB
const MEMBER_STORAGE = 1024 * 1024 * 1024; // 1GB
const FREE_USER_CREDITS = 100;
const MEMBER_CREDITS = 1000;

/**
 * 生成唯一的邀请码
 */
function generateUniqueReferralCode() {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

/**
 * 获取今天的日期字符串 (YYYY-MM-DD)
 */
function getTodayDateString() {
  const today = new Date();
  return today.toISOString().split('T')[0];
}

/**
 * 初始化单个用户的新字段
 */
async function initializeUser(user, transaction) {
  const updates = {};
  
  // 1. 生成邀请码（如果没有）
  if (!user.referralCode) {
    let referralCode;
    let isUnique = false;
    let attempts = 0;
    
    while (!isUnique && attempts < 10) {
      referralCode = generateUniqueReferralCode();
      const existing = await User.findOne({
        where: { referralCode: referralCode },
        transaction
      });
      
      if (!existing) {
        isUnique = true;
      }
      attempts++;
    }
    
    if (!isUnique) {
      throw new Error(`无法为用户 ${user.id} 生成唯一邀请码`);
    }
    
    updates.referralCode = referralCode;
  }
  
  // 2. 初始化存储配额
  if (user.baseStorageQuota === null || user.baseStorageQuota === undefined) {
    // 根据用户类型设置基础配额
    updates.baseStorageQuota = user.isMember ? MEMBER_STORAGE : FREE_USER_STORAGE;
  }
  
  // 3. 初始化邀请奖励存储
  if (user.bonusStorage === null || user.bonusStorage === undefined) {
    // 计算用户已有的邀请奖励
    const referralCount = await Referral.count({
      where: { referrer_id: user.id },
      transaction
    });
    
    updates.bonusStorage = referralCount * 10 * 1024 * 1024; // 每个邀请 10MB
  }
  
  // 4. 初始化已使用存储
  if (user.usedStorage === null || user.usedStorage === undefined) {
    // 如果有旧的 storageUsed 字段，迁移过来
    updates.usedStorage = user.storageUsed || 0;
  }
  
  // 5. 初始化会员状态
  if (user.isMember === null || user.isMember === undefined) {
    updates.isMember = false;
  }
  
  // 6. 初始化每日积分配额
  if (user.dailyCreditsQuota === null || user.dailyCreditsQuota === undefined) {
    updates.dailyCreditsQuota = user.isMember ? MEMBER_CREDITS : FREE_USER_CREDITS;
  }
  
  // 7. 初始化当前积分
  if (user.dailyCredits === null || user.dailyCredits === undefined) {
    updates.dailyCredits = updates.dailyCreditsQuota || user.dailyCreditsQuota || FREE_USER_CREDITS;
  }
  
  // 8. 初始化积分重置日期
  if (!user.creditsLastResetDate) {
    updates.creditsLastResetDate = getTodayDateString();
  }
  
  // 更新用户
  if (Object.keys(updates).length > 0) {
    await user.update(updates, { transaction });
    return true;
  }
  
  return false;
}

/**
 * 主迁移函数
 */
async function migrateExistingUsers() {
  console.log('开始迁移现有用户数据...\n');
  
  const transaction = await sequelize.transaction();
  
  try {
    // 获取所有用户
    const users = await User.findAll({ transaction });
    console.log(`找到 ${users.length} 个用户需要迁移\n`);
    
    let updatedCount = 0;
    let skippedCount = 0;
    let errorCount = 0;
    
    // 逐个处理用户
    for (const user of users) {
      try {
        const updated = await initializeUser(user, transaction);
        
        if (updated) {
          updatedCount++;
          console.log(`✅ 用户 ${user.id} (${user.email}) - 已更新`);
        } else {
          skippedCount++;
          console.log(`⏭️  用户 ${user.id} (${user.email}) - 已跳过（数据完整）`);
        }
      } catch (error) {
        errorCount++;
        console.error(`❌ 用户 ${user.id} (${user.email}) - 错误: ${error.message}`);
      }
    }
    
    // 提交事务
    await transaction.commit();
    
    console.log('\n迁移完成！');
    console.log('='.repeat(50));
    console.log(`总用户数: ${users.length}`);
    console.log(`已更新: ${updatedCount}`);
    console.log(`已跳过: ${skippedCount}`);
    console.log(`错误: ${errorCount}`);
    console.log('='.repeat(50));
    
    if (errorCount > 0) {
      console.warn('\n⚠️  部分用户迁移失败，请检查错误日志');
      process.exit(1);
    }
    
    process.exit(0);
  } catch (error) {
    await transaction.rollback();
    console.error('\n❌ 迁移失败:', error);
    process.exit(1);
  }
}

/**
 * 验证迁移结果
 */
async function verifyMigration() {
  console.log('\n验证迁移结果...\n');
  
  try {
    const users = await User.findAll();
    
    let validCount = 0;
    let invalidCount = 0;
    
    for (const user of users) {
      const issues = [];
      
      if (!user.referralCode) issues.push('缺少邀请码');
      if (user.baseStorageQuota === null) issues.push('缺少基础配额');
      if (user.bonusStorage === null) issues.push('缺少奖励存储');
      if (user.usedStorage === null) issues.push('缺少已使用存储');
      if (user.isMember === null) issues.push('缺少会员状态');
      if (user.dailyCreditsQuota === null) issues.push('缺少积分配额');
      if (user.dailyCredits === null) issues.push('缺少当前积分');
      if (!user.creditsLastResetDate) issues.push('缺少重置日期');
      
      if (issues.length === 0) {
        validCount++;
      } else {
        invalidCount++;
        console.log(`❌ 用户 ${user.id}: ${issues.join(', ')}`);
      }
    }
    
    console.log('\n验证结果:');
    console.log('='.repeat(50));
    console.log(`有效用户: ${validCount}`);
    console.log(`无效用户: ${invalidCount}`);
    console.log('='.repeat(50));
    
    if (invalidCount > 0) {
      console.warn('\n⚠️  部分用户数据不完整');
      process.exit(1);
    } else {
      console.log('\n✅ 所有用户数据完整！');
      process.exit(0);
    }
  } catch (error) {
    console.error('\n❌ 验证失败:', error);
    process.exit(1);
  }
}

// 主程序
if (require.main === module) {
  const command = process.argv[2];
  
  if (command === 'verify') {
    verifyMigration();
  } else {
    migrateExistingUsers();
  }
}

module.exports = {
  migrateExistingUsers,
  verifyMigration
};
