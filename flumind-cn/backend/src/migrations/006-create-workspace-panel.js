/**
 * 迁移：创建 AI 工作台面板相关表
 * - workflow_registry：工作流注册表，存储可用的 Dify 工作流配置
 * - user_assets：用户资产表，存储收藏的图片等资产
 *
 * 兼容 PostgreSQL（生产）和 SQLite（本地开发）
 */

const { DataTypes } = require('sequelize');

module.exports = {
  async up(queryInterface, Sequelize) {
    const dialect = queryInterface.sequelize.getDialect();
    const isPg = dialect === 'postgres';

    // SQLite 不支持 ARRAY / JSONB，降级为 TEXT / JSON
    const ArrayOfText = isPg ? DataTypes.ARRAY(DataTypes.TEXT) : DataTypes.TEXT;
    const JsonbType   = isPg ? DataTypes.JSONB : DataTypes.JSON;

    // ── 1. 工作流注册表 ──────────────────────────────────────────────
    console.log('创建 workflow_registry 表...');
    await queryInterface.createTable('workflow_registry', {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        comment: '主键'
      },
      workflow_id: {
        type: DataTypes.STRING(100),
        allowNull: false,
        unique: true,
        comment: 'Dify App ID 或自定义唯一标识'
      },
      name: {
        type: DataTypes.STRING(255),
        allowNull: false,
        comment: '工作流名称'
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true,
        comment: '工作流描述'
      },
      trigger_keywords: {
        type: ArrayOfText,
        defaultValue: isPg ? [] : '[]',
        comment: '意图匹配关键词数组'
      },
      input_schema: {
        type: JsonbType,
        defaultValue: isPg ? {} : '{}',
        comment: '输入参数定义（JSON Schema）'
      },
      output_type: {
        type: DataTypes.STRING(50),
        defaultValue: 'cards',
        comment: '输出类型：cards | images | mixed'
      },
      dify_app_id: {
        type: DataTypes.STRING(255),
        allowNull: true,
        comment: 'Dify 应用 ID'
      },
      dify_api_key: {
        type: DataTypes.STRING(255),
        allowNull: true,
        comment: '工作流独立 API Key（可选，优先于全局配置）'
      },
      is_active: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
        comment: '是否启用'
      },
      credits_cost: {
        type: DataTypes.INTEGER,
        defaultValue: 10,
        comment: '每次执行消耗的积分'
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      },
      updated_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      }
    });

    // ── 2. 用户资产表 ────────────────────────────────────────────────
    console.log('创建 user_assets 表...');
    await queryInterface.createTable('user_assets', {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        comment: '主键'
      },
      user_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
        comment: '所属用户 ID'
      },
      name: {
        type: DataTypes.STRING(255),
        allowNull: false,
        defaultValue: '未命名资产',
        comment: '资产名称'
      },
      type: {
        type: DataTypes.STRING(50),
        allowNull: false,
        defaultValue: 'image',
        comment: '资产类型：image | prompt'
      },
      url: {
        type: DataTypes.TEXT,
        allowNull: false,
        comment: '资产 URL（七牛云 CDN 地址）'
      },
      thumbnail: {
        type: DataTypes.TEXT,
        allowNull: true,
        comment: '缩略图地址'
      },
      file_size: {
        type: DataTypes.BIGINT,
        defaultValue: 0,
        comment: '文件大小（字节）'
      },
      width: {
        type: DataTypes.INTEGER,
        allowNull: true,
        comment: '图片宽度（px）'
      },
      height: {
        type: DataTypes.INTEGER,
        allowNull: true,
        comment: '图片高度（px）'
      },
      source_type: {
        type: DataTypes.STRING(50),
        defaultValue: 'ai_generated',
        comment: '来源类型：ai_generated | uploaded | canvas_saved'
      },
      source_workflow: {
        type: DataTypes.STRING(100),
        allowNull: true,
        comment: '来源工作流 ID'
      },
      source_board_id: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: 'boards', key: 'id' },
        onDelete: 'SET NULL',
        comment: '来源白板 ID'
      },
      tags: {
        type: ArrayOfText,
        defaultValue: isPg ? [] : '[]',
        comment: '标签数组'
      },
      meta: {
        type: JsonbType,
        defaultValue: isPg ? {} : '{}',
        comment: '扩展元数据（prompt、model 等）'
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      },
      updated_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      }
    });

    // 创建索引
    console.log('创建索引...');
    try {
      await queryInterface.addIndex('workflow_registry', ['workflow_id'], { name: 'idx_workflow_registry_id' });
      await queryInterface.addIndex('user_assets', ['user_id'], { name: 'idx_user_assets_user_id' });
      await queryInterface.addIndex('user_assets', ['type'], { name: 'idx_user_assets_type' });
      await queryInterface.addIndex('user_assets', ['user_id', 'created_at'], { name: 'idx_user_assets_user_created' });
    } catch (e) {
      console.warn('创建索引时出现警告（可忽略）:', e.message);
    }

    console.log('✅ workspace panel 表创建完成');
  },

  async down(queryInterface, Sequelize) {
    console.log('回滚 workspace panel 表...');

    try {
      await queryInterface.removeIndex('workflow_registry', 'idx_workflow_registry_id');
      await queryInterface.removeIndex('user_assets', 'idx_user_assets_user_id');
      await queryInterface.removeIndex('user_assets', 'idx_user_assets_type');
      await queryInterface.removeIndex('user_assets', 'idx_user_assets_user_created');
    } catch (e) {
      console.warn('删除索引失败（可能不存在）:', e.message);
    }

    await queryInterface.dropTable('user_assets');
    await queryInterface.dropTable('workflow_registry');

    console.log('✅ workspace panel 表已回滚');
  }
};
