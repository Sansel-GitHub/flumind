/**
 * 白板控制器
 * 处理白板的 CRUD 操作和相关业务逻辑
 */

const { Board, User } = require('../models');
const { Op } = require('sequelize');

/**
 * 创建新白板
 */
async function createBoard(req, res) {
  try {
    const { title, data, isAIBoard } = req.body;
    const userId = req.user.id;

    // 输入验证
    if (!title || title.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_TITLE',
          message: '白板标题不能为空'
        }
      });
    }

    // 验证白板数据格式
    if (data && typeof data !== 'object') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_DATA_FORMAT',
          message: '白板数据格式无效'
        }
      });
    }

    // 创建白板
    const board = await Board.createBoard(userId, {
      title: title.trim(),
      data: data || {
        cards: [],
        connections: [],
        groups: [],
        viewport: { x: 0, y: 0, zoom: 1 }
      },
      isAIBoard: isAIBoard  // Board.createBoard 会处理转换
    });

    res.status(201).json({
      success: true,
      message: '白板创建成功',
      data: {
        board: {
          id: board.id,
          title: board.title,
          data: board.data,
          isAIBoard: board.isAIBoard,
          createdAt: board.createdAt,
          updatedAt: board.updatedAt
        }
      }
    });

  } catch (error) {
    console.error('创建白板错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'CREATE_BOARD_ERROR',
        message: '创建白板时发生错误'
      }
    });
  }
}

/**
 * 获取用户的所有白板
 */
async function getBoards(req, res) {
  try {
    const userId = req.user.id;
    const { page = 1, limit = 20, search = '' } = req.query;

    // 参数验证
    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit)));
    const offset = (pageNum - 1) * limitNum;

    // 构建查询条件
    const whereClause = { userId };
    if (search.trim()) {
      // 使用 LIKE 而不是 iLike 以兼容 SQLite
      whereClause.title = {
        [Op.like]: `%${search.trim()}%`
      };
    }

    // 查询白板列表
    const { rows: boards, count: total } = await Board.findAndCountAll({
      where: whereClause,
      order: [['updatedAt', 'DESC']],
      limit: limitNum,
      offset,
      attributes: ['id', 'title', 'isAIBoard', 'createdAt', 'updatedAt'] // 包含 isAIBoard
    });

    // 计算分页信息
    const totalPages = Math.ceil(total / limitNum);
    const hasNextPage = pageNum < totalPages;
    const hasPrevPage = pageNum > 1;

    res.json({
      success: true,
      data: {
        boards,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages,
          hasNextPage,
          hasPrevPage
        }
      }
    });

  } catch (error) {
    console.error('获取白板列表错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'GET_BOARDS_ERROR',
        message: '获取白板列表时发生错误'
      }
    });
  }
}

/**
 * 获取特定白板
 */
async function getBoard(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // 查找白板
    const board = await Board.findOne({
      where: { id, userId },
      include: [{
        model: User,
        as: 'user',
        attributes: ['id', 'email']
      }]
    });

    if (!board) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'BOARD_NOT_FOUND',
          message: '白板不存在或无权访问'
        }
      });
    }

    res.json({
      success: true,
      data: {
        board: {
          id: board.id,
          title: board.title,
          data: board.data,
          isAIBoard: board.isAIBoard,  // 添加 isAIBoard 字段
          createdAt: board.createdAt,
          updatedAt: board.updatedAt,
          user: board.user
        }
      }
    });

  } catch (error) {
    console.error('获取白板错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'GET_BOARD_ERROR',
        message: '获取白板时发生错误'
      }
    });
  }
}

/**
 * 更新白板
 */
async function updateBoard(req, res) {
  try {
    const { id } = req.params;
    const { title, data } = req.body;
    const userId = req.user.id;

    // 查找白板
    const board = await Board.findOne({
      where: { id, userId }
    });

    if (!board) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'BOARD_NOT_FOUND',
          message: '白板不存在或无权访问'
        }
      });
    }

    // 更新标题
    if (title !== undefined) {
      if (!title || title.trim().length === 0) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_TITLE',
            message: '白板标题不能为空'
          }
        });
      }
      board.title = title.trim();
    }

    // 更新数据
    if (data !== undefined) {
      if (typeof data !== 'object' || data === null) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_DATA_FORMAT',
            message: '白板数据格式无效'
          }
        });
      }

      // 验证必需的字段
      const requiredFields = ['cards', 'connections', 'groups'];
      for (const field of requiredFields) {
        if (!Array.isArray(data[field])) {
          return res.status(400).json({
            success: false,
            error: {
              code: 'INVALID_DATA_STRUCTURE',
              message: `白板数据必须包含 ${field} 数组字段`
            }
          });
        }
      }

      await board.updateData(data);
    } else {
      // 如果只更新标题，保存模型
      await board.save();
    }

    res.json({
      success: true,
      message: '白板更新成功',
      data: {
        board: {
          id: board.id,
          title: board.title,
          data: board.data,
          isAIBoard: board.isAIBoard,  // 添加 isAIBoard 字段
          createdAt: board.createdAt,
          updatedAt: board.updatedAt
        }
      }
    });

  } catch (error) {
    console.error('更新白板错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'UPDATE_BOARD_ERROR',
        message: '更新白板时发生错误'
      }
    });
  }
}

