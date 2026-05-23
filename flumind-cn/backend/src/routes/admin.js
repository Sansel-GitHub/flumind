/**
 * 管理后台路由
 * 提供数据统计和管理功能
 */

const express = require('express');
const router = express.Router();
const { User, Board, ShareToken, Payment, InviteCode, Feedback } = require('../models');
const { Op } = require('sequelize');
const path = require('path');
const fs = require('fs').promises;
const adminAIPromptController = require('../controllers/adminAIPromptController');
const adminAIConfigController = require('../controllers/adminAIConfigController');
const systemConfigRoutes = require('./admin/systemConfig');

// 简单的管理员密码验证（生产环境建议使用更安全的方式）
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'flumind-admin-2026';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'sansel@zhiyubrand.com';

// 管理员认证中间件
const adminAuth = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || authHeader !== `Bearer ${ADMIN_PASSWORD}`) {
        return res.status(401).json({
            success: false,
            error: '需要管理员权限'
        });
    }
    next();
};

// 管理员账号验证中间件（用于敏感操作，如导出数据）
const adminAccountAuth = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || authHeader !== `Bearer ${ADMIN_PASSWORD}`) {
        return res.status(401).json({
            success: false,
            error: '需要管理员权限'
        });
    }
    
    // 验证是否为管理员账号
    const adminEmail = req.headers['x-admin-email'] || req.body.adminEmail || req.query.adminEmail;
    if (!adminEmail || adminEmail !== ADMIN_EMAIL) {
        return res.status(403).json({
            success: false,
            error: '此功能仅限管理员账号使用'
        });
    }
    
    next();
};

// 获取仪表盘统计数据
router.get('/dashboard', adminAuth, async (req, res) => {
    try {
        // 用户统计
        const totalUsers = await User.count();
        const premiumUsers = await User.count({ where: { isPremium: 1 } });
        const todayUsers = await User.count({
            where: {
                createdAt: {
                    [Op.gte]: new Date(new Date().setHours(0, 0, 0, 0))
                }
            }
        });

        // 白板统计
        const totalBoards = await Board.count();
        const todayBoards = await Board.count({
            where: {
                createdAt: {
                    [Op.gte]: new Date(new Date().setHours(0, 0, 0, 0))
                }
            }
        });

        // 分享统计
        const totalShares = await ShareToken.count();
        const activeShares = await ShareToken.count({
            where: {
                expiresAt: {
                    [Op.gt]: new Date()
                }
            }
        });

        // 支付统计
        const totalPayments = await Payment.count({ where: { status: 'completed' } });
        const totalRevenue = await Payment.sum('amount', { where: { status: 'completed' } }) || 0;

        res.json({
            success: true,
            data: {
                users: {
                    total: totalUsers,
                    premium: premiumUsers,
                    today: todayUsers
                },
                boards: {
                    total: totalBoards,
                    today: todayBoards
                },
                shares: {
                    total: totalShares,
                    active: activeShares
                },
                payments: {
                    total: totalPayments,
                    revenue: totalRevenue / 100 // 转换为元
                }
            }
        });
    } catch (error) {
        console.error('获取仪表盘数据失败:', error);
        res.status(500).json({
            success: false,
            error: '获取数据失败'
        });
    }
});

