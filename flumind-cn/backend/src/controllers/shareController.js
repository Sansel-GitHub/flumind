/**
 * 分享控制器
 * 处理白板分享功能相关操作
 */

const { Board, ShareToken, User } = require('../models');

/**
 * 创建分享链接
 */
async function createShareToken(req, res) {
  try {
    const { boardId } = req.params;
    const userId = req.user.id;
    const { expiresInDays } = req.body;

    // 验证白板是否存在且属于当前用户
    const board = await Board.findOne({
      where: { id: boardId, userId }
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

    // 验证过期天数参数
    let validExpiresInDays = null;
    if (expiresInDays !== undefined) {
      if (!Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > 365) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_EXPIRES_DAYS',
            message: '过期天数必须是 1-365 之间的整数'
          }
        });
      }
      validExpiresInDays = expiresInDays;
    }

    // 创建分享令牌
    const shareToken = await ShareToken.createForBoard(boardId, {
      expiresInDays: validExpiresInDays
    });

    // 构建分享链接
    const baseUrl = process.env.FRONTEND_URL || 'http://localhost:8080';
    const shareUrl = `${baseUrl}/share/${shareToken.token}`;

    res.status(201).json({
      success: true,
      message: '分享链接创建成功',
      data: {
        shareToken: {
          id: shareToken.id,
          token: shareToken.token,
          shareUrl,
          createdAt: shareToken.createdAt,
          expiresAt: shareToken.expiresAt
        },
        board: {
          id: board.id,
          title: board.title
        }
      }
    });

  } catch (error) {
    console.error('创建分享链接错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'CREATE_SHARE_ERROR',
        message: '创建分享链接时发生错误'
      }
    });
  }
}

/**
 * 通过分享令牌获取白板
 */
async function getSharedBoard(req, res) {
  try {
    const { token } = req.params;

    if (!token || token.length < 32) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_TOKEN_FORMAT',
          message: '无效的分享令牌格式'
        }
      });
    }

    // 通过令牌查找白板
    let board;
    try {
      board = await ShareToken.findBoardByToken(token);
    } catch (error) {
      if (error.message === '分享链接不存在') {
        return res.status(404).json({
          success: false,
          error: {
            code: 'SHARE_NOT_FOUND',
            message: '分享链接不存在'
          }
        });
      } else if (error.message === '分享链接已过期') {
        return res.status(410).json({
          success: false,
          error: {
            code: 'SHARE_EXPIRED',
            message: '分享链接已过期'
          }
        });
      } else {
        throw error;
      }
    }

    // 返回只读的白板数据
    res.json({
      success: true,
      data: {
        board: {
          id: board.id,
          title: board.title,
          data: board.data,
          createdAt: board.createdAt,
          updatedAt: board.updatedAt,
          owner: {
            id: board.user.id,
            email: board.user.email
          }
        },
        isShared: true,
        readonly: true
      }
    });

  } catch (error) {
    console.error('获取分享白板错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'GET_SHARED_BOARD_ERROR',
        message: '获取分享白板时发生错误'
      }
    });
  }
}

/**
 * 获取白板的分享信息
 */
async function getBoardShareInfo(req, res) {
  try {
    const { boardId } = req.params;
    const userId = req.user.id;

    // 验证白板是否存在且属于当前用户
    const board = await Board.findOne({
      where: { id: boardId, userId }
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

    // 获取有效的分享令牌
    const shareToken = await ShareToken.getValidTokenForBoard(boardId);

    if (!shareToken) {
      return res.json({
        success: true,
        data: {
          isShared: false,
          shareToken: null
        }
      });
    }

    // 检查令牌是否有效
    if (shareToken.isExpired()) {
      // 清理过期的令牌
      await shareToken.destroy();
      
      return res.json({
        success: true,
        data: {
          isShared: false,
          shareToken: null
        }
      });
    }

    // 构建分享链接
    const baseUrl = process.env.FRONTEND_URL || 'http://localhost:8080';
    const shareUrl = `${baseUrl}/share/${shareToken.token}`;

    res.json({
      success: true,
      data: {
        isShared: true,
        shareToken: {
          id: shareToken.id,
          token: shareToken.token,
          shareUrl,
          createdAt: shareToken.createdAt,
          expiresAt: shareToken.expiresAt
        }
      }
    });

  } catch (error) {
    console.error('获取分享信息错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'GET_SHARE_INFO_ERROR',
        message: '获取分享信息时发生错误'
      }
    });
  }
}

