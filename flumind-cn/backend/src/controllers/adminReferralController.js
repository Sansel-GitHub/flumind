/**
 * 后台管理 - 邀请裂变控制器
 * 处理管理员的邀请数据查询和管理操作
 */

const { Referral, User } = require('../models');
const { Op } = require('sequelize');
const { sequelize } = require('../config/database');
const referralService = require('../services/referralService');

/**
 * 获取邀请总览
 * GET /api/admin/referral/overview
 */
async function getOverview(req, res) {
  try {
    // 统计总邀请人数（去重）
    const totalInviters = await Referral.count({
      distinct: true,
      col: 'referrerId'
    });

    // 统计总被邀请人数
    const totalInvitees = await Referral.count();

    // 统计总奖励存储空间（MB）
    const records = await Referral.findAll({
      attributes: ['bonusGranted']
    });
    const totalBonusStorage = records.reduce((sum, r) => sum + (r.bonusGranted || 0), 0);

    // 获取最近的邀请记录
    const recentInvites = await Referral.findAll({
      limit: 10,
      order: [['createdAt', 'DESC']],
      include: [
        {
          model: User,
          as: 'referrer',
          attributes: ['email']
        },
        {
          model: User,
          as: 'referee',
          attributes: ['email']
        }
      ]
    });

    const formattedRecent = recentInvites.map(record => ({
      inviterEmail: record.referrer?.email || 'N/A',
      inviteeEmail: record.referee?.email || 'N/A',
      registeredAt: record.createdAt,
      bonusGranted: record.bonusGranted
    }));

    res.json({
      success: true,
      data: {
        totalInviters,
        totalInvitees,
        totalBonusStorage: Math.round(totalBonusStorage / (1024 * 1024)), // 转换为 MB
        recentInvites: formattedRecent
      }
    });

  } catch (error) {
    console.error('获取邀请总览失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'GET_OVERVIEW_ERROR',
        message: '获取邀请总览时发生错误'
      }
    });
  }
}

/**
 * 获取邀请记录列表
 * GET /api/admin/referral/records
 */
async function getRecords(req, res) {
  try {
    const {
      page = 1,
      pageSize = 20,
      startDate,
      endDate,
      search
    } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(pageSize);
    const limit = parseInt(pageSize);

    // 构建查询条件
    const where = {};

    // 时间范围筛选
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) {
        where.createdAt[Op.gte] = new Date(startDate);
      }
      if (endDate) {
        where.createdAt[Op.lte] = new Date(endDate);
      }
    }

    // 搜索条件（邀请人或被邀请人邮箱）
    const include = [
      {
        model: User,
        as: 'referrer',
        attributes: ['email', 'referralCode']
      },
      {
        model: User,
        as: 'referee',
        attributes: ['email']
      }
    ];

    if (search) {
      include[0].where = {
        email: { [Op.like]: `%${search}%` }
      };
      include[0].required = false;
      
      include[1].where = {
        email: { [Op.like]: `%${search}%` }
      };
      include[1].required = false;
    }

    // 查询记录
    const { count, rows } = await Referral.findAndCountAll({
      where,
      include,
      offset,
      limit,
      order: [['createdAt', 'DESC']]
    });

    // 格式化记录
    const records = rows.map(record => ({
      id: record.id,
      inviterEmail: record.referrer?.email || 'N/A',
      inviteeEmail: record.referee?.email || 'N/A',
      referralCode: record.referrer?.referralCode || 'N/A',
      registeredAt: record.createdAt,
      bonusGranted: Math.round((record.bonusGranted || 0) / (1024 * 1024)) // 转换为 MB
    }));

    res.json({
      success: true,
      data: {
        records,
        pagination: {
          total: count,
          page: parseInt(page),
          pageSize: parseInt(pageSize),
          totalPages: Math.ceil(count / parseInt(pageSize))
        }
      }
    });

  } catch (error) {
    console.error('获取邀请记录失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'GET_RECORDS_ERROR',
        message: '获取邀请记录时发生错误'
      }
    });
  }
}

/**
 * 导出邀请记录（CSV）
 * GET /api/admin/referral/export
 */
async function exportRecords(req, res) {
  try {
    const { startDate, endDate, search } = req.query;

    // 构建查询条件（与 getRecords 相同）
    const where = {};
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt[Op.gte] = new Date(startDate);
      if (endDate) where.createdAt[Op.lte] = new Date(endDate);
    }

    const include = [
      {
        model: User,
        as: 'referrer',
        attributes: ['email', 'referralCode']
      },
      {
        model: User,
        as: 'referee',
        attributes: ['email']
      }
    ];

    if (search) {
      include[0].where = { email: { [Op.like]: `%${search}%` } };
      include[0].required = false;
      include[1].where = { email: { [Op.like]: `%${search}%` } };
      include[1].required = false;
    }

    // 查询所有记录
    const records = await Referral.findAll({
      where,
      include,
      order: [['createdAt', 'DESC']]
    });

    // 生成 CSV
    const csvHeader = 'ID,邀请人邮箱,被邀请人邮箱,邀请码,注册时间,奖励存储(MB)\n';
    const csvRows = records.map(record => {
      return [
        record.id,
        record.referrer?.email || 'N/A',
        record.referee?.email || 'N/A',
        record.referrer?.referralCode || 'N/A',
        record.createdAt.toISOString(),
        Math.round((record.bonusGranted || 0) / (1024 * 1024))
      ].map(field => `"${field}"`).join(',');
    }).join('\n');

    const csv = csvHeader + csvRows;

    // 设置响应头
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="referral-records-${Date.now()}.csv"`);
    
    // 添加 BOM 以支持 Excel 正确显示中文
    res.write('\uFEFF');
    res.end(csv);

  } catch (error) {
    console.error('导出邀请记录失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'EXPORT_RECORDS_ERROR',
        message: '导出邀请记录时发生错误'
      }
    });
  }
}

/**
 * 删除邀请记录
 * POST /api/admin/referral/revoke
 */
async function revokeRecord(req, res) {
  try {
    const { recordId } = req.body;

    if (!recordId) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_FIELDS',
          message: '记录ID不能为空'
        }
      });
    }

    // 查找记录
    const record = await Referral.findByPk(recordId);
    if (!record) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'RECORD_NOT_FOUND',
          message: '邀请记录不存在'
        }
      });
    }

    // 删除记录
    await record.destroy();

    res.json({
      success: true,
      message: '邀请记录已删除'
    });

  } catch (error) {
    console.error('删除邀请记录失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'REVOKE_RECORD_ERROR',
        message: error.message || '删除邀请记录时发生错误'
      }
    });
  }
}

module.exports = {
  getOverview,
  getRecords,
  exportRecords,
  revokeRecord
};