// 获取用户列表
router.get('/users', adminAuth, async (req, res) => {
    try {
        const { page = 1, limit, sortBy, order } = req.query;
        
        // 如果没有指定 limit，返回所有用户（用于管理后台）
        const queryLimit = limit ? parseInt(limit) : null;
        const offset = queryLimit ? (page - 1) * queryLimit : 0;

        // 排序参数验证
        const allowedSortFields = ['createdAt', 'lastActiveAt', 'boardCount', 'storageUsed'];
        const validSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
        const validOrder = (order === 'asc' || order === 'desc') ? order.toUpperCase() : 'DESC';

        // 构建排序字段映射（SQL 字段名）
        const sortFieldMap = {
            'createdAt': 'u.created_at',
            'lastActiveAt': 'last_active_at',
            'boardCount': 'board_count',
            'storageUsed': 'u.used_storage'
        };
        const sqlSortField = sortFieldMap[validSortBy];

        // 使用原生 SQL 查询来计算 lastActiveAt
        // 使用 LEFT JOIN 关联 boards 表，GROUP BY 聚合数据
        // 使用 GREATEST 和 COALESCE 计算最后活跃时间（PostgreSQL 兼容）
        let sql = `
            SELECT 
                u.id,
                u.email,
                u.is_premium as "isPremium",
                u.premium_expires_at as "premiumExpiresAt",
                u.used_storage as "storageUsed",
                u.base_storage_quota as "baseStorageQuota",
                u.bonus_storage as "bonusStorage",
                u.created_at as "createdAt",
                u.updated_at as "updatedAt",
                COUNT(b.id) as board_count,
                GREATEST(
                    u.updated_at,
                    COALESCE(MAX(b.updated_at), u.updated_at)
                ) as last_active_at
            FROM users u
            LEFT JOIN boards b ON b.user_id = u.id
            GROUP BY u.id, u.email, u.is_premium, u.premium_expires_at, 
                     u.used_storage, u.base_storage_quota, u.bonus_storage,
                     u.created_at, u.updated_at
            ORDER BY ${sqlSortField} ${validOrder}
        `;

        // 添加分页参数
        if (queryLimit) {
            sql += ` LIMIT ${queryLimit} OFFSET ${offset}`;
        }

        // 执行查询
        const [users] = await User.sequelize.query(sql);

        // 获取总数
        const [countResult] = await User.sequelize.query('SELECT COUNT(*) as total FROM users');
        const total = parseInt(countResult[0].total);

        // 处理返回数据，计算 storageQuota
        const processedUsers = users.map(user => ({
            id: user.id,
            email: user.email,
            isPremium: user.isPremium,
            premiumExpiresAt: user.premiumExpiresAt,
            storageUsed: parseInt(user.storageUsed) || 0,
            storageQuota: (parseInt(user.baseStorageQuota) || 52428800) + (parseInt(user.bonusStorage) || 0),
            boardCount: parseInt(user.board_count) || 0,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
            lastActiveAt: user.last_active_at
        }));

        const response = {
            success: true,
            data: {
                users: processedUsers,
                pagination: {
                    total: total,
                    page: parseInt(page)
                }
            }
        };

        // 只有指定了 limit 才返回分页信息
        if (queryLimit) {
            response.data.pagination.limit = queryLimit;
            response.data.pagination.pages = Math.ceil(total / queryLimit);
        }

        res.json(response);
    } catch (error) {
        console.error('获取用户列表失败:', error);
        res.status(500).json({
            success: false,
            error: '获取用户列表失败'
        });
    }
});

// 获取白板列表（按用户分组）
router.get('/boards', adminAuth, async (req, res) => {
    try {
        const { page = 1, limit = 20, userId, groupBy } = req.query;
        const offset = (page - 1) * limit;

        // 如果指定按用户分组
        if (groupBy === 'user') {
            const users = await User.findAll({
                attributes: ['id', 'email', 'isPremium', 'createdAt'],
                include: [{
                    model: Board,
                    as: 'boards',
                    attributes: ['id', 'title', 'createdAt', 'updatedAt'],
                    required: false // 包括没有白板的用户
                }],
                order: [
                    ['createdAt', 'DESC'],
                    [{ model: Board, as: 'boards' }, 'updatedAt', 'DESC']
                ]
            });

            const groupedData = users.map(user => ({
                userId: user.id,
                userEmail: user.email,
                isPremium: user.isPremium,
                userCreatedAt: user.createdAt,
                boardCount: user.boards?.length || 0,
                boards: user.boards || []
            }));

            return res.json({
                success: true,
                data: {
                    groupedBoards: groupedData,
                    totalUsers: users.length,
                    totalBoards: groupedData.reduce((sum, u) => sum + u.boardCount, 0)
                }
            });
        }

        // 如果指定用户ID，只返回该用户的白板
        const where = userId ? { userId } : {};

        const { count, rows } = await Board.findAndCountAll({
            where,
            attributes: ['id', 'title', 'createdAt', 'updatedAt'],
            order: [['updatedAt', 'DESC']],
            limit: parseInt(limit),
            offset: parseInt(offset),
            include: [{
                model: User,
                as: 'user',
                attributes: ['id', 'email']
            }]
        });

        res.json({
            success: true,
            data: {
                boards: rows,
                pagination: {
                    total: count,
                    page: parseInt(page),
                    limit: parseInt(limit),
                    pages: Math.ceil(count / limit)
                }
            }
        });
    } catch (error) {
        console.error('获取白板列表失败:', error);
        res.status(500).json({
            success: false,
            error: '获取白板列表失败'
        });
    }
});

