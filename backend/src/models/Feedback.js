/**
 * 反馈模型
 * 存储用户反馈信息
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Feedback = sequelize.define('Feedback', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      comment: '反馈唯一标识'
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'user_id',
      comment: '用户ID（游客可为空）'
    },
    type: {
      type: DataTypes.ENUM('bug', 'feature', 'general'),
      allowNull: false,
      defaultValue: 'general',
      comment: '反馈类型：bug=问题反馈, feature=功能建议, general=其他'
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
      comment: '反馈内容'
    },
    contact: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: '联系方式（邮箱）'
    },
    status: {
      type: DataTypes.ENUM('pending', 'processing', 'resolved', 'closed'),
      defaultValue: 'pending',
      comment: '状态：pending=待处理, processing=处理中, resolved=已解决, closed=已关闭'
    },
    adminNote: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'admin_note',
      comment: '管理员备注'
    },
    userAgent: {
      type: DataTypes.STRING(500),
      allowNull: true,
      field: 'user_agent',
      comment: '用户浏览器信息'
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
      comment: '创建时间'
    },
    updatedAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'updated_at',
      comment: '更新时间'
    }
  }, {
    tableName: 'feedbacks',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['user_id'] },
      { fields: ['type'] },
      { fields: ['status'] },
      { fields: ['created_at'] }
    ]
  });

  // 定义关联关系
  Feedback.associate = function(models) {
    Feedback.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user'
    });
  };

  return Feedback;
};
