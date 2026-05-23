/**
 * 权限系统优化数据库迁移脚本
 * 
 * 功能：
 * 1. 扩展 users 表添加新字段（邀请码、存储配额、积分等）
 * 2. 创建 referrals 表（邀请关系）
 * 3. 创建 invitation_codes 表（会员邀请码）
 * 4. 创建 invitation_code_usage 表（邀请码使用记录）
 * 5. 创建 credit_transactions 表（积分交易记录）
 * 
 * 需求：8.2, 8.3, 8.4
 */

// 加载环境变量
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });

const { sequelize } = require('../config/database');
const { DataTypes } = require('sequelize');

/**
 * 执行迁移
 */
async function up() {
  const queryInterface = sequelize.getQueryInterface();
  const transaction = await sequelize.transaction();

  try {
    console.log('开始执行权限系统优化迁移...');

    // 1. 扩展 users 表
    console.log('1. 扩展 users 表...');
    
    const usersTable = await queryInterface.describeTable('users');
    
    // 添加 referral_code 字段（用户邀请码）
    // SQLite 不支持直接添加 UNIQUE 列，需要先添加列，再创建索引
    if (!usersTable.referral_code) {
      await queryInterface.addColumn('users', 'referral_code', {
        type: DataTypes.STRING(50),
        allowNull: true,
        comment: '用户邀请码，用于追踪邀请关系'
      }, { transaction });
      console.log('  ✓ 添加 referral_code 字段');
    }

    // 添加 base_storage_quota 字段（基础存储配额）
    if (!usersTable.base_storage_quota) {
      await queryInterface.addColumn('users', 'base_storage_quota', {
        type: DataTypes.BIGINT,
        defaultValue: 52428800, // 50MB
        allowNull: false,
        comment: '基础存储配额（字节）'
      }, { transaction });
      console.log('  ✓ 添加 base_storage_quota 字段');
    }

    // 添加 bonus_storage 字段（邀请奖励存储）
    if (!usersTable.bonus_storage) {
      await queryInterface.addColumn('users', 'bonus_storage', {
        type: DataTypes.BIGINT,
        defaultValue: 0,
        allowNull: false,
        comment: '邀请奖励存储空间（字节）'
      }, { transaction });
      console.log('  ✓ 添加 bonus_storage 字段');
    }

    // 添加 used_storage 字段（已使用存储）
    if (!usersTable.used_storage) {
      await queryInterface.addColumn('users', 'used_storage', {
        type: DataTypes.BIGINT,
        defaultValue: 0,
        allowNull: false,
        comment: '已使用存储空间（字节）'
      }, { transaction });
      console.log('  ✓ 添加 used_storage 字段');
    }

    // 添加 is_member 字段（是否为会员）
    if (!usersTable.is_member) {
      await queryInterface.addColumn('users', 'is_member', {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        allowNull: false,
        comment: '是否为会员用户'
      }, { transaction });
      console.log('  ✓ 添加 is_member 字段');
    }

    // 添加 member_since 字段（会员开始时间）
    if (!usersTable.member_since) {
      await queryInterface.addColumn('users', 'member_since', {
        type: DataTypes.DATE,
        allowNull: true,
        comment: '成为会员的时间'
      }, { transaction });
      console.log('  ✓ 添加 member_since 字段');
    }

    // 添加 daily_credits 字段（当前每日积分）
    if (!usersTable.daily_credits) {
      await queryInterface.addColumn('users', 'daily_credits', {
        type: DataTypes.INTEGER,
        defaultValue: 100,
        allowNull: false,
        comment: '当前每日积分余额'
      }, { transaction });
      console.log('  ✓ 添加 daily_credits 字段');
    }

    // 添加 daily_credits_quota 字段（每日积分配额）
    if (!usersTable.daily_credits_quota) {
      await queryInterface.addColumn('users', 'daily_credits_quota', {
        type: DataTypes.INTEGER,
        defaultValue: 100,
        allowNull: false,
        comment: '每日积分配额上限'
      }, { transaction });
      console.log('  ✓ 添加 daily_credits_quota 字段');
    }

    // 添加 credits_last_reset_date 字段（积分最后重置日期）
    if (!usersTable.credits_last_reset_date) {
      await queryInterface.addColumn('users', 'credits_last_reset_date', {
        type: DataTypes.DATEONLY,
        allowNull: true,
        comment: '积分最后重置日期'
      }, { transaction });
      console.log('  ✓ 添加 credits_last_reset_date 字段');
    }

    // 2. 创建 referrals 表（邀请关系）
    console.log('2. 创建 referrals 表...');
    
    const tables = await queryInterface.showAllTables();
    if (!tables.includes('referrals')) {
      await queryInterface.createTable('referrals', {
        id: {
          type: DataTypes.INTEGER,
          primaryKey: true,
          autoIncrement: true,
          comment: '邀请记录唯一标识'
        },
        referrer_id: {
          type: DataTypes.UUID,
          allowNull: false,
          references: {
            model: 'users',
            key: 'id'
          },
          onDelete: 'CASCADE',
          comment: '邀请人用户ID'
        },
        referee_id: {
          type: DataTypes.UUID,
          allowNull: false,
          unique: true,
          references: {
            model: 'users',
            key: 'id'
          },
          onDelete: 'CASCADE',
          comment: '被邀请人用户ID（每个用户只能被邀请一次）'
        },
        bonus_granted: {
          type: DataTypes.BIGINT,
          defaultValue: 10485760, // 10MB
          allowNull: false,
          comment: '发放的奖励存储空间（字节）'
        },
        created_at: {
          type: DataTypes.DATE,
          defaultValue: DataTypes.NOW,
          allowNull: false,
          comment: '创建时间'
        }
      }, { transaction });
      console.log('  ✓ 创建 referrals 表');
    }

    // 3. 创建 invitation_codes 表（会员邀请码）
    console.log('3. 创建 invitation_codes 表...');
    
    if (!tables.includes('invitation_codes')) {
      await queryInterface.createTable('invitation_codes', {
        id: {
          type: DataTypes.INTEGER,
          primaryKey: true,
          autoIncrement: true,
          comment: '邀请码唯一标识'
        },
        code: {
          type: DataTypes.STRING(50),
          allowNull: false,
          unique: true,
          comment: '邀请码'
        },
        created_by: {
          type: DataTypes.UUID,
          allowNull: false,
          references: {
            model: 'users',
            key: 'id'
          },
          onDelete: 'CASCADE',
          comment: '创建者用户ID（管理员）'
        },
        max_uses: {
          type: DataTypes.INTEGER,
          allowNull: true,
          comment: '最大使用次数（NULL 表示无限）'
        },
        used_count: {
          type: DataTypes.INTEGER,
          defaultValue: 0,
          allowNull: false,
          comment: '已使用次数'
        },
        expires_at: {
          type: DataTypes.DATE,
          allowNull: true,
          comment: '过期时间（NULL 表示永不过期）'
        },
        status: {
          type: DataTypes.STRING(20),
          defaultValue: 'active',
          allowNull: false,
          comment: '状态：active-活跃, exhausted-已用完, expired-已过期'
        },
        created_at: {
          type: DataTypes.DATE,
          defaultValue: DataTypes.NOW,
          allowNull: false,
          comment: '创建时间'
        }
      }, { transaction });
      console.log('  ✓ 创建 invitation_codes 表');
    }

    // 4. 创建 invitation_code_usage 表（邀请码使用记录）
    console.log('4. 创建 invitation_code_usage 表...');
    
    if (!tables.includes('invitation_code_usage')) {
      await queryInterface.createTable('invitation_code_usage', {
        id: {
          type: DataTypes.INTEGER,
          primaryKey: true,
          autoIncrement: true,
          comment: '使用记录唯一标识'
        },
        code: {
          type: DataTypes.STRING(50),
          allowNull: false,
          comment: '使用的邀请码'
        },
        user_id: {
          type: DataTypes.UUID,
          allowNull: false,
          references: {
            model: 'users',
            key: 'id'
          },
          onDelete: 'CASCADE',
          comment: '使用者用户ID'
        },
        used_at: {
          type: DataTypes.DATE,
          defaultValue: DataTypes.NOW,
          allowNull: false,
          comment: '使用时间'
        }
      }, { transaction });
      console.log('  ✓ 创建 invitation_code_usage 表');
    }

    // 5. 创建 credit_transactions 表（积分交易记录）
    console.log('5. 创建 credit_transactions 表...');
    
    if (!tables.includes('credit_transactions')) {
      await queryInterface.createTable('credit_transactions', {
        id: {
          type: DataTypes.INTEGER,
          primaryKey: true,
          autoIncrement: true,
          comment: '交易记录唯一标识'
        },
        user_id: {
          type: DataTypes.UUID,
          allowNull: false,
          references: {
            model: 'users',
            key: 'id'
          },
          onDelete: 'CASCADE',
          comment: '用户ID'
        },
        amount: {
          type: DataTypes.INTEGER,
          allowNull: false,
          comment: '积分变动数量（正数为充值，负数为消耗）'
        },
        operation: {
          type: DataTypes.STRING(100),
          allowNull: true,
          comment: '操作类型（如：ai_canvas, ai_generate）'
        },
        created_at: {
          type: DataTypes.DATE,
          defaultValue: DataTypes.NOW,
          allowNull: false,
          comment: '创建时间'
        }
      }, { transaction });
      console.log('  ✓ 创建 credit_transactions 表');
    }

    // 6. 创建索引
    console.log('6. 创建索引...');
    
    // users 表索引
    await queryInterface.addIndex('users', ['referral_code'], {
      name: 'idx_users_referral_code',
      unique: true,
      transaction
    }).catch(() => console.log('  - 索引 idx_users_referral_code 已存在'));

    await queryInterface.addIndex('users', ['is_member'], {
      name: 'idx_users_is_member',
      transaction
    }).catch(() => console.log('  - 索引 idx_users_is_member 已存在'));

    // referrals 表索引
    await queryInterface.addIndex('referrals', ['referrer_id'], {
      name: 'idx_referrals_referrer',
      transaction
    }).catch(() => console.log('  - 索引 idx_referrals_referrer 已存在'));

    await queryInterface.addIndex('referrals', ['referee_id'], {
      name: 'idx_referrals_referee',
      unique: true,
      transaction
    }).catch(() => console.log('  - 索引 idx_referrals_referee 已存在'));

    // invitation_codes 表索引
    await queryInterface.addIndex('invitation_codes', ['code'], {
      name: 'idx_invitation_codes_code',
      unique: true,
      transaction
    }).catch(() => console.log('  - 索引 idx_invitation_codes_code 已存在'));

    await queryInterface.addIndex('invitation_codes', ['status'], {
      name: 'idx_invitation_codes_status',
      transaction
    }).catch(() => console.log('  - 索引 idx_invitation_codes_status 已存在'));

    // invitation_code_usage 表索引
    await queryInterface.addIndex('invitation_code_usage', ['code'], {
      name: 'idx_invitation_usage_code',
      transaction
    }).catch(() => console.log('  - 索引 idx_invitation_usage_code 已存在'));

    await queryInterface.addIndex('invitation_code_usage', ['user_id'], {
      name: 'idx_invitation_usage_user',
      transaction
    }).catch(() => console.log('  - 索引 idx_invitation_usage_user 已存在'));

    // credit_transactions 表索引
    await queryInterface.addIndex('credit_transactions', ['user_id'], {
      name: 'idx_credit_transactions_user',
      transaction
    }).catch(() => console.log('  - 索引 idx_credit_transactions_user 已存在'));

    await queryInterface.addIndex('credit_transactions', ['created_at'], {
      name: 'idx_credit_transactions_created',
      transaction
    }).catch(() => console.log('  - 索引 idx_credit_transactions_created 已存在'));

    console.log('  ✓ 索引创建完成');

    await transaction.commit();
    console.log('✅ 权限系统优化迁移完成！');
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
    console.log('开始回滚权限系统优化迁移...');

    // 1. 删除新创建的表
    await queryInterface.dropTable('credit_transactions', { transaction });
    console.log('  ✓ 删除 credit_transactions 表');

    await queryInterface.dropTable('invitation_code_usage', { transaction });
    console.log('  ✓ 删除 invitation_code_usage 表');

    await queryInterface.dropTable('invitation_codes', { transaction });
    console.log('  ✓ 删除 invitation_codes 表');

    await queryInterface.dropTable('referrals', { transaction });
    console.log('  ✓ 删除 referrals 表');

    // 2. 删除 users 表的扩展字段
    await queryInterface.removeColumn('users', 'credits_last_reset_date', { transaction });
    await queryInterface.removeColumn('users', 'daily_credits_quota', { transaction });
    await queryInterface.removeColumn('users', 'daily_credits', { transaction });
    await queryInterface.removeColumn('users', 'member_since', { transaction });
    await queryInterface.removeColumn('users', 'is_member', { transaction });
    await queryInterface.removeColumn('users', 'used_storage', { transaction });
    await queryInterface.removeColumn('users', 'bonus_storage', { transaction });
    await queryInterface.removeColumn('users', 'base_storage_quota', { transaction });
    await queryInterface.removeColumn('users', 'referral_code', { transaction });
    console.log('  ✓ 删除 users 表扩展字段');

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