// 导出用户数据（CSV）
router.get('/users/export', adminAuth, async (req, res) => {
    try {
        const users = await User.findAll({
            attributes: ['id', 'email', 'isPremium', 'premiumExpiresAt', 'storageUsed', 'storageQuota', 'createdAt', 'updatedAt'],
            include: [{
                model: Board,
                as: 'boards',
                attributes: ['id', 'title', 'createdAt', 'updatedAt']
            }],
            order: [['createdAt', 'DESC']]
        });

        // 生成 CSV 内容
        const csvHeader = '用户ID,邮箱,会员状态,会员到期时间,存储用量(MB),存储配额(MB),白板数量,注册时间,最后更新\n';
        const csvRows = users.map(user => {
            const storageUsedMB = ((user.storageUsed || 0) / 1024 / 1024).toFixed(2);
            const storageQuotaMB = ((user.storageQuota || 52428800) / 1024 / 1024).toFixed(2);
            const premiumStatus = user.isPremium ? '会员' : '免费';
            const premiumExpires = user.premiumExpiresAt ? new Date(user.premiumExpiresAt).toLocaleString('zh-CN') : '-';
            const boardCount = user.boards?.length || 0;
            
            return `${user.id},"${user.email}",${premiumStatus},"${premiumExpires}",${storageUsedMB},${storageQuotaMB},${boardCount},"${new Date(user.createdAt).toLocaleString('zh-CN')}","${new Date(user.updatedAt).toLocaleString('zh-CN')}"`;
        }).join('\n');

        const csv = csvHeader + csvRows;

        // 设置响应头
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="flumind-users-${new Date().toISOString().split('T')[0]}.csv"`);
        
        // 添加 BOM 以支持 Excel 正确显示中文
        res.write('\ufeff');
        res.end(csv);
    } catch (error) {
        console.error('导出用户数据失败:', error);
        res.status(500).json({
            success: false,
            error: '导出失败'
        });
    }
});

// 导出白板数据（CSV）
router.get('/boards/export', adminAuth, async (req, res) => {
    try {
        const { userId } = req.query;
        const where = userId ? { userId } : {};

        const boards = await Board.findAll({
            where,
            attributes: ['id', 'title', 'data', 'createdAt', 'updatedAt'],
            include: [{
                model: User,
                as: 'user',
                attributes: ['id', 'email']
            }],
            order: [['updatedAt', 'DESC']]
        });

        // 生成 CSV 内容
        const csvHeader = '白板ID,标题,所属用户,用户邮箱,卡片数量,连接数量,创建时间,最后更新\n';
        const csvRows = boards.map(board => {
            let cardCount = 0;
            let connectionCount = 0;
            
            try {
                const data = typeof board.data === 'string' ? JSON.parse(board.data) : board.data;
                cardCount = data?.cards?.length || 0;
                connectionCount = data?.connections?.length || 0;
            } catch (e) {
                // 解析失败，使用默认值
            }

            return `${board.id},"${(board.title || '未命名').replace(/"/g, '""')}",${board.user?.id || '-'},"${board.user?.email || '-'}",${cardCount},${connectionCount},"${new Date(board.createdAt).toLocaleString('zh-CN')}","${new Date(board.updatedAt).toLocaleString('zh-CN')}"`;
        }).join('\n');

        const csv = csvHeader + csvRows;

        // 设置响应头
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="flumind-boards-${new Date().toISOString().split('T')[0]}.csv"`);
        
        // 添加 BOM 以支持 Excel 正确显示中文
        res.write('\ufeff');
        res.end(csv);
    } catch (error) {
        console.error('导出白板数据失败:', error);
        res.status(500).json({
            success: false,
            error: '导出失败'
        });
    }
});

// 导出用户数据（POST 方式，用于前端调用）
router.post('/users/export', adminAccountAuth, async (req, res) => {
    try {
        const users = await User.findAll({
            attributes: ['id', 'email', 'isPremium', 'premiumExpiresAt', 'storageUsed', 'storageQuota', 'createdAt', 'updatedAt'],
            include: [{
                model: Board,
                as: 'boards',
                attributes: ['id', 'title', 'createdAt', 'updatedAt']
            }],
            order: [['createdAt', 'DESC']]
        });

        // 生成 CSV 内容
        const csvHeader = '用户ID,邮箱,会员状态,会员到期时间,存储用量(MB),存储配额(MB),白板数量,注册时间,最后更新\n';
        const csvRows = users.map(user => {
            const storageUsedMB = ((user.storageUsed || 0) / 1024 / 1024).toFixed(2);
            const storageQuotaMB = ((user.storageQuota || 52428800) / 1024 / 1024).toFixed(2);
            const premiumStatus = user.isPremium ? '会员' : '免费';
            const premiumExpires = user.premiumExpiresAt ? new Date(user.premiumExpiresAt).toLocaleString('zh-CN') : '-';
            const boardCount = user.boards?.length || 0;
            
            return `${user.id},"${user.email}",${premiumStatus},"${premiumExpires}",${storageUsedMB},${storageQuotaMB},${boardCount},"${new Date(user.createdAt).toLocaleString('zh-CN')}","${new Date(user.updatedAt).toLocaleString('zh-CN')}"`;
        }).join('\n');

        const csv = csvHeader + csvRows;

        res.json({
            success: true,
            data: {
                csv,
                filename: `flumind-users-${new Date().toISOString().split('T')[0]}.csv`
            }
        });
    } catch (error) {
        console.error('导出用户数据失败:', error);
        res.status(500).json({
            success: false,
            error: '导出失败'
        });
    }
});

// 导出白板数据（POST 方式，用于前端调用）
router.post('/boards/export', adminAccountAuth, async (req, res) => {
    try {
        const { userId } = req.body;
        const where = userId ? { userId } : {};

        const boards = await Board.findAll({
            where,
            attributes: ['id', 'title', 'data', 'createdAt', 'updatedAt'],
            include: [{
                model: User,
                as: 'user',
                attributes: ['id', 'email']
            }],
            order: [['updatedAt', 'DESC']]
        });

        // 生成 CSV 内容
        const csvHeader = '白板ID,标题,所属用户,用户邮箱,卡片数量,连接数量,创建时间,最后更新\n';
        const csvRows = boards.map(board => {
            let cardCount = 0;
            let connectionCount = 0;
            
            try {
                const data = typeof board.data === 'string' ? JSON.parse(board.data) : board.data;
                cardCount = data?.cards?.length || 0;
                connectionCount = data?.connections?.length || 0;
            } catch (e) {
                // 解析失败，使用默认值
            }

            return `${board.id},"${(board.title || '未命名').replace(/"/g, '""')}",${board.user?.id || '-'},"${board.user?.email || '-'}",${cardCount},${connectionCount},"${new Date(board.createdAt).toLocaleString('zh-CN')}","${new Date(board.updatedAt).toLocaleString('zh-CN')}"`;
        }).join('\n');

        const csv = csvHeader + csvRows;

        res.json({
            success: true,
            data: {
                csv,
                filename: `flumind-boards-${new Date().toISOString().split('T')[0]}.csv`
            }
        });
    } catch (error) {
        console.error('导出白板数据失败:', error);
        res.status(500).json({
            success: false,
            error: '导出失败'
        });
    }
});

