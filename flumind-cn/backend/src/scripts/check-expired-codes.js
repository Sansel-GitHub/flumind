/**
 * 邀请码过期检查定时任务
 * 定期检查并更新过期的会员邀请码状态
 */

const { sequelize, InvitationCode } = require('../models');
const { Op } = require('sequelize');

/**
 * 检查并更新过期的邀请码
 */
async function checkExpiredCodes() {
  const startTime = Date.now();
  console.log(`[${new Date().toISOString()}] 开始邀请码过期检查任务...\n`);
  
  const transaction = await sequelize.transaction();
  
  try {
    const now = new Date();
    
    // 查找所有活跃但已过期的邀请码
    const expiredCodes = await InvitationCode.findAll({
      where: {
        status: 'active',
        expires_at: {
          [Op.lt]: now
        }
      },
      transaction
    });
    
    console.log(`找到 ${expiredCodes.length} 个过期的邀请码\n`);
    
    if (expiredCodes.length === 0) {
      await transaction.commit();
      console.log('✅ 没有需要更新的邀请码');
      console.log(`\n[${new Date().toISOString()}] 任务完成`);
      process.exit(0);
      return;
    }
    
    let updatedCount = 0;
    let errorCount = 0;
    
    // 更新过期邀请码的状态
    for (const code of expiredCodes) {
      try {
        await code.update({
          status: 'expired'
        }, { transaction });
        
        updatedCount++;
        console.log(`✅ 邀请码 ${code.code} - 已标记为过期`);
      } catch (error) {
        errorCount++;
        console.error(`❌ 邀请码 ${code.code} - 错误: ${error.message}`);
      }
    }
    
    // 提交事务
    await transaction.commit();
    
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    
    console.log('\n任务完成！');
    console.log('='.repeat(50));
    console.log(`过期邀请码: ${expiredCodes.length}`);
    console.log(`已更新: ${updatedCount}`);
    console.log(`错误: ${errorCount}`);
    console.log(`耗时: ${duration}秒`);
    console.log('='.repeat(50));
    
    if (errorCount > 0) {
      console.warn('\n⚠️  部分邀请码更新失败');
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

/**
 * 获取邀请码统计信息
 */
async function getCodeStatistics() {
  try {
    const stats = await InvitationCode.findAll({
      attributes: [
        'status',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['status']
    });
    
    console.log('\n邀请码统计:');
    console.log('='.repeat(50));
    
    stats.forEach(stat => {
      console.log(`${stat.status}: ${stat.get('count')}`);
    });
    
    console.log('='.repeat(50));
    
    // 查找即将过期的邀请码（7天内）
    const sevenDaysLater = new Date();
    sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);
    
    const soonExpiring = await InvitationCode.count({
      where: {
        status: 'active',
        expires_at: {
          [Op.between]: [new Date(), sevenDaysLater]
        }
      }
    });
    
    console.log(`\n即将过期（7天内）: ${soonExpiring}`);
    
  } catch (error) {
    console.error('获取统计信息失败:', error);
  }
}

// 主程序
if (require.main === module) {
  const command = process.argv[2];
  
  if (command === 'stats') {
    getCodeStatistics().then(() => process.exit(0));
  } else {
    checkExpiredCodes();
  }
}

module.exports = {
  checkExpiredCodes,
  getCodeStatistics
};
