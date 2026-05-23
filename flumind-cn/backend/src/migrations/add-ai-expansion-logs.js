/**
 * 数据库迁移脚本：添加 AI 节点追问日志表
 * 
 * 执行方式：
 * node backend/src/migrations/add-ai-expansion-logs.js
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const { sequelize } = require('../config/database');
const { QueryInterface } = require('sequelize');

async function up() {
  const queryInterface = sequelize.getQueryInterface();
  const transaction = await sequelize.transaction();

  try {
    console.log('🚀 开始执行 AI 节点追问日志表迁移...');

    // 检查表是否已存在
    const tables = await queryInterface.showAllTables();
    
    if (!tables.includes('ai_expansion_logs')) {
      console.log('📝 创建 ai_expansion_logs 表...');
      await queryInterface.createTable(
        'ai_expansion_logs',
        {
          id: {
            type: sequelize.Sequelize.UUID,
            defaultValue: sequelize.Sequelize.UUIDV4,
            primaryKey: true,
            comment: 'AI 追问日志唯一标识'
          },
          user_id: {
            type: sequelize.Sequelize.UUID,
            allowNull: false,
            references: {
              model: 'users',
              key: 'id'
            },
            onDelete: 'CASCADE',
            comment: '用户 ID'
          },
          board_id: {
            type: sequelize.Sequelize.UUID,
            allowNull: false,
            references: {
              model: 'boards',
              key: 'id'
            },
            onDelete: 'CASCADE',
            comment: '画板 ID'
          },
          card_id: {
            type: sequelize.Sequelize.STRING(100),
            allowNull: false,
            comment: '节点 ID'
          },
          question: {
            type: sequelize.Sequelize.TEXT,
            allowNull: false,
            comment: '用户追问内容'
          },
          output_format: {
            type: sequelize.Sequelize.STRING(20),
            allowNull: false,
            comment: '输出格式（mindmap/text）'
          },
          context_depth: {
            type: sequelize.Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
            comment: '上下文深度（节点链层数）'
          },
          result_count: {
            type: sequelize.Sequelize.INTEGER,
            allowNull: true,
            comment: '生成的内容块数量'
          },
          duration: {
            type: sequelize.Sequelize.INTEGER,
            allowNull: false,
            comment: '生成耗时（毫秒）'
          },
          success: {
            type: sequelize.Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
            comment: '是否成功生成'
          },
          error_message: {
            type: sequelize.Sequelize.TEXT,
            allowNull: true,
            comment: '错误信息（如果失败）'
          },
          created_at: {
            type: sequelize.Sequelize.DATE,
            defaultValue: sequelize.Sequelize.NOW,
            comment: '创建时间'
          }
        },
        { transaction }
      );
      console.log('✅ ai_expansion_logs 表创建成功');

      // 创建索引
      console.log('📝 创建索引...');
      await queryInterface.addIndex(
        'ai_expansion_logs',
        ['user_id'],
        { transaction }
      );
      await queryInterface.addIndex(
        'ai_expansion_logs',
        ['board_id'],
        { transaction }
      );
      await queryInterface.addIndex(
        'ai_expansion_logs',
        ['created_at'],
        { transaction }
      );
      await queryInterface.addIndex(
        'ai_expansion_logs',
        ['success'],
        { transaction }
      );
      await queryInterface.addIndex(
        'ai_expansion_logs',
        ['user_id', 'created_at'],
        { transaction }
      );
      console.log('✅ 索引创建成功');
    } else {
      console.log('⏭️  ai_expansion_logs 表已存在，跳过');
    }

    await transaction.commit();
    console.log('✅ AI 节点追问日志表迁移完成！');
    return true;
  } catch (error) {
    await transaction.rollback();
    console.error('❌ 数据库迁移失败:', error);
    throw error;
  }
}

async function down() {
  const queryInterface = sequelize.getQueryInterface();
  const transaction = await sequelize.transaction();

  try {
    console.log('🔄 开始回滚 AI 节点追问日志表迁移...');

    // 删除 ai_expansion_logs 表
    await queryInterface.dropTable('ai_expansion_logs', { transaction });
    console.log('✅ ai_expansion_logs 表已删除');

    await transaction.commit();
    console.log('✅ 数据库迁移回滚完成！');
    return true;
  } catch (error) {
    await transaction.rollback();
    console.error('❌ 数据库迁移回滚失败:', error);
    throw error;
  }
}

// 如果直接运行此脚本
if (require.main === module) {
  (async () => {
    try {
      // 测试数据库连接
      await sequelize.authenticate();
      console.log('✅ 数据库连接成功');

      // 执行迁移
      const command = process.argv[2];
      
      if (command === 'down') {
        await down();
      } else {
        await up();
      }

      await sequelize.close();
      process.exit(0);
    } catch (error) {
      console.error('❌ 迁移执行失败:', error);
      await sequelize.close();
      process.exit(1);
    }
  })();
}

module.exports = { up, down };