// 获取用户详细数据（包括所有白板）
router.get('/users/:id/details', adminAuth, async (req, res) => {
    try {
        const { id } = req.params;

        const user = await User.findByPk(id, {
            attributes: ['id', 'email', 'isPremium', 'premiumExpiresAt', 'storageUsed', 'storageQuota', 'createdAt', 'updatedAt'],
            include: [{
                model: Board,
                as: 'boards',
                attributes: ['id', 'title', 'data', 'createdAt', 'updatedAt']
            }]
        });

        if (!user) {
            return res.status(404).json({
                success: false,
                error: '用户不存在'
            });
        }

        // 统计白板详情
        const boardsDetails = user.boards.map(board => {
            let cardCount = 0;
            let connectionCount = 0;
            let dataSize = 0;

            try {
                const dataStr = typeof board.data === 'string' ? board.data : JSON.stringify(board.data);
                dataSize = Buffer.byteLength(dataStr, 'utf8');
                const data = typeof board.data === 'string' ? JSON.parse(board.data) : board.data;
                cardCount = data?.cards?.length || 0;
                connectionCount = data?.connections?.length || 0;
            } catch (e) {
                // 解析失败
            }

            return {
                id: board.id,
                title: board.title,
                cardCount,
                connectionCount,
                dataSize,
                createdAt: board.createdAt,
                updatedAt: board.updatedAt
            };
        });

        res.json({
            success: true,
            data: {
                user: {
                    id: user.id,
                    email: user.email,
                    isPremium: user.isPremium,
                    premiumExpiresAt: user.premiumExpiresAt,
                    storageUsed: user.storageUsed || 0,
                    storageQuota: user.storageQuota || 52428800,
                    createdAt: user.createdAt,
                    updatedAt: user.updatedAt
                },
                boards: boardsDetails,
                stats: {
                    totalBoards: boardsDetails.length,
                    totalCards: boardsDetails.reduce((sum, b) => sum + b.cardCount, 0),
                    totalConnections: boardsDetails.reduce((sum, b) => sum + b.connectionCount, 0),
                    totalDataSize: boardsDetails.reduce((sum, b) => sum + b.dataSize, 0)
                }
            }
        });
    } catch (error) {
        console.error('获取用户详情失败:', error);
        res.status(500).json({
            success: false,
            error: '获取用户详情失败'
        });
    }
});

