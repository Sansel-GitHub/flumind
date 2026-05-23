/**
 * 数据库迁移脚本：添加 AI 功能相关字段和表
 * 
 * 执行方式：
 * node backend/src/migrations/add-ai-features.js
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const { sequelize } = require('../config/database');
const { QueryInterface } = require('sequelize');

async function up() {
  const queryInterface = sequelize.getQueryInterface();
  const transaction = await sequelize.transaction();

  try {
    console.log('🚀 开始执行 AI 功能数据库迁移...');

    // 1. 检查 boards 表是否存在 is_ai_board 字段
    const boardsTableInfo = await queryInterface.describeTable('boards');
    
    if (!boardsTableInfo.is_ai_board) {
      console.log('📝 添加 is_ai_board 字段到 boards 表...');
      await queryInterface.addColumn(
        'boards',
        'is_ai_board',
        {
          type: sequelize.Sequelize.BOOLEAN,
          defaultValue: false,
          comment: '是否为 AI 画板'
        },
        { transaction }
      );
      console.log('✅ is_ai_board 字段添加成功');
    } else {
      console.log('⏭️  is_ai_board 字段已存在，跳过');
    }

    if (!boardsTableInfo.ai_generation_count) {
      console.log('📝 添加 ai_generation_count 字段到 boards 表...');
      await queryInterface.addColumn(
        'boards',
        'ai_generation_count',
        {
          type: sequelize.Sequelize.INTEGER,
          defaultValue: 0,
          comment: 'AI 生成次数统计'
        },
        { transaction }
      );
      console.log('✅ ai_generation_count 字段添加成功');
    } else {
      console.log('⏭️  ai_generation_count 字段已存在，跳过');
    }

    // 2. 创建 ai_generation_logs 表
    const tables = await queryInterface.showAllTables();
    
    if (!tables.includes('ai_generation_logs')) {
      console.log('📝 创建 ai_generation_logs 表...');
      await queryInterface.createTable(
        'ai_generation_logs',
        {
          id: {
            type: sequelize.Sequelize.UUID,
            defaultValue: sequelize.Sequelize.UUIDV4,
            primaryKey: true,
            comment: 'AI 生成日志唯一标识'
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
            comment: '白板 ID'
          },
          prompt: {
            type: sequelize.Sequelize.TEXT,
            allowNull: false,
            comment: '用户输入的提示词'
          },
          response: {
            type: sequelize.Sequelize.JSONB,
            allowNull: true,
            comment: 'AI 响应数据（JSON格式）'
          },
          node_count: {
            type: sequelize.Sequelize.INTEGER,
            defaultValue: 0,
            comment: '生成的节点数量'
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
          duration: {
            type: sequelize.Sequelize.INTEGER,
            allowNull: true,
            comment: '生成耗时（毫秒）'
          },
          ai_provider: {
            type: sequelize.Sequelize.STRING(50),
            allowNull: true,
            comment: 'AI 服务提供商（zhipu/deepseek）'
          },
          created_at: {
            type: sequelize.Sequelize.DATE,
            defaultValue: sequelize.Sequelize.NOW,
            comment: '创建时间'
          }
        },
        { transaction }
      );
      console.log('✅ ai_generation_logs 表创建成功');

      // 创建索引
      console.log('📝 创建索引...');
      await queryInterface.addIndex(
        'ai_generation_logs',
        ['user_id'],
        { transaction }
      );
      await queryInterface.addIndex(
        'ai_generation_logs',
        ['board_id'],
        { transaction }
      );
      await queryInterface.addIndex(
        'ai_generation_logs',
        ['created_at'],
        { transaction }
      );
      await queryInterface.addIndex(
        'ai_generation_logs',
        ['success'],
        { transaction }
      );
      console.log('✅ 索引创建成功');
    } else {
      console.log('⏭️  ai_generation_logs 表已存在，跳过');
    }

    // 3. 为 boards 表添加 is_ai_board 索引
    console.log('📝 检查并添加 is_ai_board 索引...');
    try {
      await queryInterface.addIndex(
        'boards',
        ['is_ai_board'],
        {
          name: 'boards_is_ai_board',
          transaction
        }
      );
      console.log('✅ is_ai_board 索引添加成功');
    } catch (error) {
      if (error.message.includes('already exists')) {
        console.log('⏭️  is_ai_board 索引已存在，跳过');
      } else {
        throw error;
      }
    }

    await transaction.commit();
    console.log('✅ AI 功能数据库迁移完成！');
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
    console.log('🔄 开始回滚 AI 功能数据库迁移...');

    // 删除 ai_generation_logs 表
    await queryInterface.dropTable('ai_generation_logs', { transaction });
    console.log('✅ ai_generation_logs 表已删除');

    // 删除 boards 表的 AI 相关字段
    await queryInterface.removeColumn('boards', 'is_ai_board', { transaction });
    await queryInterface.removeColumn('boards', 'ai_generation_count', { transaction });
    console.log('✅ boards 表的 AI 字段已删除');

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
