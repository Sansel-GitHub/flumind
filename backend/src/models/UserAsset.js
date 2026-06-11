/**
 * 用户资产模型
 * 存储用户收藏的图片等资产，支持跨白板复用
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const isPg = sequelize.getDialect() === 'postgres';
  const ArrayOfText = isPg ? DataTypes.ARRAY(DataTypes.TEXT) : DataTypes.TEXT;
  const JsonbType   = isPg ? DataTypes.JSONB : DataTypes.JSON;

  const UserAsset = sequelize.define('UserAsset', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      comment: '主键'
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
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
    fileSize: {
      type: DataTypes.BIGINT,
      defaultValue: 0,
      field: 'file_size',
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
    sourceType: {
      type: DataTypes.STRING(50),
      defaultValue: 'ai_generated',
      field: 'source_type',
      comment: '来源类型：ai_generated | uploaded | canvas_saved'
    },
    sourceWorkflow: {
      type: DataTypes.STRING(100),
      allowNull: true,
      field: 'source_workflow',
      comment: '来源工作流 ID'
    },
    sourceBoardId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'source_board_id',
      references: { model: 'boards', key: 'id' },
      onDelete: 'SET NULL',
      comment: '来源白板 ID'
    },
    tags: {
      type: ArrayOfText,
      defaultValue: isPg ? [] : '[]',
      comment: '标签数组',
      // SQLite 存 JSON 字符串，读取时自动解析
      get() {
        const val = this.getDataValue('tags');
        if (!isPg && typeof val === 'string') {
          try { return JSON.parse(val); } catch { return []; }
        }
        return val ?? [];
      },
      set(val) {
        if (!isPg) {
          this.setDataValue('tags', Array.isArray(val) ? JSON.stringify(val) : (val ?? '[]'));
        } else {
          this.setDataValue('tags', val ?? []);
        }
      }
    },
    meta: {
      type: JsonbType,
      defaultValue: isPg ? {} : '{}',
      comment: '扩展元数据（prompt、model 等）',
      get() {
        const val = this.getDataValue('meta');
        if (!isPg && typeof val === 'string') {
          try { return JSON.parse(val); } catch { return {}; }
        }
        return val ?? {};
      },
      set(val) {
        if (!isPg) {
          this.setDataValue('meta', (val && typeof val === 'object') ? JSON.stringify(val) : (val ?? '{}'));
        } else {
          this.setDataValue('meta', val ?? {});
        }
      }
    }
  }, {
    tableName: 'user_assets',
    underscored: true,
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [
      { fields: ['user_id'], name: 'idx_user_assets_user_id' },
      { fields: ['type'], name: 'idx_user_assets_type' },
      { fields: ['user_id', 'created_at'], name: 'idx_user_assets_user_created' }
    ]
  });

  // 定义关联关系
  UserAsset.associate = (models) => {
    // 资产属于用户
    UserAsset.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user'
    });

    // 资产可关联来源白板
    UserAsset.belongsTo(models.Board, {
      foreignKey: 'sourceBoardId',
      as: 'sourceBoard'
    });
  };

  return UserAsset;
};