// 获取单个白板的完整数据（JSON）
router.get('/boards/:id', adminAuth, async (req, res) => {
    try {
        const { id } = req.params;

        const board = await Board.findByPk(id, {
            include: [{
                model: User,
                as: 'user',
                attributes: ['id', 'email']
            }]
        });

        if (!board) {
            return res.status(404).json({
                success: false,
                error: '白板不存在'
            });
        }

        // 解析白板数据
        let boardData = null;
        let cardCount = 0;
        let connectionCount = 0;

        try {
            boardData = typeof board.data === 'string' ? JSON.parse(board.data) : board.data;
            cardCount = boardData?.cards?.length || 0;
            connectionCount = boardData?.connections?.length || 0;
        } catch (e) {
            console.error('解析白板数据失败:', e);
        }

        res.json({
            success: true,
            data: {
                board: {
                    id: board.id,
                    title: board.title,
                    data: boardData,
                    userId: board.userId,
                    userEmail: board.user?.email,
                    createdAt: board.createdAt,
                    updatedAt: board.updatedAt
                },
                stats: {
                    cardCount,
                    connectionCount,
                    dataSize: Buffer.byteLength(JSON.stringify(boardData || {}), 'utf8')
                }
            }
        });
    } catch (error) {
        console.error('获取白板数据失败:', error);
        res.status(500).json({
            success: false,
            error: '获取白板数据失败'
        });
    }
});

// 导出单个白板的 JSON 数据
router.post('/boards/:id/export', adminAuth, async (req, res) => {
    try {
        const { id } = req.params;

        const board = await Board.findByPk(id, {
            include: [{
                model: User,
                as: 'user',
                attributes: ['id', 'email']
            }]
        });

        if (!board) {
            return res.status(404).json({
                success: false,
                error: '白板不存在'
            });
        }

        // 解析白板数据
        let boardData = null;
        try {
            boardData = typeof board.data === 'string' ? JSON.parse(board.data) : board.data;
        } catch (e) {
            console.error('解析白板数据失败:', e);
            boardData = {};
        }

        // 构建导出数据
        const exportData = {
            id: board.id,
            title: board.title,
            userId: board.userId,
            userEmail: board.user?.email,
            data: boardData,
            createdAt: board.createdAt,
            updatedAt: board.updatedAt,
            exportedAt: new Date().toISOString(),
            version: '1.0'
        };

        // 生成文件名（安全处理标题）
        const safeTitle = (board.title || '未命名白板')
            .replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '-')
            .substring(0, 50);
        const filename = `flumind-board-${safeTitle}-${board.id.substring(0, 8)}.json`;

        res.json({
            success: true,
            data: {
                json: JSON.stringify(exportData, null, 2),
                filename
            }
        });
    } catch (error) {
        console.error('导出白板数据失败:', error);
        res.status(500).json({
            success: false,
            error: '导出失败'
        });
    }
});

