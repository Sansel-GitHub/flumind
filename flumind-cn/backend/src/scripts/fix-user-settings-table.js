#!/usr/bin/env node

/**
 * 修复 user_settings 表的字段类型
 * 将 enable_notifications 和 enable_auto_open_urls 从 SMALLINT 改为 BOOLEAN
 */

const { sequelize } = require('../config/database');

async function fixUserSettingsTable() {
  try {
    console.log('开始修复 user_settings 表...');

    // 测试数据库连接
    await sequelize.authenticate();
    console.log('✓ 数据库连接成功');

    // 修改字段类型
    console.log('修改 enable_notifications 字段类型...');
    await sequelize.query(`
      ALTER TABLE user_settings 
      ALTER COLUMN enable_notifications TYPE BOOLEAN 
      USING CASE 
        WHEN enable_notifications = 0 THEN FALSE 
        ELSE TRUE 
      END;
    `);
    console.log('✓ enable_notifications 字段类型已修改为 BOOLEAN');

    console.log('修改 enable_auto_open_urls 字段类型...');
    await sequelize.query(`
      ALTER TABLE user_settings 
      ALTER COLUMN enable_auto_open_urls TYPE BOOLEAN 
      USING CASE 
        WHEN enable_auto_open_urls = 0 THEN FALSE 
        ELSE TRUE 
      END;
    `);
    console.log('✓ enable_auto_open_urls 字段类型已修改为 BOOLEAN');

    // 验证修改结果
    const [results] = await sequelize.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'user_settings' 
      AND column_name IN ('enable_notifications', 'enable_auto_open_urls');
    `);

    console.log('\n当前字段类型:');
    results.forEach(row => {
      console.log(`  ${row.column_name}: ${row.data_type}`);
    });

    console.log('\n✅ user_settings 表修复完成！');
    process.exit(0);

  } catch (error) {
    console.error('❌ 修复失败:', error);
    process.exit(1);
  }
}

fixUserSettingsTable();