/**
 * 删除白板
 */
async function deleteBoard(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // 查找白板
    const board = await Board.findOne({
      where: { id, userId }
    });

    if (!board) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'BOARD_NOT_FOUND',
          message: '白板不存在或无权访问'
        }
      });
    }

    // 删除白板（会级联删除相关的分享令牌）
    await board.destroy();

    res.json({
      success: true,
      message: '白板删除成功'
    });

  } catch (error) {
    console.error('删除白板错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'DELETE_BOARD_ERROR',
        message: '删除白板时发生错误'
      }
    });
  }
}

/**
 * 复制白板
 */
async function duplicateBoard(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // 查找原白板
    const originalBoard = await Board.findOne({
      where: { id, userId }
    });

    if (!originalBoard) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'BOARD_NOT_FOUND',
          message: '白板不存在或无权访问'
        }
      });
    }

    // 创建副本
    const duplicatedBoard = await Board.createBoard(userId, {
      title: `${originalBoard.title} (副本)`,
      data: originalBoard.data
    });

    res.status(201).json({
      success: true,
      message: '白板复制成功',
      data: {
        board: {
          id: duplicatedBoard.id,
          title: duplicatedBoard.title,
          data: duplicatedBoard.data,
          createdAt: duplicatedBoard.createdAt,
          updatedAt: duplicatedBoard.updatedAt
        }
      }
    });

  } catch (error) {
    console.error('复制白板错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'DUPLICATE_BOARD_ERROR',
        message: '复制白板时发生错误'
      }
    });
  }
}

/**
 * 批量删除白板
 */
async function deleteBoardsBatch(req, res) {
  try {
    const { boardIds } = req.body;
    const userId = req.user.id;

    // 输入验证
    if (!Array.isArray(boardIds) || boardIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_BOARD_IDS',
          message: '请提供有效的白板ID列表'
        }
      });
    }

    if (boardIds.length > 50) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'TOO_MANY_BOARDS',
          message: '一次最多只能删除50个白板'
        }
      });
    }

    // 删除白板
    const deletedCount = await Board.destroy({
      where: {
        id: { [Op.in]: boardIds },
        userId
      }
    });

    res.json({
      success: true,
      message: `成功删除 ${deletedCount} 个白板`,
      data: {
        deletedCount,
        requestedCount: boardIds.length
      }
    });

  } catch (error) {
    console.error('批量删除白板错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'BATCH_DELETE_ERROR',
        message: '批量删除白板时发生错误'
      }
    });
  }
}

/**
 * 获取白板统计信息
 */
async function getBoardStats(req, res) {
  try {
    const userId = req.user.id;

    // 获取统计数据
    const totalBoards = await Board.count({ where: { userId } });
    
    const recentBoards = await Board.findAll({
      where: { userId },
      order: [['updatedAt', 'DESC']],
      limit: 5,
      attributes: ['id', 'title', 'updatedAt']
    });

    // 计算本月创建的白板数量
    const thisMonth = new Date();
    thisMonth.setDate(1);
    thisMonth.setHours(0, 0, 0, 0);

    const monthlyBoards = await Board.count({
      where: {
        userId,
        createdAt: { [Op.gte]: thisMonth }
      }
    });

    res.json({
      success: true,
      data: {
        stats: {
          totalBoards,
          monthlyBoards,
          recentBoards
        }
      }
    });

  } catch (error) {
    console.error('获取白板统计错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'GET_STATS_ERROR',
        message: '获取统计信息时发生错误'
      }
    });
  }
}

module.exports = {
  createBoard,
  getBoards,
  getBoard,
  updateBoard,
  deleteBoard,
  duplicateBoard,
  deleteBoardsBatch,
  getBoardStats
};