// 导入白板 JSON 数据（仅限特定管理员）
router.post('/boards/import', adminAuth, async (req, res) => {
    try {
        const { boardData, targetUserId } = req.body;

        // 验证是否为特定管理员账户
        const adminUser = await User.findOne({ where: { email: 'sansel@zhiyubrand.com' } });
        if (!adminUser) {
            return res.status(403).json({
                success: false,
                error: '只有特定管理员可以导入白板数据'
            });
        }

        // 验证导入数据
        if (!boardData) {
            return res.status(400).json({
                success: false,
                error: '缺少白板数据'
            });
        }

        console.log('[Admin Import] 收到导入请求，数据结构:', {
            hasTitle: !!boardData.title,
            hasData: !!boardData.data,
            hasCards: !!boardData.cards,
            hasConnections: !!boardData.connections,
            dataType: typeof boardData.data,
            topLevelKeys: Object.keys(boardData)
        });

        // 兼容多种导出格式
        let title = '导入的白板';
        let data = null;

        // 格式1：管理员导出格式 { id, title, data: {...}, userId, ... }
        if (boardData.data && typeof boardData.data === 'object') {
            title = boardData.title || '导入的白板';
            data = boardData.data;
            console.log('[Admin Import] 识别为管理员导出格式');
        }
        // 格式2：用户端导出格式 { title, data: {...}, exportDate }
        else if (boardData.title && boardData.data) {
            title = boardData.title;
            data = boardData.data;
            console.log('[Admin Import] 识别为用户端导出格式');
        }
        // 格式3：直接是数据对象 { cards: [...], connections: [...] }
        else if (boardData.cards || boardData.connections) {
            data = boardData;
            console.log('[Admin Import] 识别为纯数据对象格式');
        }
        else {
            console.error('[Admin Import] 无法识别的数据格式:', boardData);
            return res.status(400).json({
                success: false,
                error: '无效的白板数据格式。支持的格式：1) 管理员导出 2) 用户端导出 3) 纯数据对象'
            });
        }

        // 验证数据对象
        if (!data || typeof data !== 'object') {
            console.error('[Admin Import] 数据对象无效:', { data, type: typeof data });
            return res.status(400).json({
                success: false,
                error: '白板数据必须是有效的 JSON 对象'
            });
        }

        // 确保数据包含必要的字段（兼容性处理）
        if (!data.cards) {
            data.cards = [];
        }
        if (!data.connections) {
            data.connections = [];
        }
        if (!data.groups) {
            data.groups = [];
        }
        if (!data.viewport) {
            data.viewport = { x: 0, y: 0, zoom: 1 };
        }

        console.log('[Admin Import] 处理后的数据:', {
            title,
            cardCount: data.cards.length,
            connectionCount: data.connections.length,
            groupCount: data.groups.length
        });

        // 确定目标用户
        let userId = targetUserId;
        if (!userId) {
            // 如果没有指定目标用户，使用管理员账户
            userId = adminUser.id;
        } else {
            // 验证目标用户是否存在
            const targetUser = await User.findByPk(userId);
            if (!targetUser) {
                return res.status(404).json({
                    success: false,
                    error: '目标用户不存在'
                });
            }
        }

        // 创建新白板（直接传递对象，不要 JSON.stringify）
        // Board 模型的 data 字段是 JSONB 类型，Sequelize 会自动处理
        const newBoard = await Board.create({
            title: title,
            data: data,  // 直接传递对象，不要字符串化
            userId: userId
        });

        console.log(`[Admin Import] 白板导入成功: ${newBoard.id} (标题: ${newBoard.title}, 用户: ${userId})`);

        res.json({
            success: true,
            message: '白板导入成功',
            data: {
                boardId: newBoard.id,
                title: newBoard.title,
                userId: userId,
                cardCount: data.cards.length,
                connectionCount: data.connections.length
            }
        });
    } catch (error) {
        console.error('[Admin Import] 导入白板数据失败:', error);
        console.error('[Admin Import] 错误详情:', {
            message: error.message,
            stack: error.stack,
            name: error.name
        });
        
        res.status(500).json({
            success: false,
            error: '导入失败: ' + error.message
        });
    }
});

// 获取上传文件列表
router.get('/uploads', adminAuth, async (req, res) => {
    try {
        const uploadsDir = path.join(__dirname, '../../uploads');
        
        let files = [];
        try {
            const fileNames = await fs.readdir(uploadsDir);
            for (const fileName of fileNames) {
                const filePath = path.join(uploadsDir, fileName);
                const stats = await fs.stat(filePath);
                if (stats.isFile()) {
                    files.push({
                        name: fileName,
                        size: stats.size,
                        createdAt: stats.birthtime,
                        url: `/uploads/${fileName}`
                    });
                }
            }
            // 按时间倒序
            files.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        } catch (err) {
            // 目录不存在
        }

        res.json({
            success: true,
            data: {
                files,
                total: files.length
            }
        });
    } catch (error) {
        console.error('获取上传文件列表失败:', error);
        res.status(500).json({
            success: false,
            error: '获取文件列表失败'
        });
    }
});

// 删除用户
router.delete('/users/:id', adminAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const user = await User.findByPk(id);
        
        if (!user) {
            return res.status(404).json({
                success: false,
                error: '用户不存在'
            });
        }

        await user.destroy();
        
        res.json({
            success: true,
            message: '用户已删除'
        });
    } catch (error) {
        console.error('删除用户失败:', error);
        res.status(500).json({
            success: false,
            error: '删除用户失败'
        });
    }
});

// 设置用户会员状态
router.put('/users/:id/premium', adminAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const { isPremium, days } = req.body;
        
        const user = await User.findByPk(id);
        if (!user) {
            return res.status(404).json({
                success: false,
                error: '用户不存在'
            });
        }

        user.isPremium = isPremium;
        if (isPremium && days) {
            user.premiumExpiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
        } else if (!isPremium) {
            user.premiumExpiresAt = null;
        }
        
        await user.save();
        
        res.json({
            success: true,
            message: '会员状态已更新',
            data: { user: user.toSafeJSON() }
        });
    } catch (error) {
        console.error('更新会员状态失败:', error);
        res.status(500).json({
            success: false,
            error: '更新失败'
        });
    }
});

