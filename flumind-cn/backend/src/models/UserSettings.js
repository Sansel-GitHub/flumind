/**
 * 用户设置模型
 * 存储用户的个性化设置（工作时间、通知等）
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const UserSettings = sequelize.define('UserSettings', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      comment: '设置唯一标识'
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,
      field: 'user_id',
      references: {
        model: 'users',
        key: 'id'
      },
      onDelete: 'CASCADE',
      comment: '所属用户ID'
    },
    workStartHour: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 6,
      field: 'work_start_hour',
      validate: {
        min: 0,
        max: 23
      },
      comment: '工作开始时间（小时，0-23）'
    },
    workEndHour: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 22,
      field: 'work_end_hour',
      validate: {
        min: 1,
        max: 24
      },
      comment: '工作结束时间（小时，1-24）'
    },
    enableNotifications: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: 'enable_notifications',
      comment: '是否启用通知'
    },
    enableAutoOpenUrls: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: 'enable_auto_open_urls',
      comment: '是否自动打开网址'
    }
  }, {
    tableName: 'user_settings',
    underscored: true,
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [
      {
        unique: true,
        fields: ['user_id']
      }
    ]
  });

  // 定义关联关系
  UserSettings.associate = (models) => {
    // 设置属于用户
    UserSettings.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user'
    });
  };

  return UserSettings;
};
