/**
 * 每日积分重置定时任务
 * 每天 UTC 00:00 执行，重置所有用户的每日积分
 */

const { sequelize, User, CreditTransaction } = require('../models');

// 配置常量
const FREE_USER_CREDITS = 100;
const MEMBER_CREDITS = 1000;

/**
 * 获取今天的日期字符串 (YYYY-MM-DD)
 */
function getTodayDateString() {
  const today = new Date();
  return today.toISOString().split('T')[0];
}

/**
 * 重置单个用户的每日积分
 */
async function resetUserCredits(user, transaction) {
  const today = getTodayDateString();
  
  // 检查是否需要重置
  if (user.credits_last_reset_date === today) {
    return { skipped: true, reason: '今天已重置' };
  }
  
  // 确定积分配额
  const quota = user.is_member ? MEMBER_CREDITS : FREE_USER_CREDITS;
  
  // 更新用户积分
  await user.update({
    daily_credits: quota,
    daily_credits_quota: quota,
    credits_last_reset_date: today
  }, { transaction });
  
  // 记录积分交易
  await CreditTransaction.create({
    userId: user.id,
    amount: quota,
    type: 'daily_reset',
    description: '每日积分重置',
    balanceAfter: quota
  }, { transaction });
  
  return { skipped: false, quota };
}

/**
 * 重置所有用户的每日积分
 */
async function resetAllUsersCredits() {
  const startTime = Date.now();
  console.log(`[${new Date().toISOString()}] 开始每日积分重置任务...\n`);
  
  const transaction = await sequelize.transaction();
  
  try {
    // 获取所有用户
    const users = await User.findAll({ transaction });
    console.log(`找到 ${users.length} 个用户\n`);
    
    let resetCount = 0;
    let skippedCount = 0;
    let errorCount = 0;
    
    // 逐个处理用户
    for (const user of users) {
      try {
        const result = await resetUserCredits(user, transaction);
        
        if (result.skipped) {
          skippedCount++;
          console.log(`⏭️  用户 ${user.id} - ${result.reason}`);
        } else {
          resetCount++;
          console.log(`✅ 用户 ${user.id} - 重置为 ${result.quota} 积分`);
        }
      } catch (error) {
        errorCount++;
        console.error(`❌ 用户 ${user.id} - 错误: ${error.message}`);
      }
    }
    
    // 提交事务
    await transaction.commit();
    
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    
    console.log('\n任务完成！');
    console.log('='.repeat(50));
    console.log(`总用户数: ${users.length}`);
    console.log(`已重置: ${resetCount}`);
    console.log(`已跳过: ${skippedCount}`);
    console.log(`错误: ${errorCount}`);
    console.log(`耗时: ${duration}秒`);
    console.log('='.repeat(50));
    
    if (errorCount > 0) {
      console.warn('\n⚠️  部分用户重置失败');
      process.exit(1);
    }
    
    console.log(`\n[${new Date().toISOString()}] 任务成功完成`);
    process.exit(0);
  } catch (error) {
    await transaction.rollback();
    console.error(`\n[${new Date().toISOString()}] ❌ 任务失败:`, error);
    process.exit(1);
  }
}

// 主程序
if (require.main === module) {
  resetAllUsersCredits();
}

module.exports = {
  resetAllUsersCredits,
  resetUserCredits
};
