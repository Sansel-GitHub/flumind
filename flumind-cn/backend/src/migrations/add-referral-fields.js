/**
 * 添加邀请裂变字段到 invite_codes 表
 * 运行方式: node backend/src/migrations/add-referral-fields.js
 */

const { Sequelize } = require('sequelize');
const path = require('path');

// 数据库配置
const dbPath = path.join(__dirname, '../../data/flumind.sqlite');
const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: dbPath,
  logging: console.log
});

async function migrate() {
  try {
    console.log('开始迁移：添加邀请裂变字段...');

    // 检查字段是否已存在
    const [results] = await sequelize.query(`PRAGMA table_info(invite_codes)`);
    const columns = results.map(col => col.name);
    
    console.log('当前字段:', columns);

    // 添加 is_referral_code 字段
    if (!columns.includes('is_referral_code')) {
      console.log('添加 is_referral_code 字段...');
      await sequelize.query(`
        ALTER TABLE invite_codes 
        ADD COLUMN is_referral_code INTEGER DEFAULT 0
      `);
      console.log('✓ is_referral_code 字段已添加');
    } else {
      console.log('✓ is_referral_code 字段已存在');
    }

    // 添加 referral_reward_days 字段
    if (!columns.includes('referral_reward_days')) {
      console.log('添加 referral_reward_days 字段...');
      await sequelize.query(`
        ALTER TABLE invite_codes 
        ADD COLUMN referral_reward_days INTEGER DEFAULT 30
      `);
      console.log('✓ referral_reward_days 字段已添加');
    } else {
      console.log('✓ referral_reward_days 字段已存在');
    }

    console.log('迁移完成！');
    process.exit(0);

  } catch (error) {
    console.error('迁移失败:', error);
    process.exit(1);
  }
}

migrate();
