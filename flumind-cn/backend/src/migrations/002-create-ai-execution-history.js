/**
 * 创建 AI 执行历史表
 * 用于记录 AI 卡片执行的历史记录，便于审计和分析
 */

const { QueryInterface, DataTypes } = require('sequelize');

module.exports = {
  /**
   * 创建 ai_execution_history 表
   */
  async up(queryInterface, Sequelize) {
    console.log('创建 AI 执行历史表...');
    
    try {
      await queryInterface.createTable('ai_execution_history', {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          comment: '执行记录唯一标识'
        },
        board_id: {
          type: DataTypes.UUID,
          allowNull: false,
          references: {
            model: 'boards',
            key: 'id'
          },
          onDelete: 'CASCADE',
          comment: '关联的画板ID'
        },
        card_id: {
          type: DataTypes.STRING(255),
          allowNull: false,
          comment: '卡片ID（对应 Board.data.cards[].id）'
        },
        prompt_text: {
          type: DataTypes.TEXT,
          allowNull: false,
          comment: '执行的提示词内容'
        },
        result_text: {
          type: DataTypes.TEXT,
          allowNull: true,
          comment: 'AI 生成的结果文本'
        },
        model_name: {
          type: DataTypes.STRING(100),
          allowNull: true,
          comment: '使用的 AI 模型名称'
        },
        tokens_used: {
          type: DataTypes.INTEGER,
          defaultValue: 0,
          comment: '消耗的令牌数量'
        },
        execution_time: {
          type: DataTypes.INTEGER,
          allowNull: true,
          comment: '执行时间（毫秒）'
        },
        status: {
          type: DataTypes.ENUM('completed', 'failed'),
          defaultValue: 'completed',
          comment: '执行状态'
        },
        error_message: {
          type: DataTypes.TEXT,
          allowNull: true,
          comment: '错误信息（如果执行失败）'
        },
        metadata: {
          type: DataTypes.JSONB,
          allowNull: true,
          defaultValue: {},
          comment: '额外的元数据信息'
        },
        created_at: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: DataTypes.NOW,
          comment: '创建时间'
        }
      }, {
        comment: 'AI 执行历史记录表'
      });

      // 创建索引以提高查询性能
      console.log('创建 AI 执行历史表索引...');
      
      // 按画板ID查询的索引
      await queryInterface.addIndex('ai_execution_history', ['board_id'], {
        name: 'idx_ai_execution_history_board_id'
      });

      // 按创建时间查询的索引
      await queryInterface.addIndex('ai_execution_history', ['created_at'], {
        name: 'idx_ai_execution_history_created_at'
      });

      // 按卡片ID查询的索引
      await queryInterface.addIndex('ai_execution_history', ['card_id'], {
        name: 'idx_ai_execution_history_card_id'
      });

      // 按状态查询的索引
      await queryInterface.addIndex('ai_execution_history', ['status'], {
        name: 'idx_ai_execution_history_status'
      });

      // 复合索引：按画板和时间查询
      await queryInterface.addIndex('ai_execution_history', ['board_id', 'created_at'], {
        name: 'idx_ai_execution_history_board_time'
      });

      console.log('✅ AI 执行历史表创建成功');

    } catch (error) {
      console.error('❌ 创建 AI 执行历史表失败:', error.message);
      throw error;
    }
  },

  /**
   * 删除 ai_execution_history 表
   */
  async down(queryInterface, Sequelize) {
    console.log('删除 AI 执行历史表...');
    
    try {
      // 删除索引
      await queryInterface.removeIndex('ai_execution_history', 'idx_ai_execution_history_board_id');
      await queryInterface.removeIndex('ai_execution_history', 'idx_ai_execution_history_created_at');
      await queryInterface.removeIndex('ai_execution_history', 'idx_ai_execution_history_card_id');
      await queryInterface.removeIndex('ai_execution_history', 'idx_ai_execution_history_status');
      await queryInterface.removeIndex('ai_execution_history', 'idx_ai_execution_history_board_time');

      // 删除表
      await queryInterface.dropTable('ai_execution_history');
      
      console.log('✅ AI 执行历史表删除成功');

    } catch (error) {
      console.error('❌ 删除 AI 执行历史表失败:', error.message);
      throw error;
    }
  }
};