/**
 * 取消分享（撤销分享令牌）
 */
async function revokeShareToken(req, res) {
  try {
    const { boardId } = req.params;
    const userId = req.user.id;

    // 验证白板是否存在且属于当前用户
    const board = await Board.findOne({
      where: { id: boardId, userId }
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

    // 撤销所有分享令牌
    const revokedCount = await ShareToken.revokeForBoard(boardId);

    res.json({
      success: true,
      message: '分享已取消',
      data: {
        revokedCount
      }
    });

  } catch (error) {
    console.error('取消分享错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'REVOKE_SHARE_ERROR',
        message: '取消分享时发生错误'
      }
    });
  }
}

/**
 * 更新分享令牌过期时间
 */
async function updateShareTokenExpiry(req, res) {
  try {
    const { boardId } = req.params;
    const { expiresInDays } = req.body;
    const userId = req.user.id;

    // 验证白板是否存在且属于当前用户
    const board = await Board.findOne({
      where: { id: boardId, userId }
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

    // 验证过期天数参数
    if (!Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > 365) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_EXPIRES_DAYS',
          message: '过期天数必须是 1-365 之间的整数'
        }
      });
    }

    // 获取现有的分享令牌
    const shareToken = await ShareToken.getValidTokenForBoard(boardId);

    if (!shareToken) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'SHARE_TOKEN_NOT_FOUND',
          message: '分享令牌不存在'
        }
      });
    }

    // 更新过期时间
    await shareToken.extendExpiry(expiresInDays);

    // 构建分享链接
    const baseUrl = process.env.FRONTEND_URL || 'http://localhost:8080';
    const shareUrl = `${baseUrl}/share/${shareToken.token}`;

    res.json({
      success: true,
      message: '分享过期时间已更新',
      data: {
        shareToken: {
          id: shareToken.id,
          token: shareToken.token,
          shareUrl,
          createdAt: shareToken.createdAt,
          expiresAt: shareToken.expiresAt
        }
      }
    });

  } catch (error) {
    console.error('更新分享过期时间错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'UPDATE_SHARE_EXPIRY_ERROR',
        message: '更新分享过期时间时发生错误'
      }
    });
  }
}

/**
 * 获取用户的所有分享
 */
async function getUserShares(req, res) {
  try {
    const userId = req.user.id;
    const { page = 1, limit = 20 } = req.query;

    // 参数验证
    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit)));
    const offset = (pageNum - 1) * limitNum;

    // 查询用户的所有分享
    const { rows: shareTokens, count: total } = await ShareToken.findAndCountAll({
      include: [{
        model: Board,
        as: 'board',
        where: { userId },
        attributes: ['id', 'title', 'createdAt', 'updatedAt']
      }],
      order: [['createdAt', 'DESC']],
      limit: limitNum,
      offset
    });

    // 过滤有效的分享令牌
    const validShares = shareTokens.filter(token => token.isValid());

    // 构建响应数据
    const shares = validShares.map(token => {
      const baseUrl = process.env.FRONTEND_URL || 'http://localhost:8080';
      const shareUrl = `${baseUrl}/share/${token.token}`;

      return {
        id: token.id,
        token: token.token,
        shareUrl,
        createdAt: token.createdAt,
        expiresAt: token.expiresAt,
        board: token.board
      };
    });

    // 计算分页信息
    const totalPages = Math.ceil(total / limitNum);

    res.json({
      success: true,
      data: {
        shares,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages,
          hasNextPage: pageNum < totalPages,
          hasPrevPage: pageNum > 1
        }
      }
    });

  } catch (error) {
    console.error('获取用户分享错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'GET_USER_SHARES_ERROR',
        message: '获取用户分享时发生错误'
      }
    });
  }
}

module.exports = {
  createShareToken,
  getSharedBoard,
  getBoardShareInfo,
  revokeShareToken,
  updateShareTokenExpiry,
  getUserShares
};