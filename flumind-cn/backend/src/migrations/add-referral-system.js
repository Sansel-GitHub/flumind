/**
 * 邀请裂变系统数据库迁移脚本
 * 添加 referral_records 表和扩展 invite_codes 表
 */

// 加载环境变量
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });

const { sequelize } = require('../config/database');
const { QueryInterface, DataTypes } = require('sequelize');

/**
 * 执行迁移
 */
async function up() {
  const queryInterface = sequelize.getQueryInterface();
  const transaction = await sequelize.transaction();

  try {
    console.log('开始执行邀请裂变系统迁移...');

    // 1. 扩展 invite_codes 表
    console.log('1. 扩展 invite_codes 表...');
    
    // 检查列是否已存在
    const inviteCodesTable = await queryInterface.describeTable('invite_codes');
    
    if (!inviteCodesTable.is_referral_code) {
      await queryInterface.addColumn('invite_codes', 'is_referral_code', {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        comment: '是否为邀请裂变码'
      }, { transaction });
      console.log('  ✓ 添加 is_referral_code 字段');
    }

    if (!inviteCodesTable.referral_reward_days) {
      await queryInterface.addColumn('invite_codes', 'referral_reward_days', {
        type: DataTypes.INTEGER,
        defaultValue: 30,
        comment: '邀请奖励天数'
      }, { transaction });
      console.log('  ✓ 添加 referral_reward_days 字段');
    }

    // 更新 type 枚举类型（SQLite 不支持直接修改枚举，需要重建表）
    // 对于 SQLite，我们跳过这一步，因为 Sequelize 会在同步时处理

    // 2. 创建 referral_records 表
    console.log('2. 创建 referral_records 表...');
    
    const tables = await queryInterface.showAllTables();
    if (!tables.includes('referral_records')) {
      await queryInterface.createTable('referral_records', {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          comment: '邀请记录唯一标识'
        },
        inviter_id: {
          type: DataTypes.UUID,
          allowNull: false,
          references: {
            model: 'users',
            key: 'id'
          },
          onDelete: 'CASCADE',
          comment: '邀请人用户ID'
        },
        invitee_id: {
          type: DataTypes.UUID,
          allowNull: false,
          unique: true,
          references: {
            model: 'users',
            key: 'id'
          },
          onDelete: 'CASCADE',
          comment: '被邀请人用户ID'
        },
        referral_code: {
          type: DataTypes.STRING(20),
          allowNull: false,
          comment: '使用的邀请码'
        },
        invite_code_id: {
          type: DataTypes.UUID,
          allowNull: false,
          references: {
            model: 'invite_codes',
            key: 'id'
          },
          onDelete: 'CASCADE',
          comment: '邀请码ID'
        },
        reward_granted: {
          type: DataTypes.BOOLEAN,
          defaultValue: false,
          comment: '奖励是否已发放'
        },
        reward_granted_at: {
          type: DataTypes.DATE,
          allowNull: true,
          comment: '奖励发放时间'
        },
        reward_days: {
          type: DataTypes.INTEGER,
          defaultValue: 30,
          comment: '发放的奖励天数'
        },
        registration_ip: {
          type: DataTypes.STRING(45),
          allowNull: true,
          comment: '注册IP地址'
        },
        registration_device: {
          type: DataTypes.STRING(255),
          allowNull: true,
          comment: '注册设备信息'
        },
        is_valid: {
          type: DataTypes.BOOLEAN,
          defaultValue: true,
          comment: '是否有效'
        },
        invalid_reason: {
          type: DataTypes.STRING(255),
          allowNull: true,
          comment: '无效原因'
        },
        created_at: {
          type: DataTypes.DATE,
          defaultValue: DataTypes.NOW,
          comment: '创建时间'
        },
        updated_at: {
          type: DataTypes.DATE,
          defaultValue: DataTypes.NOW,
          comment: '更新时间'
        }
      }, { transaction });
      console.log('  ✓ 创建 referral_records 表');
    }

    // 3. 创建索引
    console.log('3. 创建索引...');
    
    await queryInterface.addIndex('referral_records', ['inviter_id'], {
      name: 'idx_referral_inviter',
      transaction
    }).catch(() => console.log('  - 索引 idx_referral_inviter 已存在'));

    await queryInterface.addIndex('referral_records', ['invitee_id'], {
      name: 'idx_referral_invitee',
      unique: true,
      transaction
    }).catch(() => console.log('  - 索引 idx_referral_invitee 已存在'));

    await queryInterface.addIndex('referral_records', ['referral_code'], {
      name: 'idx_referral_code',
      transaction
    }).catch(() => console.log('  - 索引 idx_referral_code 已存在'));

    await queryInterface.addIndex('referral_records', ['invite_code_id'], {
      name: 'idx_referral_invite_code',
      transaction
    }).catch(() => console.log('  - 索引 idx_referral_invite_code 已存在'));

    await queryInterface.addIndex('referral_records', ['created_at'], {
      name: 'idx_referral_created',
      transaction
    }).catch(() => console.log('  - 索引 idx_referral_created 已存在'));

    await queryInterface.addIndex('referral_records', ['is_valid'], {
      name: 'idx_referral_valid',
      transaction
    }).catch(() => console.log('  - 索引 idx_referral_valid 已存在'));

    console.log('  ✓ 索引创建完成');

    await transaction.commit();
    console.log('✅ 邀请裂变系统迁移完成！');
    return true;
  } catch (error) {
    await transaction.rollback();
    console.error('❌ 迁移失败:', error);
    throw error;
  }
}

/**
 * 回滚迁移
 */
async function down() {
  const queryInterface = sequelize.getQueryInterface();
  const transaction = await sequelize.transaction();

  try {
    console.log('开始回滚邀请裂变系统迁移...');

    // 1. 删除 referral_records 表
    await queryInterface.dropTable('referral_records', { transaction });
    console.log('  ✓ 删除 referral_records 表');

    // 2. 删除 invite_codes 表的扩展字段
    await queryInterface.removeColumn('invite_codes', 'is_referral_code', { transaction });
    await queryInterface.removeColumn('invite_codes', 'referral_reward_days', { transaction });
    console.log('  ✓ 删除 invite_codes 扩展字段');

    await transaction.commit();
    console.log('✅ 回滚完成！');
    return true;
  } catch (error) {
    await transaction.rollback();
    console.error('❌ 回滚失败:', error);
    throw error;
  }
}

// 如果直接运行此脚本
if (require.main === module) {
  up()
    .then(() => {
      console.log('迁移执行成功');
      process.exit(0);
    })
    .catch((error) => {
      console.error('迁移执行失败:', error);
      process.exit(1);
    });
}

module.exports = { up, down };