// ===== 邀请码管理 =====

// 获取邀请码列表
router.get('/invite-codes', adminAuth, async (req, res) => {
    try {
        const { page = 1, limit = 20, type, used } = req.query;
        const offset = (page - 1) * limit;

        const where = {};
        if (type) where.type = type;
        if (used === 'true') where.usedById = { [Op.ne]: null };
        if (used === 'false') where.usedById = null;

        const { count, rows } = await InviteCode.findAndCountAll({
            where,
            order: [['createdAt', 'DESC']],
            limit: parseInt(limit),
            offset: parseInt(offset),
            include: [
                { model: User, as: 'creator', attributes: ['id', 'email'] },
                { model: User, as: 'usedBy', attributes: ['id', 'email'] }
            ]
        });

        // 统计
        const totalCodes = await InviteCode.count();
        const usedCodes = await InviteCode.count({ where: { usedById: { [Op.ne]: null } } });
        const monthCodes = await InviteCode.count({ where: { type: 'month' } });
        const yearCodes = await InviteCode.count({ where: { type: 'year' } });

        res.json({
            success: true,
            data: {
                codes: rows.map(c => ({
                    id: c.id,
                    code: c.code,
                    type: c.type,
                    source: c.source,
                    creator: c.creator?.email || '系统',
                    usedBy: c.usedBy?.email || null,
                    usedAt: c.usedAt,
                    expiresAt: c.expiresAt,
                    isActive: c.isActive,
                    note: c.note,
                    createdAt: c.createdAt
                })),
                stats: {
                    total: totalCodes,
                    used: usedCodes,
                    unused: totalCodes - usedCodes,
                    month: monthCodes,
                    year: yearCodes
                },
                pagination: {
                    total: count,
                    page: parseInt(page),
                    limit: parseInt(limit),
                    pages: Math.ceil(count / limit)
                }
            }
        });
    } catch (error) {
        console.error('获取邀请码列表失败:', error);
        res.status(500).json({
            success: false,
            error: '获取邀请码列表失败'
        });
    }
});

// 批量生成邀请码
router.post('/invite-codes/generate', adminAuth, async (req, res) => {
    try {
        const { type = 'month', count = 1, note = '' } = req.body;

        if (count < 1 || count > 100) {
            return res.status(400).json({
                success: false,
                error: '生成数量必须在 1-100 之间'
            });
        }

        const codes = [];
        for (let i = 0; i < count; i++) {
            const inviteCode = await InviteCode.createCode({
                type,
                source: 'admin',
                note: note || `管理员批量生成`,
                expiresInDays: 365 // 管理员生成的邀请码1年有效
            });
            codes.push({
                code: inviteCode.code,
                type: inviteCode.type
            });
        }

        res.json({
            success: true,
            message: `成功生成 ${count} 个邀请码`,
            data: { codes }
        });
    } catch (error) {
        console.error('生成邀请码失败:', error);
        res.status(500).json({
            success: false,
            error: '生成邀请码失败'
        });
    }
});

// 禁用邀请码
router.put('/invite-codes/:id/disable', adminAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const inviteCode = await InviteCode.findByPk(id);

        if (!inviteCode) {
            return res.status(404).json({
                success: false,
                error: '邀请码不存在'
            });
        }

        inviteCode.isActive = false;
        await inviteCode.save();

        res.json({
            success: true,
            message: '邀请码已禁用'
        });
    } catch (error) {
        console.error('禁用邀请码失败:', error);
        res.status(500).json({
            success: false,
            error: '禁用失败'
        });
    }
});

// 删除邀请码
router.delete('/invite-codes/:id', adminAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const inviteCode = await InviteCode.findByPk(id);

        if (!inviteCode) {
            return res.status(404).json({
                success: false,
                error: '邀请码不存在'
            });
        }

        await inviteCode.destroy();

        res.json({
            success: true,
            message: '邀请码已删除'
        });
    } catch (error) {
        console.error('删除邀请码失败:', error);
        res.status(500).json({
            success: false,
            error: '删除失败'
        });
    }
});

// ===== 反馈管理 =====

// 获取反馈列表
router.get('/feedbacks', adminAuth, async (req, res) => {
    try {
        const { page = 1, limit = 20, status, type } = req.query;
        const offset = (page - 1) * limit;

        const where = {};
        if (status) where.status = status;
        if (type) where.type = type;

        const { count, rows } = await Feedback.findAndCountAll({
            where,
            order: [['createdAt', 'DESC']],
            limit: parseInt(limit),
            offset: parseInt(offset),
            include: [{
                model: User,
                as: 'user',
                attributes: ['id', 'email']
            }]
        });

        // 统计
        const totalFeedbacks = await Feedback.count();
        const pendingFeedbacks = await Feedback.count({ where: { status: 'pending' } });
        const bugFeedbacks = await Feedback.count({ where: { type: 'bug' } });
        const featureFeedbacks = await Feedback.count({ where: { type: 'feature' } });

        res.json({
            success: true,
            data: {
                feedbacks: rows.map(f => ({
                    id: f.id,
                    type: f.type,
                    content: f.content,
                    contact: f.contact,
                    status: f.status,
                    adminNote: f.adminNote,
                    user: f.user?.email || '游客',
                    userAgent: f.userAgent,
                    createdAt: f.createdAt,
                    updatedAt: f.updatedAt
                })),
                stats: {
                    total: totalFeedbacks,
                    pending: pendingFeedbacks,
                    bug: bugFeedbacks,
                    feature: featureFeedbacks
                },
                pagination: {
                    total: count,
                    page: parseInt(page),
                    limit: parseInt(limit),
                    pages: Math.ceil(count / limit)
                }
            }
        });
    } catch (error) {
        console.error('获取反馈列表失败:', error);
        res.status(500).json({
            success: false,
            error: '获取反馈列表失败'
        });
    }
});

// 更新反馈状态
router.put('/feedbacks/:id', adminAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const { status, adminNote } = req.body;

        const feedback = await Feedback.findByPk(id);
        if (!feedback) {
            return res.status(404).json({
                success: false,
                error: '反馈不存在'
            });
        }

        if (status) feedback.status = status;
        if (adminNote !== undefined) feedback.adminNote = adminNote;
        await feedback.save();

        res.json({
            success: true,
            message: '反馈已更新'
        });
    } catch (error) {
        console.error('更新反馈失败:', error);
        res.status(500).json({
            success: false,
            error: '更新失败'
        });
    }
});

// 删除反馈
router.delete('/feedbacks/:id', adminAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const feedback = await Feedback.findByPk(id);

        if (!feedback) {
            return res.status(404).json({
                success: false,
                error: '反馈不存在'
            });
        }

        await feedback.destroy();

        res.json({
            success: true,
            message: '反馈已删除'
        });
    } catch (error) {
        console.error('删除反馈失败:', error);
        res.status(500).json({
            success: false,
            error: '删除失败'
        });
    }
});

// ===== AI 提示词管理 =====

// 获取所有提示词配置
router.get('/ai/prompts', adminAuth, adminAIPromptController.getAllPrompts);

// 获取单个场景配置
router.get('/ai/prompts/:scenario', adminAuth, adminAIPromptController.getPromptByScenario);

// 更新提示词配置
router.put('/ai/prompts/:scenario', adminAuth, adminAIPromptController.updatePrompt);

// 重命名场景
router.patch('/ai/prompts/:scenario/rename', adminAuth, adminAIPromptController.renamePrompt);

// 删除场景配置（软删除）
router.delete('/ai/prompts/:scenario', adminAuth, adminAIPromptController.deletePrompt);

// 测试提示词
router.post('/ai/prompts/test', adminAuth, adminAIPromptController.testPrompt);

// 创建新场景配置
router.post('/ai/prompts', adminAuth, adminAIPromptController.createPrompt);

// ===== AI 积分消耗管理 =====

// 获取所有场景的积分消耗配置
router.get('/ai/credits-costs', adminAuth, adminAIPromptController.getCreditsCosts);

// 更新单个场景的积分消耗
router.put('/ai/credits-costs/:scenario', adminAuth, adminAIPromptController.updateCreditsCost);

// 批量更新积分消耗
router.put('/ai/credits-costs', adminAuth, adminAIPromptController.batchUpdateCreditsCosts);

// ===== AI API 配置管理 =====

// 获取 API 配置
router.get('/ai/config', adminAuth, adminAIConfigController.getConfig);

// 更新 API 配置
router.put('/ai/config', adminAuth, adminAIConfigController.updateConfig);

// 测试 API 连接
router.post('/ai/config/test', adminAuth, adminAIConfigController.testConnection);

// AI 能力注册表摘要（所有服务商状态 + 路由规则）
router.get('/ai/capabilities', adminAuth, adminAIConfigController.getCapabilitiesSummary);

// ===== 系统配置管理 =====
router.use('/system-config', adminAuth, systemConfigRoutes);

module.exports = router;
